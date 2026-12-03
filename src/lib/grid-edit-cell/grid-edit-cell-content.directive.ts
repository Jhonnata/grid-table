import {
  AfterContentInit,
  AfterViewInit,
  booleanAttribute,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ComponentRef,
  DestroyRef,
  Directive,
  ElementRef,
  EventEmitter, forwardRef,
  HostListener,
  inject,
  Input,
  NgZone,
  OnChanges,
  OnDestroy,
  OnInit,
  Optional,
  Output,
  QueryList,
  signal,
  SimpleChanges,
  TemplateRef,
  ViewChildren,
  ViewContainerRef,
  ViewEncapsulation,
  DOCUMENT
} from '@angular/core';
import {
  BehaviorSubject,
  debounceTime,
  distinctUntilChanged,
  filter,
  merge,
  Observable,
  of,
  startWith,
  Subject,
  Subscription,
  switchMap
} from "rxjs";
import {AsyncPipe, NgTemplateOutlet} from "@angular/common";
import {afterNextRender, Injector} from '@angular/core';
import {FlexibleConnectedPositionStrategy, Overlay, OverlayConfig, OverlayRef} from "@angular/cdk/overlay";
import {CdkPortalOutlet, ComponentPortal, TemplatePortal} from "@angular/cdk/portal";
import {catchError, finalize, map, take, tap} from "rxjs/operators";
import {_getFocusedElementPierceShadowDom} from "@angular/cdk/platform";
import {Directionality} from "@angular/cdk/bidi";
import {
  DOWN_ARROW,
  ESCAPE,
  hasModifierKey,
  LEFT_ARROW,
  ModifierKey,
  PAGE_DOWN,
  PAGE_UP,
  RIGHT_ARROW,
  UP_ARROW
} from "@angular/cdk/keycodes";
import {
  ExtractTypeFromSelection,
  GridCellDropdownPositionX,
  GridCellDropdownPositionY,
  gridEditCellAnimations,
  GridEditCellControl,
  GridEditCellEvent, IGridEditCellConfig
} from "./grid-edit-cell-config";
import {GRID_EDIT_CELL_SELECTION_MODEL_PROVIDER, GridEditCellSelectionModel} from "./grid-edit-cell-model";
import {HttpClient} from "@angular/common/http";
import {FormControl, FormsModule, ReactiveFormsModule} from "@angular/forms";
import {environment} from '../../environment';
import {TypeGridTemplate} from '../directives/directives';
import {parseNumeric} from '../../shared-core/utilities/utils.helper';
import {CdkDrag, CdkDragHandle} from '@angular/cdk/drag-drop';
import {InputComponent, InputType} from '../../input/input.component';
import {MatAutocomplete, MatAutocompleteTrigger, MatOption} from '@angular/material/autocomplete';
import {MatInput} from '@angular/material/input';
import {FormatNumbersPipe} from '../../shared-core/pipes/format-numbers.pipe';
import {GridEditCellDirective} from './grid-edit-cell.directive';
import {IStatus, IStatusOption} from '../interfaces/grid-interfaces';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {AnimationEvent} from '@angular/animations';
import {GridStatusCatalogService} from '../status/grid-status-catalog.service';
import {GridCatalogService} from '../catalog/grid-catalog.service';
import {GridCatalogSource} from '../remote/grid-remote.types';
import {SelectBox} from '../../select-box/select-box.component';

@Component({
  selector: 'grid-edit-cell-content',
  standalone: true,
  styleUrls: ['./grid-edit-cell.css'],
  templateUrl: './grid-edit-cell.html',
  host: {
    'class': 'grid-edit-cell-content',
    '[@transformPanel]': '_animationState',
    '(@transformPanel.start)': '_handleAnimationEvent($event)',
    '(@transformPanel.done)': '_handleAnimationEvent($event)',
    '[class.grid-edit-cell-content-touch]': 'gridCell?.touchUi',
  },
  animations: [gridEditCellAnimations.transformPanel, gridEditCellAnimations.fadeInCalendar],
  exportAs: 'gridEditCellContent',
  encapsulation: ViewEncapsulation.None,
  providers: [GRID_EDIT_CELL_SELECTION_MODEL_PROVIDER],
  imports: [
    CdkDrag,
    CdkDragHandle,
    NgTemplateOutlet,
    CdkPortalOutlet,
    TypeGridTemplate,
    InputComponent,
    AsyncPipe,
    ReactiveFormsModule,
    FormsModule,
    FormatNumbersPipe,
    SelectBox,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class GridEditCellContent<S, D = ExtractTypeFromSelection<S>> implements OnInit, AfterContentInit, AfterViewInit, OnDestroy {

  private _subscriptions = new Subscription();
  private readonly destroyRef = inject(DestroyRef);
  private readonly renderInjector = inject(Injector);
  private readonly editorElement = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly statusCatalog = inject(GridStatusCatalogService);
  private readonly catalogService = inject(GridCatalogService);
  @Input() cell: any;
  // @ts-ignore
  private _model: GridEditCellSelectionModel<S, D>;
  gridCell: GridEditCellDirective<any, S, D> | undefined;
  _isAnimating = false;
  _animationState: 'enter-dropdown' | 'enter-dialog' | 'void' = 'void';
  readonly _animationDone = new Subject<void>();
  _actionsPortal: TemplatePortal | null = null;
  _dialogLabelId: string | null = '';

  owners: any = [];
  ownerControl = new FormControl();
  filteredOwner?: Observable<any[]>;
  status$ = new BehaviorSubject<IStatus | null>(null);
  readonly personEditValue = signal<any>(null);

  statusEditMode = false;
  statusManageMode = false;
  statusColorHex = '#c4c4c4';
  statusColorError: string | null = null;
  statusEditDraft: IStatus | null = null;
  statusEditActiveGuid: string | null = null;
  statusEditSaving = false;
  statusEditError: string | null = null;
  readonly statusSearch = signal('');
  readonly statusShowAll = signal(false);
  readonly statusFriendly = signal(false);
  statusDeleteTarget: IStatusOption | null = null;

  visibleStatusOptions(list: IStatus): IStatusOption[] {
    const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const query = normalize(this.statusSearch().trim());
    const items = list.status.filter(item => !query || normalize(`${item.text} ${item.value ?? ''}`).includes(query));
    return query || this.statusShowAll() ? items : items.slice(0, 8);
  }

  editStatusOption(list: IStatus, option: IStatusOption): void {
    this.enterStatusEdit(list);
    if (this.statusEditMode) this.statusEditActiveGuid = option.guid;
    this.syncStatusColor();
  }

  manageStatusLabels(): void {
    if (!this.canEditStatusList()) return;
    this.statusManageMode = true;
    this.statusShowAll.set(true);
    this.statusSearch.set('');
    this.focusStatusField('Pesquisar etiquetas');
    (this.gridCell as any)?.updatePosition?.();
  }

  exitStatusManagement(): void {
    this.statusManageMode = false;
    this.statusSearch.set('');
    this.focusStatusField('Pesquisar etiquetas');
    (this.gridCell as any)?.updatePosition?.();
  }

  createStatusLabel(list: IStatus): void {
    this.enterStatusEdit(list);
    this.addStatusDraft();
    this.syncStatusColor();
  }

  confirmStatusDelete(): void {
    if (!this.statusDeleteTarget) return;
    this.removeStatusDraft(this.statusDeleteTarget);
    this.applyStatusEdits();
  }

  readonly statusColorPalette: string[] = [
    'rgb(0, 200, 117)', // green
    'rgb(156, 211, 38)', // lime
    'rgb(255, 203, 0)', // yellow
    'rgb(253, 171, 61)', // orange
    'rgb(255, 117, 117)', // light red
    'rgb(235, 51, 72)', // red
    'rgb(146, 53, 204)', // purple
    'rgb(87, 155, 252)', // blue
    'rgb(0, 169, 199)', // teal
    'rgb(66, 82, 110)', // slate
    'rgb(196, 196, 196)', // gray
    'rgb(120, 78, 46)', // brown
  ];

  @Output() readonly selectedValueChange: EventEmitter<GridEditCellEvent<D | null>> = new EventEmitter<GridEditCellEvent<D | null>>();


  @ViewChildren(TypeGridTemplate) listTemplate?: QueryList<TypeGridTemplate>;

  constructor( private _changeDetectorRef: ChangeDetectorRef, private _globalModel: GridEditCellSelectionModel<S, D>, private http: HttpClient) {
    // The content can be created either by the legacy directive or by the centralized GridCellEditorService.
    // In the service flow `_assignActions()` isn't called, so ensure we always have a usable model.
    this._model = this._globalModel;
  }

  ngOnInit() {
    this._animationState = this.gridCell?.touchUi ? 'enter-dialog' : 'enter-dropdown';
    const cellType = this.cell?.column?.type;
    if (cellType === 'person') {
      // this.ownerControl.setValue(this.cell.element[this.gridCell?.field]);
      this.filteredOwner = this.ownerControl.valueChanges.pipe(
        startWith(''),
        debounceTime(400),
        distinctUntilChanged(),
        switchMap(value => {
          return this.filterOwner(value || '');
        })
      );
    }

    if (cellType === 'status') {
      this.getStatusList();
    }
  }

  ngOnDestroy() {
    this._subscriptions.unsubscribe();
    this._animationDone.complete();
  }

  ngAfterContentInit() {
    this._subscriptions.add(
      this.gridCell?.stateChanges.subscribe(() => this._changeDetectorRef.markForCheck()),
    );
  }

  ngAfterViewInit() {
    if (this.cell?.column?.type === 'person') {
      this.initPersonValue();
    }
  }

  public get templates(): { [key: string]: TemplateRef<any> } {
    if (this.listTemplate != null) {
      const columnTemplates: { [key: string]: TemplateRef<any> } = {};
      for (const template of this.listTemplate.toArray()) {
        columnTemplates[template.typeTemplate()] = template.templateRef;
      }
      return columnTemplates;
    } else {
      return {};
    }
  };

  obtainOwners() {
    const column = this.cell?.column;
    if (!column) return of([]);
    if (column.list) {
      this.owners = column.list;
    }
    return this.owners.length
      ? of(this.owners)
      : this.http.get<any>(this._resolveUrl(column)).pipe(tap((data) => (this.owners = data)));
  }

  onPersonSelected(): void {
    this.commitPersonValue(this.personEditValue());
  }

  onPersonCleared(): void {
    this.commitPersonValue(null);
  }

  personItems(): any[] {
    const column = this.cell?.column;
    if (!column) return [];
    if (Array.isArray(column.list)) return column.list as any[];
    const opts = column?.options ?? {};
    const data = opts.data ?? opts.items ?? opts.options;
    return Array.isArray(data) ? data : [];
  }

  personEndpoint(): string | null {
    const column = this.cell?.column;
    if (!column) return null;
    const endpoint = (column?.options?.endpoint ?? column?.endpoint ?? '').toString().trim();
    if (endpoint) return endpoint;
    return this._resolveUrl(column);
  }

  personValueField(): string {
    const opts = this.cell?.column?.options ?? {};
    return (opts.valueField ?? opts.fieldValue ?? opts.valueKey ?? 'name').toString();
  }

  personLabelField(): string {
    const opts = this.cell?.column?.options ?? {};
    return (opts.labelField ?? opts.fieldText ?? opts.labelKey ?? 'name').toString();
  }

  personAutoWidth(): boolean {
    const opts = this.cell?.column?.options ?? {};
    return opts.autoWidth ?? true;
  }

  personDropdownWidth(): string | number | null {
    return this.getPersonSizeOption('dropdownWidth');
  }

  personDropdownMinWidth(): string | number | null {
    return this.getPersonSizeOption('dropdownMinWidth');
  }

  personDropdownMaxWidth(): string | number | null {
    return this.getPersonSizeOption('dropdownMaxWidth');
  }

  personPlaceholder(): string {
    const opts = this.cell?.column?.options ?? {};
    return (opts.placeholder ?? 'Selecione...').toString();
  }

  personAllowClear(): boolean {
    const opts = this.cell?.column?.options ?? {};
    return opts.allowClear !== false;
  }

  personNotFoundMessage(): string {
    const opts = this.cell?.column?.options ?? {};
    return (opts.notFoundMessage ?? 'Nenhum resultado encontrado').toString();
  }

  personStoreObject(): boolean {
    const opts = this.cell?.column?.options ?? {};
    return !!opts.storeObject || !!opts.storeItem;
  }

  getStatusList() {
    const column = this.cell?.column;
    if (!column) return;

    const url = this._resolveUrl(column);
    if (!url) {
      if (column.list) this.status$.next(column.list as IStatus);
      return;
    }

    if (column.list && !column?.options?.catalogSourceResolved) {
      // Prime the shared cache for other columns/popups.
      this.statusCatalog.set(url, column.list as IStatus);
    }

    this.statusCatalog
      .get(url)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((data) => {
        if (!data) return;
        column.list = data;
        this.status$.next(data);
      });
  }

  isStatusSelected(option: IStatusOption): boolean {
    const current = this.getCurrentStatusValue();
    if (current == null || current === '' || current === '-') return false;

    const token = this.normalizeStatusToken(current);
    if (!token) return false;

    const guid = this.normalizeStatusToken(option?.guid);
    const value = this.normalizeStatusToken(option?.value);
    return (!!guid && token === guid) || (!!value && token === value);
  }

  selectStatus(option: IStatusOption, event: Event): void {
    const field = this.gridCell?.field;
    if (!field) return;

    const column = this.cell?.column;
    const storedValue = this.resolveStoredStatusValue(option, column);
    this._handleSelection({value: storedValue, field, status: 'statusChange'}, event);
  }

  canEditStatusList(): boolean {
    const opts = this.cell?.column?.options ?? {};
    return !!(
      opts.canEditStatusList ||
      opts.canEditStatuses ||
      opts.statusAdmin ||
      opts.isAdmin ||
      opts.admin
    );
  }

  enterStatusEdit(statusList: IStatus): void {
    if (!this.canEditStatusList()) return;
    this.statusEditError = null;
    this.statusEditMode = true;
    this.statusDeleteTarget = null;
    this.statusEditDraft = this.cloneStatusList(statusList);

    const current = this.getCurrentStatusValue();
    const token = this.normalizeStatusToken(current);
    const match = token
      ? this.statusEditDraft.status.find((s) => this.normalizeStatusToken(s.value) === token || this.normalizeStatusToken(s.guid) === token)
      : null;
    this.statusEditActiveGuid = match?.guid ?? this.statusEditDraft.status[0]?.guid ?? null;
    this.syncStatusColor();
    (this.gridCell as any)?.updatePosition?.();
    this.focusStatusField('Nome da etiqueta');
  }

  exitStatusEdit(): void {
    this.statusEditMode = false;
    this.statusEditDraft = null;
    this.statusEditActiveGuid = null;
    this.statusEditSaving = false;
    this.statusEditError = null;
    this.statusDeleteTarget = null;
    this.statusColorError = null;
    this.statusSearch.set('');
    this.statusShowAll.set(true);
    (this.gridCell as any)?.updatePosition?.();
    this.focusStatusField('Pesquisar etiquetas');
  }

  private focusStatusField(label: string): void {
    afterNextRender(() => {
      if (this.destroyRef.destroyed) return;
      const field = this.editorElement.nativeElement.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`);
      field?.focus({preventScroll: true});
      field?.select();
    }, {injector: this.renderInjector});
  }

  editingRowTitle(): string {
    const row = this.cell?.element;
    const field = this.cell?.column?.options?.rowLabelField;
    return String((field ? row?.[field] : null) ?? row?.turma ?? row?.nome ?? row?.name ?? row?.title ?? row?.id ?? '');
  }

  selectStatusDraft(option: IStatusOption): void {
    if (!this.statusEditMode) return;
    this.statusEditActiveGuid = option?.guid ?? null;
  }

  get activeStatusDraft(): IStatusOption | null {
    const guid = this.statusEditActiveGuid;
    if (!guid) return null;
    return this.statusEditDraft?.status?.find((s) => s.guid === guid) ?? null;
  }

  setActiveStatusColor(color: string): void {
    const active = this.activeStatusDraft;
    if (!active) return;
    active.style = `background-color: ${color};`;
    this.syncStatusColor();
  }

  updateCustomStatusColor(value: string): void {
    const hex = value.trim().replace(/^#?([a-f\d]{3})$/i, (_, digits: string) =>
      '#' + digits.split('').map(digit => digit + digit).join(''));
    if (!/^#[a-f\d]{6}$/i.test(hex)) {
      this.statusColorError = 'Informe uma cor HEX válida (ex.: #579BFC).';
      return;
    }
    this.setActiveStatusColor(hex);
  }

  private syncStatusColor(): void {
    const document = this.editorElement.nativeElement.ownerDocument;
    const swatch = document.createElement('span');
    swatch.style.cssText = this.activeStatusDraft?.style ?? '';
    swatch.style.display = 'none';
    document.body.appendChild(swatch);
    const color = document.defaultView?.getComputedStyle(swatch).backgroundColor ?? '';
    swatch.remove();
    const channels = color.match(/^rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/i);
    this.statusColorHex = channels
      ? '#' + channels.slice(1, 4).map(channel => Number(channel).toString(16).padStart(2, '0')).join('')
      : '#c4c4c4';
    this.statusColorError = null;
  }

  isActiveStatusColor(color: string): boolean {
    const active = this.activeStatusDraft;
    if (!active?.style) return false;
    const m = active.style.match(/background-color\s*:\s*([^;]+)\s*;?/i);
    if (!m?.[1]) return false;
    return m[1].trim() === color.trim();
  }

  updateStatusDraftText(option: IStatusOption, event: Event): void {
    const el = event.target as HTMLInputElement | null;
    if (!el) return;
    option.text = el.value;
  }

  updateStatusDraftValue(option: IStatusOption, event: Event): void {
    const el = event.target as HTMLInputElement | null;
    if (!el) return;
    option.value = el.value.trim() || null;
  }

  addStatusDraft(): void {
    const draft = this.statusEditDraft;
    if (!draft) return;

    const guid = this.newGuid();
    const color = this.statusColorPalette[this.statusColorPalette.length - 2] ?? 'rgb(196, 196, 196)';
    draft.status.push({
      guid,
      text: 'Nova etiqueta',
      value: null,
      class: null,
      style: `background-color: ${color};`,
    });
    this.statusEditActiveGuid = guid;
  }

  removeStatusDraft(option: IStatusOption, event?: MouseEvent): void {
    event?.stopPropagation();
    const draft = this.statusEditDraft;
    if (!draft) return;

    draft.status = (draft.status ?? []).filter((s) => s.guid !== option.guid);
    if (this.statusEditActiveGuid === option.guid) {
      this.statusEditActiveGuid = draft.status[0]?.guid ?? null;
    }
  }

  applyStatusEdits(): void {
    if (!this.canEditStatusList() || this.statusEditSaving || this.statusColorError) return;
    const column = this.cell?.column;
    if (!column) return;
    if (!this.statusEditDraft) return;

    const url = this._resolveUrl(column);
    if (!url) return;

    const validationError = this.validateStatusDraft(this.statusEditDraft, column);
    if (validationError) {
      this.statusEditError = validationError;
      return;
    }

    this.statusEditSaving = true;
    this.statusEditError = null;

    const payload: Partial<IStatus> = {
      name: this.statusEditDraft.name,
      status: this.statusEditDraft.status,
    };

    this.http
      .request<IStatus>((column?.options?.catalogWriteMethod ?? 'patch').toString().toUpperCase(), url, {
        body: payload,
        headers: {...this.resolveCatalogHeaders(column, 'update'), 'Content-Type': 'application/json'},
      })
      .pipe(
        take(1),
        catchError((err) => {
          console.error('[GridEditCell] Failed to save status list', err);
          this.statusEditError = 'Erro ao salvar status.';
          return of(null);
        }),
        finalize(() => {
          this.statusEditSaving = false;
          this._changeDetectorRef.markForCheck();
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((updated) => {
        if (!updated) return;
        column.list = updated;
        this.status$.next(updated);
        this.statusCatalog.set(url, updated);
        const catalogSource = column?.options?.catalogSourceResolved as GridCatalogSource<IStatus> | undefined;
        if (catalogSource?.endpoint) this.catalogService.set(catalogSource, updated);
        this.exitStatusEdit();
      });
  }

  refreshStatusList(): void {
    const column = this.cell?.column;
    if (!column) return;
    const url = this._resolveUrl(column);
    if (!url) return;
    this.statusCatalog.refresh(url);
  }

  private validateStatusDraft(draft: IStatus, column: any): string | null {
    if (draft.status.some(status => !status.text?.trim())) return 'Preencha o nome da etiqueta.';
    const preferred = (column?.options?.statusStorageKey ?? '').toString().trim().toLowerCase();
    const wantsValue = preferred === 'value';

    if (wantsValue && (draft.status ?? []).some((s) => !this.normalizeStatusToken(s.value))) {
      return 'Preencha o campo "valor" de todos os status (ex.: OK, ANALISAR, NI).';
    }

    const values = (draft.status ?? [])
      .map((s) => this.normalizeStatusToken(s.value))
      .filter((v): v is string => !!v);

    const seen = new Set<string>();
    for (const v of values) {
      const key = v.toUpperCase();
      if (seen.has(key)) {
        return `Valor duplicado: "${v}".`;
      }
      seen.add(key);
    }
    return null;
  }

  private cloneStatusList(list: IStatus): IStatus {
    return {
      id: list.id,
      guid: list.guid,
      name: list.name,
      status: (list.status ?? []).map((s) => ({...s})),
    };
  }

  private resolveCatalogHeaders(column: any, operation: 'load' | 'update'): Record<string, string> {
    const source = column?.options?.catalogHeaders;
    const value = typeof source === 'function'
      ? source({operation, endpoint: this._resolveUrl(column) ?? ''})
      : source;
    if (!value || typeof value.keys === 'function') {
      if (!value?.keys) return {};
      return value.keys().reduce((result: Record<string, string>, key: string) => {
        const header = value.get(key);
        if (header != null) result[key] = header;
        return result;
      }, {});
    }
    return value as Record<string, string>;
  }

  private newGuid(): string {
    const g: any = globalThis as any;
    if (g?.crypto?.randomUUID) return g.crypto.randomUUID();
    return `${Date.now().toString(16)}-${Math.random().toString(16).slice(2)}`;
  }

  private resolveStoredStatusValue(option: IStatusOption, column: any): string {
    const preferred = (column?.options?.statusStorageKey ?? '').toString().trim().toLowerCase();
    const wantsValue = preferred === 'value';
    const wantsGuid = preferred === 'guid';

    const value = this.normalizeStatusToken(option?.value);
    const guid = this.normalizeStatusToken(option?.guid);

    if (wantsValue) return value || guid || '';
    if (wantsGuid) return guid || value || '';

    // Auto: if the status has an explicit `value`, persist it. Otherwise, fallback to guid.
    return value || guid || '';
  }

  private getCurrentStatusValue(): any {
    const field = this.gridCell?.field;
    if (!field) return null;
    return this.cell?.element?.[field] ?? null;
  }

  private normalizeStatusToken(value: any): string | null {
    if (value == null) return null;
    if (typeof value === 'string') {
      const trimmed = value.trim();
      return trimmed ? trimmed : null;
    }
    if (typeof value === 'number' || typeof value === 'boolean') {
      return String(value);
    }
    if (typeof value === 'object') {
      const v = (value as any)?.value ?? (value as any)?.guid ?? (value as any)?.id;
      return this.normalizeStatusToken(v);
    }
    return String(value);
  }

  private initPersonValue(): void {
    const field = this.gridCell?.field;
    if (!field) return;
    const raw = this.cell?.element?.[field];
    this.personEditValue.set(raw ?? null);
  }

  private commitPersonValue(value: any): void {
    const field = this.gridCell?.field;
    if (!field) return;
    this.gridCell?.selectedValue.emit({value, field, status: 'selectChange'});
    this.gridCell?.close();
  }

  private getPersonSizeOption(
    key: 'dropdownWidth' | 'dropdownMinWidth' | 'dropdownMaxWidth',
  ): string | number | null {
    const value = this.cell?.column?.options?.[key];
    if (value == null || value === '') return null;
    return value as string | number;
  }

  private _resolveUrl(column: any): string {
    const endpoint: string = (column?.options?.endpoint ?? '').trim();
    const guid: string | undefined = column?.options?.guid;

    if (column?.options?.catalogEndpointResolved && endpoint) return endpoint;

    if (endpoint.includes('http') && !endpoint.includes(':guid')) {
      return endpoint;
    } else if (endpoint.includes('http') && endpoint.includes(':guid')) {
      return endpoint.replace(':guid', guid ?? '');
    } else if (endpoint.includes(':guid')) {
      const replacedApi = endpoint.replace(':guid', guid ?? '');
      return `${environment.api}/${replacedApi}`;
    } else {
      if (column?.type === 'status') {
        return `${environment.api}/status/${guid ?? ''}`;
      } else {
        return `${environment.api}/owners/${guid ?? ''}`;
      }
    }
  }

  filterOwner(value: string): Observable<any[]> {
    return this.obtainOwners().pipe(
      map(response => response.filter((option: any) => {
        return option.name.toLowerCase().indexOf(value.toLowerCase()) === 0
      }))
    )
  }

  _startExitAnimation() {
    this._animationState = 'void';
    this._changeDetectorRef.markForCheck();
  }

  _handleAnimationEvent(event: AnimationEvent) {
    this._isAnimating = event.phaseName === 'start';
    if (event.phaseName === 'done') {
      this._animationDone.next();
    }
  }

  _handleSelection(item: any, event: Event) {
    if (item) {
      (this._model ?? this._globalModel).add(item);
    }
    if ((!this._model || this._model.isComplete()) && !this._actionsPortal) {
      this.gridCell?.selectedValue.emit(item);
      this.gridCell?.close();
    }
  }

  _assignActions(portal: TemplatePortal<any> | null, forceRender: boolean) {
    this._model = portal ? this._globalModel.clone() : this._globalModel;
    this._actionsPortal = portal;
    if (forceRender) {
      this._changeDetectorRef.detectChanges();
    }
  }

  protected readonly parseNumeric = parseNumeric;

}
