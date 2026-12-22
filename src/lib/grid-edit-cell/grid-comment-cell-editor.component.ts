import {afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef, inject, Injector, ViewEncapsulation, signal, viewChild} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {NgComponentOutlet} from '@angular/common';
import {GridRowDetailsService, GridRowDetailsSession} from '../details/grid-row-details.service';
import {GridActivityItem, GridCommentItem} from '../details/grid-row-details.types';
export type {GridActivityItem, GridCommentItem} from '../details/grid-row-details.types';

@Component({
  selector: 'grid-comment-cell-editor',
  standalone: true,
  imports: [FormsModule, NgComponentOutlet],
  styleUrls: ['./grid-edit-cell.css'],
  template: `
    <aside role="dialog" aria-label="Detalhes do item" class="grid-edit-cell-content-container grid-comment-editor" [attr.aria-modal]="true">
      <header class="grid-comment-editor__header">
        <div class="grid-comment-editor__header-inner">
          <span class="grid-comment-editor__title-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
              <path d="M4 5.75A2.75 2.75 0 0 1 6.75 3h10.5A2.75 2.75 0 0 1 20 5.75v8.5A2.75 2.75 0 0 1 17.25 17H10l-5.5 4v-4.8A2.74 2.74 0 0 1 4 14.25Z" />
              <path d="M8 8h8M8 12h5" />
            </svg>
          </span>
          <div class="grid-comment-editor__context">
            <div class="grid-comment-editor__meta">
              <span class="grid-comment-editor__eyebrow">Detalhes do item</span>
              @if (rowReference(); as reference) { <span class="grid-comment-editor__reference" [title]="reference">{{ reference }}</span> }
            </div>
            <h2 class="grid-editor-heading">{{ rowTitle() }}</h2>
          </div>
          <button type="button" class="ngt-modal-close grid-comment-editor__close" (click)="close()" aria-label="Fechar">
            <svg viewBox="0 0 20 20" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15" /></svg>
          </button>
        </div>
      </header>
      <nav class="grid-comment-editor__tabs" role="tablist" aria-label="Detalhes do item">
        @if (mode !== 'activities') {
        <button id="ngt-comments-tab" type="button" role="tab" [attr.aria-selected]="activeTab() === 'comments'"
                aria-controls="ngt-comments-panel" [class.is-active]="activeTab() === 'comments'" (click)="selectTab('comments')">
          Comentários <span class="grid-comment-editor__count" aria-live="polite">{{ comments().length }}</span>
        </button>
        }
        @if (mode !== 'comments') {
        <button id="ngt-activities-tab" type="button" role="tab" [attr.aria-selected]="activeTab() === 'activities'"
                aria-controls="ngt-activities-panel" [class.is-active]="activeTab() === 'activities'" (click)="selectTab('activities')">
          Atividades <span class="grid-comment-editor__count">{{ activities().length }}</span>
        </button>
        }
        @if (customTab; as tab) {
          <button id="ngt-custom-tab" type="button" role="tab" [attr.aria-selected]="activeTab() === 'custom'"
                  aria-controls="ngt-custom-panel" [class.is-active]="activeTab() === 'custom'" (click)="selectTab('custom')">
            {{ tab.config.label }}
          </button>
        }
      </nav>

      @if (session?.error(); as error) {
        <div class="grid-comment-editor__sync grid-comment-editor__sync--error" role="alert">
          <span>{{ error }}</span>
          <button type="button" class="ngt-btn ngt-btn--neutral ngt-btn--sm" (click)="session?.retry()">Tentar novamente</button>
        </div>
      } @else if (session?.loading() || session?.pending()) {
        <div class="grid-comment-editor__sync" role="status" aria-live="polite">{{ session?.loading() ? 'Carregando histórico…' : 'Salvando…' }}</div>
      }

      @if (activeTab() === 'comments') {
        <div id="ngt-comments-panel" class="grid-comment-editor__body" role="tabpanel" aria-labelledby="ngt-comments-tab">
          <div #commentList class="grid-comment-editor__list" role="log" aria-label="Conversa" aria-relevant="additions text" tabindex="0">
            @if (visibleComments().length < comments().length) {
              <button type="button" class="ngt-btn ngt-btn--neutral ngt-btn--sm" (click)="commentLimit.update(moreItems)">Mostrar comentários anteriores</button>
            }
            @if (comments().length === 0) {
              <div class="grid-comment-editor__empty">
                <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><path d="M5 4h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H9l-6 3V6a2 2 0 0 1 2-2Z" /><path d="M7 9h10M7 13h7" /></svg>
                <strong>Nenhum comentário ainda</strong>
                <p>Use o campo abaixo para iniciar a conversa sobre este item.</p>
              </div>
            } @else {
              @for (item of visibleComments(); track item.id) {
                <article class="grid-comment-editor__item" [class.is-confirming]="confirmingId() === item.id">
                  <div class="grid-comment-editor__item-head">
                    <span class="grid-comment-editor__avatar" aria-hidden="true">{{ initials(item.author) }}</span>
                    <div class="grid-comment-editor__identity">
                      <span class="grid-comment-editor__author">{{ item.author }}</span>
                      <span class="grid-comment-editor__date">{{ displayDate(item.createdAt) }}</span>
                    </div>
                    <button type="button" class="grid-comment-editor__delete" (click)="askRemove(item.id)"
                            [attr.aria-label]="'Excluir comentário de ' + item.author" title="Excluir comentário">
                      <svg viewBox="0 0 20 20" width="13" height="13" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 5h14M7 5V3h6v2M5 5l1 12h8l1-12M8 8v6M12 8v6" /></svg>
                    </button>
                  </div>
                  <div class="grid-comment-editor__text">{{ item.text }}</div>
                  @if (confirmingId() === item.id) {
                    <div class="grid-comment-editor__confirm" role="alertdialog" [attr.aria-label]="'Confirmar exclusão do comentário de ' + item.author">
                      <span>Excluir este comentário? Esta ação não pode ser desfeita.</span>
                      <span class="grid-comment-editor__confirm-actions">
                        <button type="button" class="grid-comment-editor__confirm-cancel" (click)="confirmingId.set(null)">Cancelar</button>
                        <button type="button" class="grid-comment-editor__confirm-delete" (click)="removeComment(item.id)">Excluir</button>
                      </span>
                    </div>
                  }
                </article>
              }
            }
          </div>

          <div class="grid-comment-editor__composer">
            <div class="grid-comment-editor__input-card">
              <label class="grid-comment-editor__draft-label">
                <span>Seu comentário</span>
                <textarea #commentDraft class="nifty-control nifty-control--sm grid-comment-editor__textarea" rows="3"
                          aria-label="Novo comentário" placeholder="Escreva um comentário..."
                          [ngModel]="draft()" (ngModelChange)="draft.set($event)" (keydown)="onKeydown($event)"></textarea>
              </label>
              <div class="grid-comment-editor__actions">
                <span class="grid-comment-editor__shortcut">Ctrl / ⌘ + Enter para enviar</span>
                <button type="button" class="ngt-btn ngt-btn--primary ngt-btn--sm" [disabled]="!draft().trim()" (click)="addComment()">
                  Enviar
                  <svg viewBox="0 0 20 20" width="12" height="12" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m3 3 15 7-15 7 3-7-3-7ZM6 10h12" /></svg>
                </button>
              </div>
            </div>
          </div>
        </div>
      } @else if (activeTab() === 'activities') {
        <div id="ngt-activities-panel" class="grid-comment-editor__activity-panel" role="tabpanel" aria-labelledby="ngt-activities-tab" tabindex="0">
          @if (activities().length === 0) {
            <div class="grid-comment-editor__empty">
              <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
              <strong>Nenhuma atividade registrada</strong>
              <p>Alterações e interações deste item aparecerão aqui.</p>
            </div>
          } @else {
            <ol class="grid-comment-editor__activity-list" aria-label="Histórico de atividades">
              @for (activity of visibleActivities(); track activity.id) {
                <li class="grid-comment-editor__activity" [attr.data-activity-type]="activity.type">
                  <span class="grid-comment-editor__activity-icon" aria-hidden="true">
                    @switch (activity.type) {
                      @case ('comment') { <svg viewBox="0 0 20 20"><path d="M3 3.5h14v10H8l-5 3v-13Z"/></svg> }
                      @case ('assignment') { <svg viewBox="0 0 20 20"><circle cx="10" cy="6" r="3"/><path d="M4 17c.7-3.5 2.7-5 6-5s5.3 1.5 6 5"/></svg> }
                      @case ('status') { <svg viewBox="0 0 20 20"><path d="M4 6h11l-3-3M16 14H5l3 3"/></svg> }
                      @default { <svg viewBox="0 0 20 20"><circle cx="10" cy="10" r="7"/><path d="M10 6v4l3 2"/></svg> }
                    }
                  </span>
                  <div class="grid-comment-editor__activity-content">
                    <p><strong>{{ activity.author }}</strong> {{ activity.text }}</p>
                    @if (activity.detail) { <blockquote>{{ activity.detail }}</blockquote> }
                    <time>{{ displayDate(activity.createdAt) }}</time>
                  </div>
                </li>
              }
            </ol>
            @if (visibleActivities().length < activities().length) {
              <button type="button" class="ngt-btn ngt-btn--neutral ngt-btn--sm" (click)="activityLimit.update(moreItems)">Mostrar mais atividades ({{ visibleActivities().length }} de {{ activities().length }})</button>
            }
          }
        </div>
      } @else if (customTab; as tab) {
        <div id="ngt-custom-panel" class="grid-comment-editor__custom-panel" role="tabpanel" aria-labelledby="ngt-custom-tab" tabindex="0">
          <ng-container *ngComponentOutlet="tab.config.component; inputs: tab.inputs; injector: tab.config.injector" />
        </div>
      }
    </aside>
  `,
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GridCommentCellEditor {
  private _cell: any;
  private _gridCell: any;
  private initialized = false;
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly details = inject(GridRowDetailsService, {optional: true});
  session?: GridRowDetailsSession;
  private readonly commentList = viewChild<ElementRef<HTMLElement>>('commentList');
  private readonly commentDraft = viewChild<ElementRef<HTMLTextAreaElement>>('commentDraft');

  comments = signal<GridCommentItem[]>([]);
  activities = signal<GridActivityItem[]>([]);
  readonly commentLimit = signal(100);
  readonly activityLimit = signal(100);
  readonly visibleComments = computed(() => this.comments().slice(-this.commentLimit()));
  readonly visibleActivities = computed(() => this.activities().slice(0, this.activityLimit()));
  readonly moreItems = (limit: number): number => limit + 100;
  readonly activeTab = signal<'comments' | 'activities' | 'custom'>('comments');
  mode: 'comments' | 'activities' | 'details' = 'comments';
  customTab: {config: NonNullable<ReturnType<GridRowDetailsService['customTab']>>['config']; inputs: Record<string, unknown>} | null = null;
  readonly draft = signal('');
  /** Comentário aguardando confirmação de exclusão. */
  readonly confirmingId = signal<string | null>(null);

  get cell(): any {
    return this._cell;
  }
  set cell(value: any) {
    this._cell = value;
    this.tryInit();
  }

  get gridCell(): any {
    return this._gridCell;
  }
  set gridCell(value: any) {
    this._gridCell = value;
    this.tryInit();
  }

  rowTitle(): string {
    const el = this._cell?.element;
    if (!el) return this._cell?.column?.text || 'Item';
    const field = this._cell?.column?.options?.rowLabelField;
    return (field && el[field]) || el.nome || el.turma || el.name || el.title || el.codigo || el.id || this._cell?.column?.text || 'Item';
  }

  rowReference(): string {
    const row = this._cell?.element;
    return String(row?.codigo ?? row?.id ?? '');
  }

  initials(author: string): string {
    return author.trim().split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase();
  }

  displayDate(value: string): string {
    if (!/^\d{4}-\d{2}-\d{2}T/.test(value)) return value;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleString('pt-BR', {dateStyle: 'short', timeStyle: 'short'});
  }

  selectTab(tab: 'comments' | 'activities' | 'custom'): void {
    this.activeTab.set(tab);
  }

  private tryInit(): void {
    if (this.initialized) return;
    if (!this._cell || !this._gridCell) return;
    this.initialized = true;

    const type = this._cell.column?.type;
    this.mode = type === 'activity' || type === 'activities' ? 'activities' : type === 'details' ? 'details' : 'comments';
    this.activeTab.set(this.mode === 'activities' ? 'activities' : 'comments');
    this.customTab = this.details?.customTab(this._cell.element) ?? null;

    if (this.details) {
      this.session = this.details.open(this._cell.element, this.mode);
      this.comments = this.session.comments;
      this.activities = this.session.activities;
      return;
    }

    const field = this.resolveField();
    const raw = this._cell?.element?.[field] ?? this._cell?.element?.comments ?? [];
    const list = Array.isArray(raw) ? raw : [];

    this.comments.set(
      list.map((entry: any, idx: number) => {
        if (typeof entry === 'string') {
          return {
            id: `c-${idx}-${Date.now()}`,
            author: 'Usuário',
            text: entry,
            createdAt: 'Agora',
          };
        }
        return {
          id: String(entry?.id ?? entry?.guid ?? `c-${idx}-${Date.now()}`),
          author: String(entry?.author ?? entry?.user ?? entry?.name ?? 'Coordenação'),
          text: String(entry?.text ?? entry?.message ?? entry?.comment ?? ''),
          createdAt: String(entry?.createdAt ?? entry?.date ?? 'Hoje'),
        };
      }),
    );

    const row = this._cell?.element ?? {};
    const activityField = this._cell?.column?.options?.activityField ?? (this.mode === 'activities' ? this._cell?.column?.field : 'activities');
    const rawActivities = row?.[activityField] ?? row?.activities ?? row?.atividades ?? row?.activity ?? row?.history ?? [];
    this.activities.set((Array.isArray(rawActivities) ? rawActivities : []).map((entry: any, idx: number) => this.normalizeActivity(entry, idx)));
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      this.addComment();
    }
  }

  addComment(): void {
    const text = this.draft().trim();
    if (!text) return;

    const now = new Date();
    const nextItem: GridCommentItem = {
      id: `c-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      author: (this._cell?.column?.options?.author ?? this.details?.author() ?? 'Você').toString(),
      text,
      createdAt: now.toISOString(),
    };

    const updated = [...this.comments(), nextItem];
    this.comments.set(updated);
    if (!this.session) this.addSessionActivity('adicionou um comentário', text, 'comment');
    this.draft.set('');
    this.emitUpdate(updated);
    afterNextRender(() => {
      if (this.destroyRef.destroyed) return;
      const list = this.commentList()?.nativeElement;
      if (list) list.scrollTop = list.scrollHeight;
      this.commentDraft()?.nativeElement.focus({preventScroll: true});
    }, {injector: this.injector});
  }

  /** Exclusão sempre pede confirmação, mostrada dentro do próprio comentário. */
  askRemove(id: string): void {
    this.confirmingId.set(this.confirmingId() === id ? null : id);
  }

  removeComment(id: string): void {
    const removed = this.comments().find(comment => comment.id === id);
    this.confirmingId.set(null);
    if (!removed) return;
    const updated = this.comments().filter((c) => c.id !== id);
    this.comments.set(updated);
    if (!this.session) this.addSessionActivity('excluiu um comentário', removed.text, 'comment');
    this.emitUpdate(updated);
  }

  close(): void {
    this._gridCell?.close?.();
  }

  private resolveField(): string {
    if (this._cell?.column?.type === 'details') return String(this._cell.column.options?.commentField ?? 'comments');
    return (this._gridCell?.field || this._cell?.column?.field || 'comments').toString();
  }

  private emitUpdate(updated: GridCommentItem[]): void {
    const field = this.resolveField();
    this._gridCell?.selectedValue?.emit({
      value: updated,
      field,
      status: 'commentChange',
    });
  }

  private normalizeActivity(entry: any, index: number): GridActivityItem {
    if (typeof entry === 'string') {
      return {id: `a-${index}`, author: 'Sistema', text: entry, createdAt: '', type: 'update'};
    }
    const rawType = String(entry?.type ?? entry?.kind ?? entry?.event ?? 'update').toLowerCase();
    const type: GridActivityItem['type'] = rawType.includes('comment') || rawType.includes('coment')
      ? 'comment'
      : rawType.includes('assign') || rawType.includes('respons') || rawType.includes('person')
        ? 'assignment'
        : rawType.includes('status') || rawType.includes('state') || rawType.includes('situ')
          ? 'status'
          : 'update';
    return {
      id: String(entry?.id ?? entry?.guid ?? `a-${index}`),
      author: String(entry?.author ?? entry?.actor ?? entry?.user ?? entry?.name ?? 'Sistema'),
      text: String(entry?.text ?? entry?.message ?? entry?.description ?? entry?.action ?? entry?.title ?? 'atualizou o item'),
      detail: entry?.detail ?? entry?.content ?? entry?.value ?? undefined,
      createdAt: String(entry?.createdAt ?? entry?.date ?? entry?.timestamp ?? entry?.when ?? ''),
      type,
    };
  }

  private addSessionActivity(text: string, detail?: string, type: GridActivityItem['type'] = 'update'): void {
    const author = String(this._cell?.column?.options?.author ?? 'Você');
    this.activities.update(items => [{
      id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      author,
      text,
      detail,
      createdAt: new Date().toISOString(),
      type,
    }, ...items]);
  }
}
