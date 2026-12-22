import {HttpClient, HttpHeaders} from '@angular/common/http';
import {DOCUMENT, DestroyRef, Injectable, Signal, WritableSignal, inject, signal} from '@angular/core';
import {EMPTY, Observable, Subject, Subscription, catchError, concatMap, concatWith, defer, finalize, merge, tap, throwError} from 'rxjs';
import {IGridColumn, IGridRow} from '../interfaces/grid-interfaces';
import {errorToText, normalizeApiError} from '../../shared-core/utilities/api-error';
import {GridActivityItem, GridCommentItem, GridDetailScope, GridRowDetailsConfig, GridRowDetailsCustomTab} from './grid-row-details.types';

type Kind = 'comments' | 'activities';
type Entry = GridCommentItem | GridActivityItem;
type Operation = () => Observable<unknown>;

export interface GridDetailsContext {
  config: GridRowDetailsConfig | null;
  tableKey: string;
  userKey: string;
  parentRow?: IGridRow | null;
  columns: IGridColumn[];
  externalComments: boolean;
  rowId: (row: IGridRow) => string | number | null;
  resolveRow: (row: IGridRow) => IGridRow;
  patch: (row: IGridRow, field: string, value: unknown) => void;
}

export interface GridRowDetailsSession {
  comments: WritableSignal<GridCommentItem[]>;
  activities: WritableSignal<GridActivityItem[]>;
  loading: Signal<boolean>;
  pending: Signal<number>;
  error: Signal<string | null>;
  retry: () => void;
}

interface DetailsState extends GridRowDetailsSession {
  row: IGridRow;
  commentField: string;
  activityField: string;
  key: string | null;
  context: GridDetailsContext;
  loading: WritableSignal<boolean>;
  pending: WritableSignal<number>;
  error: WritableSignal<string | null>;
  queue: Subject<Operation>;
  subscription: Subscription;
  failed: Operation[];
  aliases: Map<string, string>;
  removed: Set<string>;
  unsaved: Set<string>;
  openedKinds: Set<Kind>;
}

@Injectable()
export class GridRowDetailsService {
  private readonly http = inject(HttpClient);
  private readonly document = inject(DOCUMENT);
  private context: GridDetailsContext | null = null;
  private states = new Map<string | IGridRow, DetailsState>();
  private scope = '';

  constructor() { inject(DestroyRef).onDestroy(() => this.clear()); }

  configure(context: GridDetailsContext): void {
    const scope = JSON.stringify([context.userKey, context.config?.storageKey || context.tableKey, this.parentId(context), context.config?.localStorage !== false]);
    if (scope !== this.scope || context.config?.comments !== this.context?.config?.comments || context.config?.activities !== this.context?.config?.activities) this.clear();
    this.scope = scope;
    this.context = context;
    for (const state of this.states.values()) state.context = context;
  }

  /** Restores only visible rows. Unchanged rows and the host's input array are preserved. */
  hydrate(rows: IGridRow[]): void {
    if (!this.context) return;
    for (const row of rows) {
      const id = this.context.rowId(row);
      // Visiting a page must not allocate queues/signals for every untouched row.
      if (!this.states.has(id == null ? row : String(id))) {
        const local = !this.resolveEndpoint(this.context, row, 'activities') || (!this.resolveEndpoint(this.context, row, 'comments') && !this.context.externalComments);
        if (!local || this.context.config?.localStorage === false || !this.readLocal(this.storageKey(this.context, row))) continue;
      }
      const state = this.state(row);
      if (this.endpoint(state, 'comments') || !state.context.externalComments) this.patch(state, state.commentField, state.comments());
      this.patch(state, state.activityField, state.activities());
    }
  }

  open(row: IGridRow, mode: 'comments' | 'activities' | 'details' = 'details'): GridRowDetailsSession {
    const state = this.state(row);
    const kinds: Kind[] = mode === 'details' ? ['comments', 'activities'] : [mode];
    const missing = kinds.filter(kind => !state.openedKinds.has(kind));
    for (const kind of missing) state.openedKinds.add(kind);
    if (missing.length) this.load(state, missing);
    return state;
  }

  ownsComments(row: IGridRow): boolean { return !!this.endpoint(this.state(row), 'comments'); }

  customTab(row: IGridRow): {config: GridRowDetailsCustomTab; inputs: Record<string, unknown>} | null {
    const config = this.context?.config?.customTab;
    if (!config) return null;
    const inputs = typeof config.inputs === 'function' ? config.inputs(row, this.context?.parentRow) : (config.inputs ?? {});
    return {config, inputs};
  }

  author(): string {
    const source = this.context?.config?.author ?? this.context?.columns.find(column => ['comment', 'details'].includes(column.type))?.options?.author ?? 'Você';
    return typeof source === 'function' ? source() : String(source);
  }

  record(row: IGridRow, column: IGridColumn, previous: unknown, value: unknown): void {
    if (!this.context) return;
    if (column.trackActivity === false && !['comment', 'details'].includes(column.type)) return;
    const state = this.state(row);
    if (column.type === 'comment' || column.type === 'details') {
      const before = this.normalizeComments(previous);
      const after = this.normalizeComments(value);
      state.commentField = column.type === 'details' ? column.options?.commentField ?? 'comments' : column.field;
      state.comments.set(after);
      const added = after.filter(item => !before.some(old => old.id === item.id));
      const removed = before.filter(item => !after.some(next => next.id === item.id));
      for (const item of added) {
        if (column.trackActivity !== false) this.appendActivity(state, 'adicionou um comentário', item.text, 'comment', column.field);
        if (this.endpoint(state, 'comments')) this.create(state, 'comments', item);
      }
      for (const item of removed) {
        state.removed.add(item.id);
        if (column.trackActivity !== false) this.appendActivity(state, 'excluiu um comentário', item.text, 'comment', column.field);
        if (this.endpoint(state, 'comments')) this.remove(state, item);
      }
      this.saveLocal(state);
      return;
    }
    const type = column.type === 'status' || column.type === 'switcher' ? 'status' : column.type === 'person' ? 'assignment' : 'update';
    this.appendActivity(state, `alterou ${column.text || column.field}`, `${this.display(previous, column)} → ${this.display(value, column)}`, type, column.field, previous, value);
    this.saveLocal(state);
  }

  private state(row: IGridRow): DetailsState {
    if (!this.context) throw new Error('Grid row details context is not configured.');
    const context = this.context;
    const id = context.rowId(row);
    const identity = id == null ? row : String(id);
    const existing = this.states.get(identity);
    if (existing) { existing.row = row; return existing; }
    const commentColumn = context.columns.find(column => ['comment', 'details'].includes(column.type));
    const activityColumn = context.columns.find(column => ['activity', 'activities'].includes(column.type));
    const commentField = commentColumn?.type === 'details' ? commentColumn.options?.commentField ?? 'comments' : commentColumn?.field || 'comments';
    const activityField = commentColumn?.options?.activityField || activityColumn?.field || 'activities';
    const key = this.storageKey(context, row);
    const saved = context.config?.localStorage === false ? null : this.readLocal(key);
    const localComments = !this.resolveEndpoint(context, row, 'comments') && !context.externalComments;
    const comments = this.normalizeComments(localComments && saved?.comments !== undefined ? saved.comments : row[commentField]);
    const activities = this.normalizeActivities(!this.resolveEndpoint(context, row, 'activities') && saved?.activities !== undefined ? saved.activities : row[activityField] ?? row['atividades'] ?? row['activity'] ?? row['history']);
    const state: DetailsState = {
      row, context, key, commentField, activityField,
      comments: signal(comments), activities: signal(activities), loading: signal(false), pending: signal(0), error: signal(null),
      queue: new Subject(), subscription: Subscription.EMPTY, failed: [], aliases: new Map(), removed: new Set(), unsaved: new Set(), openedKinds: new Set(),
      retry: () => {
        state.error.set(null);
        const failed = state.failed.splice(0);
        for (const operation of failed) this.enqueue(state, operation);
        if (!failed.length) { this.saveLocal(state); this.load(state, [...state.openedKinds]); }
      },
    };
    state.subscription = state.queue.pipe(concatMap(operation => defer(operation).pipe(
      catchError(error => {
        state.failed.push(operation);
        state.error.set(errorToText(normalizeApiError(error, 'Erro ao salvar comentários ou atividades')));
        return EMPTY;
      }),
      finalize(() => state.pending.update(count => count - 1)),
    ))).subscribe();
    this.states.set(identity, state);
    return state;
  }

  private appendActivity(state: DetailsState, text: string, detail: string, type: GridActivityItem['type'], field: string, oldValue?: unknown, newValue?: unknown): void {
    const source = state.context.config?.author ?? state.context.columns.find(column => ['comment', 'details'].includes(column.type))?.options?.author ?? 'Você';
    const item: GridActivityItem = {id: this.id(), author: typeof source === 'function' ? source() : String(source), text, detail, type, field, oldValue, newValue, createdAt: new Date().toISOString()};
    state.activities.update(items => [item, ...items]);
    this.patch(state, state.activityField, state.activities());
    if (this.endpoint(state, 'activities')) this.create(state, 'activities', item);
  }

  private load(state: DetailsState, kinds: readonly Kind[]): void {
    const requests: Operation[] = [];
    for (const kind of kinds) {
      const config = state.context.config?.[kind];
      const endpoint = this.endpoint(state, kind);
      if (!config || !endpoint) continue;
      requests.push(() => {
        const scope = this.requireScope(state);
        return this.http.get<unknown>(endpoint, {params: {...config.params, ...(config.queryBuilder?.(scope) ?? scope)}, headers: this.headers(state, kind, 'load')}).pipe(
          tap(body => {
            const raw: any = config.itemsPath ? this.readPath(body, config.itemsPath) : body;
            const items = Array.isArray(raw) ? raw : raw?.items ?? raw?.data;
            if (!Array.isArray(items)) throw new Error('Resposta inválida para comentários ou atividades.');
            if (items.some(item => item && typeof item === 'object' && Object.entries(scope).some(([key, value]) => Object.hasOwn(item, key) && String(item[key]) !== value))) {
              throw new Error('O histórico recebido pertence a outro item. Verifique os filtros da API.');
            }
            if (kind === 'comments') {
              const merged = this.merge(this.normalizeComments(items), state.comments().filter(item => state.unsaved.has(item.clientId ?? item.id))).filter(item => !state.removed.has(item.id));
              state.comments.set(merged);
              this.patch(state, state.commentField, merged);
            } else {
              const merged = this.merge(this.normalizeActivities(items), state.activities().filter(item => state.unsaved.has(item.clientId ?? item.id))).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
              state.activities.set(merged);
              this.patch(state, state.activityField, merged);
            }
          }),
        );
      });
    }
    if (!requests.length) return;
    // One step of the queue: both are asked at the same time, and the writes still wait for them.
    this.enqueue(state, () => {
      let failure: unknown;
      state.loading.set(true);
      // A failure of one does not cancel the other; it is reported once both are done.
      return merge(...requests.map(request => defer(request).pipe(catchError(error => { failure ??= error; return EMPTY; })))).pipe(
        concatWith(defer(() => failure ? throwError(() => failure) : EMPTY)),
        finalize(() => state.loading.set(false)),
      );
    });
  }

  private create(state: DetailsState, kind: Kind, item: Entry): void {
    const clientId = item.clientId ?? item.id;
    state.unsaved.add(clientId);
    this.enqueue(state, () => this.http.post<Entry>(this.endpoint(state, kind), {...item, clientId, ...this.requireScope(state)}, {headers: this.headers(state, kind, 'create')}).pipe(tap(response => {
      const saved = {...item, ...response, clientId, id: String(response?.id ?? item.id)};
      state.aliases.set(item.id, saved.id);
      state.unsaved.delete(clientId);
      if (kind === 'comments') {
        state.comments.update(items => items.map(entry => entry.id === item.id ? saved : entry));
        this.patch(state, state.commentField, state.comments());
      } else {
        state.activities.update(items => items.map(entry => entry.id === item.id ? saved as GridActivityItem : entry));
        this.patch(state, state.activityField, state.activities());
      }
    })));
  }

  private remove(state: DetailsState, item: GridCommentItem): void {
    this.enqueue(state, () => {
      this.requireScope(state);
      const id = state.aliases.get(item.id) ?? item.id;
      return this.http.delete(`${this.endpoint(state, 'comments').replace(/\/$/, '')}/${encodeURIComponent(id)}`, {headers: this.headers(state, 'comments', 'delete')});
    });
  }

  private enqueue(state: DetailsState, operation: Operation): void {
    state.pending.update(count => count + 1);
    state.queue.next(operation);
  }

  private endpoint(state: DetailsState, kind: Kind): string {
    return this.resolveEndpoint(state.context, state.row, kind);
  }

  private resolveEndpoint(context: GridDetailsContext, row: IGridRow, kind: Kind): string {
    const endpoint = context.config?.[kind]?.endpoint;
    return (typeof endpoint === 'function' ? endpoint(row, context.parentRow) : endpoint ?? '').trim();
  }

  private scopeParams(state: DetailsState): GridDetailScope {
    return {tableKey: state.context.config?.storageKey || state.context.tableKey, rowId: String(state.context.rowId(state.row) ?? ''), parentRowId: this.parentId(state.context)};
  }

  private requireScope(state: DetailsState): GridDetailScope {
    const scope = this.scopeParams(state);
    if (!scope.rowId.trim() || (state.context.parentRow && !scope.parentRowId.trim())) {
      throw new Error('A linha e sua linha pai precisam de identificadores para salvar ou carregar o histórico remoto.');
    }
    return scope;
  }

  private headers(state: DetailsState, kind: Kind, operation: 'load' | 'create' | 'delete'): HttpHeaders {
    const source = state.context.config?.[kind]?.headers;
    const value = typeof source === 'function' ? source({operation, endpoint: this.endpoint(state, kind), row: state.row, id: state.context.rowId(state.row)}) : source;
    return value instanceof HttpHeaders ? value : new HttpHeaders(value ?? {});
  }

  private patch(state: DetailsState, field: string, value: Entry[]): void {
    const row = state.context.resolveRow(state.row);
    if (!value.length && row[field] == null) return;
    if (row[field] !== value) state.context.patch(row, field, value);
  }

  private saveLocal(state: DetailsState): void {
    const saveComments = !this.endpoint(state, 'comments') && !state.context.externalComments;
    const saveActivities = !this.endpoint(state, 'activities');
    if (state.context.config?.localStorage === false || !state.key || (!saveComments && !saveActivities)) return;
    try {
      this.document.defaultView?.localStorage?.setItem(state.key, JSON.stringify({version: 1, ...(saveComments ? {comments: state.comments()} : {}), ...(saveActivities ? {activities: state.activities()} : {})}));
    } catch {
      state.error.set('Não foi possível salvar o histórico no armazenamento local.');
    }
  }

  private readLocal(key: string | null): any {
    if (!key) return null;
    try { return JSON.parse(this.document.defaultView?.localStorage?.getItem(key) || 'null'); } catch { return null; }
  }

  private normalizeComments(raw: unknown): GridCommentItem[] {
    return (Array.isArray(raw) ? raw : []).map((entry: any, index) => typeof entry === 'string'
      ? {id: `comment-${index}`, author: 'Usuário', text: entry, createdAt: ''}
      : {...entry, id: String(entry?.id ?? entry?.guid ?? `comment-${index}`), author: String(entry?.author ?? entry?.user ?? entry?.name ?? 'Coordenação'), text: String(entry?.text ?? entry?.message ?? entry?.comment ?? ''), createdAt: String(entry?.createdAt ?? entry?.date ?? '')});
  }

  private normalizeActivities(raw: unknown): GridActivityItem[] {
    return (Array.isArray(raw) ? raw : []).map((entry: any, index) => typeof entry === 'string'
      ? {id: `activity-${index}`, author: 'Sistema', text: entry, createdAt: '', type: 'update'}
      : {...entry, id: String(entry?.id ?? entry?.guid ?? `activity-${index}`), author: String(entry?.author ?? entry?.actor ?? entry?.user ?? 'Sistema'), text: String(entry?.text ?? entry?.message ?? entry?.action ?? entry?.description ?? 'atualizou o item'), createdAt: String(entry?.createdAt ?? entry?.date ?? entry?.timestamp ?? ''), type: entry?.type ?? 'update'});
  }

  private merge<T extends Entry>(remote: T[], local: T[]): T[] {
    const items = new Map<string, T>();
    for (const item of [...local, ...remote]) items.set(item.clientId ?? item.id, item);
    return [...items.values()];
  }

  private display(value: any, column: IGridColumn): string {
    if (value == null || value === '') return '(vazio)';
    if (typeof value === 'boolean') return value ? 'Ativo' : 'Inativo';
    const list = Array.isArray(column.list) ? column.list : column.list?.status ?? [];
    const found = list.find((item: any) => String(item[column.options?.valueField ?? 'value'] ?? item.id ?? item.guid) === String(value));
    if (found) return String(found[column.options?.labelField ?? 'text'] ?? found.name ?? value);
    if (column.type === 'currency' && typeof value === 'number') return value.toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'});
    return typeof value === 'object' ? String(value.text ?? value.name ?? value.label ?? JSON.stringify(value)) : String(value);
  }

  private id(): string { return globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`; }
  private storageKey(context: GridDetailsContext, row: IGridRow): string | null {
    const id = context.rowId(row);
    return id == null ? null : `ngt:row-details:${[context.userKey, context.config?.storageKey || context.tableKey, this.parentId(context), id].map(value => encodeURIComponent(String(value))).join(':')}`;
  }
  private parentId(context: GridDetailsContext): string { return context.parentRow ? String(context.rowId(context.parentRow) ?? '') : ''; }
  private readPath(source: unknown, path: string): any { return path.split('.').reduce<any>((value, part) => value?.[part], source); }
  private clear(): void {
    for (const state of this.states.values()) { state.subscription.unsubscribe(); state.queue.complete(); }
    this.states.clear();
  }
}
