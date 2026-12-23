import {
  booleanAttribute,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component, computed, contentChildren, DestroyRef, effect, HostListener, inject,
  ElementRef,
  Injector,
  input, model, numberAttribute,
  NgZone,
  ViewEncapsulation,
  untracked,
  OnDestroy,
  OnInit, output, signal, TemplateRef, ViewContainerRef, viewChild, viewChildren
} from '@angular/core';
import {animate, state, style, transition, trigger} from '@angular/animations';
import {HttpClient, HttpHeaders} from '@angular/common/http';
import {
  buffer,
  catchError,
  debounce,
  debounceTime,
  distinctUntilChanged,
  filter,
  groupBy,
  map,
  mergeMap,
  Observable,
  of,
  Subject,
  Subscription,
  switchMap,
  concatMap,
  take,
  tap,
  timer,
  throwError,
} from 'rxjs';
import {NiftyPaginationComponent} from '../pagination/pagination.component';
import {GridRowExpandCollapseDirective, NGridColumn, NSubgridColumn, TypeGridTemplate} from './directives/directives';
import {GridEditCellDirective} from './grid-edit-cell/grid-edit-cell.directive';
import {GridCellErrorPopoverDirective} from './grid-edit-cell/grid-cell-error-popover.directive';

import {GridDataSource, GridDataSourceMode, GridServerResponsePaths} from './grid-table.datasource';
import {NySort} from '../sort/sort';
import {
  CdkCell,
  CdkCellDef,
  CdkColumnDef,
  CdkFooterCell, CdkFooterCellDef, CdkFooterRow, CdkFooterRowDef,
  CdkHeaderCell,
  CdkHeaderCellDef, CdkHeaderRow, CdkHeaderRowDef, CdkNoDataRow, CdkRow, CdkRowDef,
  CdkTable
} from '@angular/cdk/table';
import {NgClass, NgStyle, NgTemplateOutlet} from '@angular/common';
import {getCurrencyFormatted, parseNumeric} from '../shared-core/utilities/utils.helper';
import {ApiService} from '../shared-core/services/api.service';
import {SortHeader} from '../sort/sort-header';
import {GridSubTableComponent} from './grid-sub-table/grid-sub-table.component';
import {Platform} from '@angular/cdk/platform';
import {
  GridPersistArgs,
  GridPersistBatchMode,
  GridPersistBodyMode,
  GridPersistConfig,
  GridPersistMethod,
  GridPersistOpsInput,
  GridPersistPatchOp,
  IGridCellPersistRequest,
  IGridColumn,
  IGridContextMenu,
  IGridItemChangePayload,
  IGridRow,
  IGridSubSelectionPayload,
  IGridStatusChangePayload
} from './interfaces/grid-interfaces';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {GridTemplateCell} from './grid-template-cell/grid-template-cell';
import {GridDetailIconComponent} from './grid-template-cell/grid-detail-icon';
import {MatTooltip} from '@angular/material/tooltip';
import {environment} from '../environment';
import {GridCellEditorService} from './grid-edit-cell/grid-cell-editor.service';
import {GridRowDetailsService} from './details/grid-row-details.service';
import {GridRowDetailsConfig} from './details/grid-row-details.types';
import {GridCellTypeRegistry} from './cell-types/grid-cell-type-registry.service';
import {provideDefaultGridCellTypes} from './cell-types/provide-default-grid-cell-types';
import {CdkScrollable} from '@angular/cdk/scrolling';
import {GridStatusCatalogService} from './status/grid-status-catalog.service';
import {GridCatalogService} from './catalog/grid-catalog.service';
import {isInlineEditor} from './utils/grid-inline-editor';
import {GridColumnResize} from './column-resize/grid-column-resize.component';
import {GridScrollbar, GridScrollbarMode} from './scrollbar/grid-scrollbar.component';
import {GridColumnSizing, GridColumnWidthChange} from './column-resize/grid-column-sizing';
import {configuredColumnWidth, GRID_COLUMN_MIN_WIDTH, gridTableMinWidth} from './column-resize/grid-column-layout';
import {GridTableAppearance} from './remote/grid-remote.types';
import {IGridColumnResizePayload} from './interfaces/grid-interfaces';
import {gridCellValuesEqual, normalizeGridCellValue} from './utils/grid-cell-value';
import {isGridColumnEditable} from './utils/grid-column-value';
import {SelectBox} from '../select-box/select-box.component';
import {errorToText, normalizeApiError} from '../shared-core/utilities/api-error';
import {GridTableStore} from './state';


import {GridContextMenuComponent} from './grid-context-menu/grid-context-menu.component';
import {Overlay, OverlayRef} from '@angular/cdk/overlay';
import {ComponentPortal} from '@angular/cdk/portal';

import {GridBulkSwitcherOptionsComponent} from './grid-bulk-switcher-options/grid-bulk-switcher-options.component';
import {
  GridCatalogSource,
  GridDataAdapter,
  GridRemoteConfig,
  GridPage,
  GridRemoteHeadersSource,
  GridRemoteTableSettings,
  GridTableDefinition,
  GridTablePreferences,
} from './remote/grid-remote.types';
import {GridRestDataAdapter} from './remote/grid-rest-data-adapter';
import {GridConfigurationService, GridPreferencesService} from './remote/grid-configuration.service';

export type GridTheme =
  'brand'
  | 'primary'
  | 'success'
  | 'navy-blue'
  | 'dark-blue'
  | 'gray'
  | 'gray-medium'
  | 'slate-blue'
  | 'steel-blue'
  | 'warning'
  | 'orange'
  | 'danger'
  | 'teal'
  | 'mint'
  | 'purple'
  | 'default';

type GridCellCoord = { rowIndex: number; colIndex: number };
type GridCellPersistKey = string;

type GridCellSaveState =
  | { status: 'saving'; baseValue: any; lastValue: any; rev: number; columnKey?: string }
  | { status: 'error'; baseValue: any; lastValue: any; error: unknown; rev: number; columnKey?: string };

type GridCellPersistChange = {
  key: GridCellPersistKey;
  rowId: string | number | null;
  rowIdentity: string | number;
  field: string;
  value: any;
  column: IGridColumn;
  rowSnapshot: IGridRow;
  rowRef: IGridRow;
  parentRow?: IGridRow | null;
  previousValue: any;
  rev: number;
};

type GridPersistMeta = {
  mode: GridPersistBatchMode;
  method: GridPersistMethod;
  endpoint: string | null;
  config: GridPersistConfig | null;
  useCustom: boolean;
  useAdapter: boolean;
  groupKey: string;
};

type GridPersistChangeWithMeta = GridCellPersistChange & {
  meta: GridPersistMeta;
};

type GridPersistResult =
  | { type: 'success'; changes: GridPersistChangeWithMeta[] }
  | { type: 'error'; changes: GridPersistChangeWithMeta[]; error: unknown }
  | { type: 'noop'; changes: GridPersistChangeWithMeta[] };

type GridRenderColumn = IGridColumn & {
  _isComment: boolean;
  _isNoPadding: boolean;
  _isFirstColumn: boolean;
  _stickyLeft: string | null;
  _isLastSticky: boolean;
};

let gridTableUid = 0;

@Component({
  selector: 'nifty-grid-table, grid-table',
  providers: [GridTableStore, GridCellTypeRegistry, GridCellEditorService, GridRowDetailsService, ...provideDefaultGridCellTypes()],
  imports: [
    GridColumnResize,
    NiftyPaginationComponent,
    CdkTable,
    CdkScrollable,
    CdkColumnDef,
    NySort,
    CdkCell,
    CdkCellDef,
    CdkHeaderRow,
    CdkHeaderRowDef,
    CdkRowDef,
    CdkRow,
    CdkFooterRowDef,
    CdkFooterRow,
    CdkNoDataRow,
    GridSubTableComponent,
    CdkHeaderCell,
    NgClass,
    NgStyle,
    SortHeader,
    CdkHeaderCellDef,
    GridRowExpandCollapseDirective,
    NgTemplateOutlet,
    CdkFooterCell,
    CdkFooterCellDef,
    GridTemplateCell,
    GridDetailIconComponent,
    GridEditCellDirective,
    GridCellErrorPopoverDirective,
    MatTooltip,
    SelectBox,
    GridScrollbar,
  ],
  templateUrl: './grid-table.component.html',
  styleUrls: ['./grid-table.component.css', './styles/grid-table.layout.css'],
  encapsulation: ViewEncapsulation.None,
  host: {
    class: 'ngt-root',
    '[attr.data-ngt-theme]': 'effectiveTheme()',
    '[attr.data-ngt-appearance]': 'effectiveAppearance()',
    '[attr.data-ngt-row-accent]': 'rowAccent() && effectiveAppearance() === "grid"',
    '[attr.data-ngt-static-table]': 'isStaticTableAppearance()',
    '[attr.data-ngt-hover]': 'effectiveHoverRows()',
    '[attr.data-ngt-header-style]': 'effectiveHeaderStyle()',
    '[attr.data-ngt-density]': 'effectiveDensity()',
    '[attr.data-ngt-striped]': 'effectiveStripedRows()',
    '[attr.data-ngt-subtable-connectors]': 'effectiveSubtableConnectors()',
  },

  animations: [
    trigger('detailExpand', [
      state('collapsed', style({height: '0px', minHeight: '0'})),
      state('expanded', style({height: '*'})),
      transition('expanded <=> collapsed', animate('225ms cubic-bezier(0.4,0.0,0.2,1)')),
    ])
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class GridTableComponent implements OnInit, OnDestroy {

  // --- Dependencies ---
  _platform = inject(Platform);
  http: HttpClient = inject(HttpClient);
  api: ApiService = inject(ApiService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly injector = inject(Injector);
  private readonly ngZone = inject(NgZone);
  private readonly viewContainerRef = inject(ViewContainerRef);
  private readonly store = inject(GridTableStore);
  private readonly cellEditor = inject(GridCellEditorService);
  private readonly details = inject(GridRowDetailsService);
  private readonly statusCatalog = inject(GridStatusCatalogService);
  private readonly catalogService = inject(GridCatalogService);
  private readonly configurationService = inject(GridConfigurationService);
  private readonly preferencesService = inject(GridPreferencesService);
  private readonly overlay = inject(Overlay);
  private contextMenuOverlayRef: OverlayRef | null = null;
  private bulkSwitcherOverlayRef: OverlayRef | null = null;
  private readonly columnStyleCache = new Map<string, Record<string, string>>();
  private readonly renderedStickyWidths = signal<ReadonlyMap<string, number>>(new Map());
  private readonly loadedColumnListUrls = new Set<string>();
  private readonly resolvedColumnLists = signal<Record<string, any>>({});

  // --- State ---
  _isServer = !this._platform.isBrowser;
  readonly searchText = signal('');
  dataSource!: GridDataSource;

  renderedRows = computed(() => this.store.renderedData());
  totalItems = computed(() => this.store.pagination().totalItems);
  isLoading = computed(() => this.isLoadingInput() || this.store.loading());
  readonly loadError = computed(() => this.store.error());

  // Row & cell selection state (monday-like basics)
  selectedRowIds = signal<ReadonlySet<string | number>>(new Set());
  private rowAnchorIndex = signal<number | null>(null);

  activeCell = signal<GridCellCoord | null>(null);
  private cellAnchor = signal<GridCellCoord | null>(null);
  private selectedRange = signal<{ r1: number; r2: number; c1: number; c2: number } | null>(null);
  private selectedCells = signal<ReadonlySet<string>>(new Set());

  // Cell persistence state (per cell), used to show "saving/error" UI and enable retry/undo later.
  private readonly cellSaveStates = signal<ReadonlyMap<GridCellPersistKey, GridCellSaveState>>(new Map());
  private readonly persistChanges$ = new Subject<GridCellPersistChange>();
  private readonly rowIdentityMap = new WeakMap<IGridRow, string>();
  private rowIdentitySeq = 0;

  // --- Inputs ---
  element = model<IGridRow>({});
  data = input<IGridRow[]>([]);
  class = input('');
  endpoint = input<string>('');
  remote = input<GridRemoteConfig<IGridRow> | null>(null);
  dataSourceAdapter = input<GridDataAdapter<IGridRow> | null>(null, {alias: 'data-source'});
  catalogs = input<Record<string, GridCatalogSource>>({});
  definitionEndpoint = input('', {alias: 'definition-endpoint'});
  bootstrapEndpoint = input('', {alias: 'bootstrap-endpoint'});
  preferencesEndpoint = input('', {alias: 'preferences-endpoint'});
  tableKey = input('', {alias: 'table-key'});
  userKey = input('anonymous', {alias: 'user-key'});
  rowDetails = input<GridRowDetailsConfig | null>(null, {alias: 'row-details'});
  subRowDetails = input<GridRowDetailsConfig | null>(null, {alias: 'sub-row-details'});
  configurationHeaders = input<GridRemoteHeadersSource | undefined>(undefined, {alias: 'configuration-headers'});
  preferencesLocalFallback = input(true, {transform: booleanAttribute, alias: 'preferences-local-fallback'});
  settingsOverrides = input<Partial<GridRemoteTableSettings>>({}, {alias: 'settings-overrides'});
  theme = input<GridTheme>('gray');
  appearance = input<GridTableAppearance>('grid');
  /** Faixa colorida na lateral das linhas (desligada por padrão). */
  rowAccent = input(false, {transform: booleanAttribute, alias: 'row-accent'});
  /** Mostra o ponto e o destaque das linhas alteradas na tabela (desligado por padrão). `data-edited="true"` fica na linha de qualquer forma. */
  showEditedIndicator = input(false, {transform: booleanAttribute, alias: 'show-edited-indicator'});
  headerStyle = input<'default' | 'muted' | 'board'>('default', {alias: 'header-style'});
  density = input<'compact' | 'default' | 'comfortable'>('default');
  stripedRows = input(false, {transform: booleanAttribute, alias: 'striped-rows'});
  hoverRows = input<boolean | null, unknown>(null, {alias: 'hover-rows', transform: value => value == null ? null : booleanAttribute(value)});
  subtableConnectors = input(true, {transform: booleanAttribute, alias: 'subtable-connectors'});
  /**
   * Rolagem horizontal da tabela e das sub-tabelas: `overlay` (padrão) é uma barra fina sobre a borda de baixo, que não ocupa altura e
   * fica presa no rodapé da tela quando a tabela é mais alta que ela; `native` mantém a barra do navegador.
   */
  scrollbar = input<GridScrollbarMode>('overlay');
  /** Redimensionar colunas arrastando o header; desativado por padrão. */
  resizableColumns = input(false, {transform: booleanAttribute, alias: 'resizable-columns'});
  showSearch = input(true, {transform: booleanAttribute, alias: 'show-search'});
  showReload = input(true, {transform: booleanAttribute, alias: 'show-reload'});
  showSubSearch = input(true, {transform: booleanAttribute, alias: 'show-sub-search'});
  showSubReload = input(true, {transform: booleanAttribute, alias: 'show-sub-reload'});
  readonly columnSizing = new GridColumnSizing();
  readonly columnResized = output<IGridColumnResizePayload>();
  /** Rodapé (desligado por padrão): `footer="true"`, `footer` ou `[show-footer]="true"`. */
  showFooter = input(false, {transform: booleanAttribute, alias: 'show-footer'});
  footer = input(false, {transform: booleanAttribute});
  readonly footerVisible = computed(() => this.showFooter() || this.footer());
  copyright = input('');
  columns = input<IGridColumn[]>([]);
  /** Navegar e selecionar células pelo teclado e mouse (desligado por padrão). Não interfere na edição por duplo clique. */
  enableCellNavigation = input(false, {transform: booleanAttribute, alias: 'enable-cell-navigation'});
  emitRowClicked = input(false, {transform: booleanAttribute, alias: 'emit-row-clicked'});
  persistCell = input<((req: IGridCellPersistRequest) => Observable<unknown>) | null>(null, {alias: 'persist-cell'});
  persistConfig = input<GridPersistConfig | null>(null, {alias: 'persist-config'});
  persistDebounceMs = input(350, {transform: numberAttribute, alias: 'persist-debounce-ms'});
  subPersistConfig = input<GridPersistConfig | null>(null, {alias: 'sub-persist-config'});
  subPersistDebounceMs = input(350, {transform: numberAttribute, alias: 'sub-persist-debounce-ms'});
  subItemField = input<string>('items', {alias: 'sub-item-field'});
  primaryKey = input<string>('id', {alias: 'primary-key'});
  subColumns = input<IGridColumn[]>([], {alias: 'sub-columns'});
  /**
   * Colunas da sub-tabela por linha: recebe a linha e as colunas de `sub-columns` e devolve as dessa linha (ex.: só as formas de
   * pagamento daquele curso). Sem ela, todas as linhas usam `sub-columns`.
   */
  subColumnsFor = input<((row: IGridRow, columns: IGridColumn[]) => IGridColumn[]) | null>(null, {alias: 'sub-columns-for'});
  endpointSubItem = input<string | ((element: IGridRow) => string)>('', {
    alias: 'endpoint-sub-item'
  });
  subRemote = input<GridRemoteConfig<IGridRow> | ((element: IGridRow) => GridRemoteConfig<IGridRow>) | null>(null, {alias: 'sub-remote'});
  comment = input(false, {transform: booleanAttribute});
  commentsAppendTo = input<string | HTMLElement | ElementRef<HTMLElement> | null>('body', {alias: 'comments-append-to'});
  asideSide = input<'left' | 'right'>('right', {alias: 'aside-side'});
  commentSubItem = input(false, {transform: booleanAttribute, alias: 'comment-sub-item'});
  subRowSelection = input(false, {transform: booleanAttribute, alias: 'sub-row-selection'});
  hasSubItems = input(false, {transform: booleanAttribute, alias: 'has-sub-items'});
  contextMenu = input<IGridContextMenu[]>([], {alias: 'context-menu'});
  subContextMenu = input<IGridContextMenu[]>([], {alias: 'sub-context-menu'});
  subToolbarTemplate = input<TemplateRef<any> | null>(null, {alias: 'sub-toolbar-template'});
  subToolbarLeftTemplate = input<TemplateRef<any> | null>(null, {alias: 'sub-toolbar-left-template'});
  subToolbarRightTemplate = input<TemplateRef<any> | null>(null, {alias: 'sub-toolbar-right-template'});
  perPage = input(5, {transform: numberAttribute, alias: 'per-page'});
  perPageSubItem = input(5, {transform: numberAttribute, alias: 'per-page-sub-item'});
  showPerPage = input(false, {transform: booleanAttribute, alias: 'show-per-page'});
  /** Faixa "1–25 de 130" na paginação; sem valor, só aparece na aparência `card`. */
  paginationSummary = input<boolean | null, unknown>(null, {alias: 'pagination-summary', transform: value => value == null ? null : booleanAttribute(value)});
  perPageOptionsInput = input<(number | string)[]>([10, 20, 30, 50, 100], {alias: 'per-page-options'});
  isLoadingInput = input(false, {transform: booleanAttribute, alias: 'is-loading'});
  params = input<Record<string, any> | (() => Record<string, any>) | null>(null);
  reloadDebounceMs = input(50, {transform: numberAttribute, alias: 'reload-debounce-ms'});
  serverResponsePaths = input<GridServerResponsePaths | null>(null, {alias: 'server-response-paths'});
  noDataText = input('Não há dados para mostrar.', {alias: 'no-data-text'});
  noDataIcon = input('pli-window-2', {alias: 'no-data-icon'});

  // --- Outputs ---
  readonly rowClicked = output<IGridRow>(); // Emits when a row is clicked
  readonly itemChanged = output<IGridItemChangePayload>(); // Emits when an editable cell value changes
  readonly statusChanged = output<IGridStatusChangePayload>(); // Emits when a toggle/switcher changes
  readonly subSelectionChanged = output<IGridSubSelectionPayload>();
  readonly definitionLoaded = output<GridTableDefinition>();
  readonly preferencesLoaded = output<GridTablePreferences | null>();
  readonly preferencesSaved = output<GridTablePreferences>();

  // --- View/Content Children ---
  paginator = viewChild<NiftyPaginationComponent>('gridPagination');
  sort = viewChild(NySort);
  gridTableEl = viewChild<ElementRef<HTMLElement>>('gridTable');
  gridRootEl = viewChild('gridRoot', {read: ElementRef<HTMLElement>});

  // Template References
  columnDefinitions = contentChildren<NGridColumn>(NGridColumn, {descendants: true});
  subColumnDefinitions = contentChildren<NSubgridColumn>(NSubgridColumn, {descendants: true});
  cellTemplateList = viewChildren(TypeGridTemplate);
  subGrids = viewChildren(GridSubTableComponent);

  // --- Computed Properties ---
  readonly hasCommentColumn = computed(() => this.store.visibleColumns().some((column) => ['comment', 'activity', 'activities', 'details'].includes(column?.type)));
  readonly viewColumns = computed<GridRenderColumn[]>(() => {
    const resolvedLists = this.resolvedColumnLists();
    const hasComment = this.hasCommentColumn();
    const visibleCols = this.store.visibleColumns();
    const result: GridRenderColumn[] = [];

    let lastStickyIndex = -1;
    for (const [idx, col] of visibleCols.entries()) {
      if (col?.sticky) lastStickyIndex = idx;
    }

    let stickyOffset = 0;
    for (const [index, column] of visibleCols.entries()) {
      const key = this.getColumnListKey(column);
      const list = Object.prototype.hasOwnProperty.call(resolvedLists, key)
        ? resolvedLists[key]
        : column.list;
      const catalogSource = this.resolveCatalogSource(column);
      const catalogWriteEndpoint = catalogSource ? this.resolveCatalogWriteEndpoint(catalogSource) : null;

      const isSticky = !!column.sticky;
      const stickyLeft = isSticky ? `${stickyOffset}px` : null;
      if (isSticky) {
        stickyOffset += this.resolveColumnWidthPx(column);
      }

      result.push({
        ...column,
        list,
        options: catalogSource
          ? {
              ...(column.options ?? {}),
              endpoint: catalogWriteEndpoint ?? catalogSource.endpoint,
              catalogHeaders: catalogSource.headers,
              catalogEndpointResolved: true,
              catalogSourceResolved: catalogSource,
              catalogWriteMethod: catalogSource.writeMethod ?? 'patch',
            }
          : column.options,
        _isComment: ['comment', 'activity', 'activities', 'details'].includes(column.type),
        _isNoPadding: ['switcher', 'status', 'person', 'comment', 'activity', 'activities', 'details'].includes(column.type),
        _isFirstColumn: index === 0 || (index === 1 && hasComment),
        _stickyLeft: stickyLeft,
        _isLastSticky: isSticky && index === lastStickyIndex,
      });
    }

    return result;
  });
  /**
   * Reports whether every visible column has a configured width. In partial
   * layouts, configured columns stay fixed and the others fill remaining space.
   */
  readonly allColumnsHaveConfiguredWidths = computed(() => {
    const columns = this.viewColumns();
    return columns.length > 0 && columns.every(column => this.hasConfiguredWidth(column));
  });
  readonly tableMinWidth = computed(() => gridTableMinWidth(this.viewColumns(), this.columnSizing.widths()));
  private hasConfiguredWidth(column: IGridColumn): boolean {
    return this.columnSizing.widths().has(column.columnDef)
      || !!column.width
      || /\bnft-(?:w)?\d+\b/.test(column.class ?? '');
  }
  displayedColumns = computed(() => this.store.visibleColumnDefs());
  templates = computed<Record<string, TemplateRef<any>>>(() => {
    const columnDefs = this.columnDefinitions();
    if (!columnDefs) return {};
    const templates: Record<string, TemplateRef<any>> = {};
    for (const col of columnDefs) {
      if (col.template) {
        templates[col.column()] = col.template;
      }
    }
    return templates;
  });
  cellTemplates = computed<Record<string, TemplateRef<any>>>(() => {
    const templates: Record<string, TemplateRef<any>> = {};
    for (const template of this.cellTemplateList()) {
      templates[template.typeTemplate()] = template.templateRef;
    }
    return templates;
  });
  subItems = computed(() => {
    return this.resolveSubItems(this.element());
  });

  resolveSubItems(element?: IGridRow | null): IGridRow[] {
    const currentElement = element ?? this.element();
    const field = this.effectiveSubItemField();
    if (this.endpointSubItem() || !currentElement || !field) {
      return [];
    }
    const subData = currentElement[field];
    return Array.isArray(subData) ? subData : [];
  }
  gridClass = computed(() => `nifty-grid-${this.effectiveTheme()} ${this.class() || ''}`);
  readonly gridId = `nifty-grid-${gridTableUid++}`;
  activeDescendantId = computed(() => {
    if (!this.enableCellNavigation()) return null;
    const active = this.activeCell();
    if (!active) return null;
    return this.cellDomId(active.rowIndex, active.colIndex);
  });

  private readonly sortFieldById = computed(() => {
    const cols = this.configuredColumns() ?? [];
    return new Map((cols ?? []).map((col) => [col.columnDef, col.sortField ?? col.field] as const));
  });

  private readonly resolveSortField = (sortId: string): string => {
    return this.sortFieldById().get(sortId) ?? sortId;
  };

  readonly perPageOptions = computed(() => this.normalizePerPageOptions(this.perPageOptionsInput()));
  readonly perPageSelectOptions = computed(() =>
    this.perPageOptions().map((value) => ({
      value,
      label: String(value),
    }))
  );
  readonly perPageState = signal<number>(this.perPage());
  private readonly activeRemoteAdapter = computed<GridDataAdapter<IGridRow> | null>(() => {
    const provided = this.dataSourceAdapter();
    if (provided) return provided;
    const config = this.remote();
    return config?.endpoint ? new GridRestDataAdapter<IGridRow>(this.http, config) : null;
  });
  private readonly remoteDefinition = signal<GridTableDefinition | null>(null);
  private readonly remoteSettings = signal<GridRemoteTableSettings | null>(null);
  private readonly remotePreferences = signal<GridTablePreferences | null>(null);
  private readonly bootstrapCatalogValues = signal<Record<string, unknown>>({});
  private readonly bootstrapHasPreferences = signal(false);
  private readonly bootstrapPage = signal<GridPage<IGridRow> | null>(null);
  private readonly definitionReady = signal(false);
  private readonly preferencesReady = signal(false);
  private readonly preferencesSave$ = new Subject<GridTablePreferences>();
  readonly configuredColumns = computed(() => this.applyColumnOrder(
    this.mergeRemoteColumns(this.remoteDefinition()?.columns ?? [], this.columns()),
    this.remotePreferences()?.columnOrder,
  ));
  readonly configuredSubColumns = computed(() => this.mergeRemoteColumns(this.remoteDefinition()?.subtable?.columns ?? [], this.subColumns()));
  /** Última resposta de `sub-columns-for` por linha: a mesma lista a cada ciclo enquanto a linha, a função e as colunas não mudam. */
  private readonly subColumnsByRow = new WeakMap<object, {resolver: unknown; base: IGridColumn[]; columns: IGridColumn[]}>();

  /** Colunas da sub-tabela de uma linha: as de `sub-columns`, ou as que `sub-columns-for` escolher para ela. */
  subColumnsOf(row: IGridRow): IGridColumn[] {
    const base = this.configuredSubColumns();
    const resolver = this.subColumnsFor();
    if (!resolver || !row || typeof row !== 'object') return base;
    const cached = this.subColumnsByRow.get(row);
    if (cached && cached.resolver === resolver && cached.base === base) return cached.columns;
    const columns = resolver(row, base);
    this.subColumnsByRow.set(row, {resolver, base, columns});
    return columns;
  }
  readonly detailsTableKey = computed(() => this.tableKey().trim() || this.remote()?.endpoint || this.endpoint() || `grid:${typeof location === 'undefined' ? '' : location.pathname}:${this.columns().map(column => column.columnDef).join(',')}`);
  readonly effectiveCatalogs = computed(() => ({...(this.remoteDefinition()?.catalogs ?? {}), ...(this.catalogs() ?? {})}));
  readonly effectiveTheme = computed<GridTheme>(() => (this.settingsOverrides().theme ?? this.remotePreferences()?.theme ?? this.remoteSettings()?.theme ?? this.theme()) as GridTheme);
  readonly effectiveAppearance = computed<GridTableAppearance>(() => this.settingsOverrides().appearance ?? this.remotePreferences()?.appearance ?? this.remoteSettings()?.appearance ?? this.appearance());
  readonly isStaticTableAppearance = computed(() => !['grid', 'clean'].includes(this.effectiveAppearance()));
  readonly effectiveDensity = computed<'compact' | 'default' | 'comfortable'>(() => this.settingsOverrides().density ?? this.remotePreferences()?.density ?? this.remoteSettings()?.density ?? (this.effectiveAppearance() === 'small' && this.density() === 'default' ? 'compact' : this.density()));
  readonly effectiveHeaderStyle = computed<'default' | 'muted' | 'board'>(() => this.settingsOverrides().headerStyle ?? this.remoteSettings()?.headerStyle ?? this.headerStyle());
  readonly effectiveStripedRows = computed(() => this.settingsOverrides().stripedRows ?? this.remoteSettings()?.stripedRows ?? (this.stripedRows() || this.effectiveAppearance() === 'striped'));
  readonly effectiveHoverRows = computed(() => this.settingsOverrides().hoverRows ?? this.remoteSettings()?.hoverRows ?? this.hoverRows() ?? (!this.isStaticTableAppearance() || ['hover', 'soft', 'card'].includes(this.effectiveAppearance())));
  readonly effectivePaginationSummary = computed(() => this.paginationSummary() ?? this.effectiveAppearance() === 'card');
  /** "26–50 de 130" (página atual do paginador e itens por página); vazio sem itens. */
  readonly paginationRange = computed(() => {
    const total = this.totalItems();
    if (!total) return '';
    const perPage = this.perPageState();
    const pageSize = Number.isFinite(perPage) && perPage > 0 ? perPage : total;
    const pages = Math.max(1, Math.ceil(total / pageSize));
    const page = Math.min(Math.max(1, this.paginator()?.page() ?? 1), pages);
    const first = (page - 1) * pageSize + 1;
    const last = Math.min(total, page * pageSize);
    const format = (value: number) => value.toLocaleString('pt-BR');
    return `${format(first)}–${format(last)} de ${format(total)}`;
  });
  readonly effectiveSubtableConnectors = computed(() => this.settingsOverrides().subtableConnectors ?? this.remoteSettings()?.subtableConnectors ?? this.subtableConnectors());
  readonly effectiveSubItemField = computed(() => this.remoteDefinition()?.subtable?.field ?? this.subItemField());
  readonly effectiveHasSubItems = computed(() => this.hasSubItems() || !!this.remoteDefinition()?.subtable);
  readonly effectiveSubRowSelection = computed(() => this.remoteDefinition()?.subtable?.rowSelection ?? this.subRowSelection());
  readonly effectiveCommentSubItem = computed(() => this.remoteDefinition()?.subtable?.comments ?? this.commentSubItem());
  private readonly remoteConfigurationReady = computed(() => {
    const definitionRequired = !!(this.bootstrapEndpoint().trim() || this.definitionEndpoint().trim());
    const preferencesRequired = !!this.preferencesEndpoint().trim();
    return (!definitionRequired || this.definitionReady()) && (!preferencesRequired || this.preferencesReady());
  });

  public getColumnStyle(column: IGridColumn, element?: IGridRow): Record<string, string> {
    const align = column.align || (['status', 'switcher', 'comment', 'activity', 'activities', 'details'].includes(column.type) ? 'center' : 'left');
    const justify = this.resolveJustify(align, column, element);
    const valign = column.valign || 'middle';
    const alignItems = this.resolveValign(valign);
    const override = this.columnSizing.widths().get(column.columnDef);
    const width = override != null ? `${override}px` : configuredColumnWidth(column) ?? '';
    const className = column.class ?? '';
    const stickyLeft = (column as GridRenderColumn)._stickyLeft ?? '';
    const cacheKey = `${column.columnDef}|${width}|${column.minWidth ?? ''}|${column.maxWidth ?? ''}|${className}|${justify}|${alignItems}|${stickyLeft}`;
    const cached = this.columnStyleCache.get(cacheKey);
    if (cached) return cached;

    const styles: Record<string, string> = {};
    if (override != null) styles['--ngt-column-width'] = width;
    if (override != null) {
      // User widths take precedence over schema widths and remain exact.
      styles['width'] = width;
      styles['min-width'] = width;
      styles['max-width'] = width;
      styles['flex'] = '0 0 auto';
    } else if (width) {
      // A configured or user-resized width is an exact contract, whether or
      // not the other columns have widths. Unconfigured columns take the slack.
      styles['width'] = width;
      styles['min-width'] = column.minWidth ? `${column.minWidth}px` : width;
      styles['max-width'] = width;
      styles['flex'] = '0 0 auto';
    } else {
      // Columns without an explicit width keep the flex behavior and fill the
      // remaining table space. A minWidth protects important content without
      // turning the column into a fixed-width column.
      const hasWidthClass = column.class && (column.class.includes('nft-w') || /\bnft-\d+/.test(column.class));
      if (!hasWidthClass) {
        styles['flex'] = '1 0 0px';
      }
      if (!hasWidthClass) styles['min-width'] = `${column.minWidth ?? GRID_COLUMN_MIN_WIDTH}px`;
      if (column.maxWidth) styles['max-width'] = `${column.maxWidth}px`;
    }

    if (stickyLeft) {
      styles['left'] = stickyLeft;
    }

    styles['justify-content'] = justify;
    styles['align-items'] = alignItems;
    this.columnStyleCache.set(cacheKey, styles);
    return styles;
  }


  private resolveColumnWidthPx(column: IGridColumn): number {
    const rendered = this.renderedStickyWidths().get(column.columnDef);
    if (rendered != null) return rendered;
    const override = this.columnSizing.widths().get(column.columnDef);
    if (override != null) return override;
    if (column.width) {
      const parsed = parseFloat(String(column.width));
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
    if (['comment', 'activity', 'activities', 'details'].includes(column.type)) return 50;
    const cls = column.class ?? '';
    const match = cls.match(/\bnft-w(\d+)\b/);
    if (match?.[1]) {
      const parsed = parseInt(match[1], 10);
      if (Number.isFinite(parsed) && parsed > 0) return parsed;
    }
    return column.minWidth ?? GRID_COLUMN_MIN_WIDTH;
  }

  private measureStickyColumnWidths(root: HTMLElement, columnDefs: readonly string[]): void {
    const widths = new Map<string, number>();
    const headerCells = root.querySelectorAll<HTMLElement>(':scope > .ngt-header-row > [data-column-def]');
    for (const cell of headerCells) {
      const columnDef = cell.dataset['columnDef'];
      if (!columnDef || !columnDefs.includes(columnDef)) continue;
      const width = cell.getBoundingClientRect().width;
      if (Number.isFinite(width) && width > 0) widths.set(columnDef, width);
    }

    const previous = this.renderedStickyWidths();
    const unchanged = previous.size === widths.size
      && [...widths].every(([key, width]) => Math.abs((previous.get(key) ?? -1) - width) < 0.5);
    if (unchanged) return;
    this.renderedStickyWidths.set(widths);
    this.columnStyleCache.clear();
  }

  resizeColumn(column: IGridColumn, change: GridColumnWidthChange): void {
    this.columnSizing.apply(column.columnDef, change);
    this.columnStyleCache.clear();
    if (change.phase === 'end') {
      this.columnResized.emit({column, width: change.width});
      this.queuePreferencesSave({columnWidths: Object.fromEntries(this.columnSizing.widths())});
    }
  }

  private resolveJustify(align: 'left' | 'center' | 'right', column?: IGridColumn, element?: IGridRow): string {
    if (column && element) {
      // Forçamos alinhamento à esquerda para textbox e person quando houver valor
      if (column.type === 'textbox' || column.type === 'person') {
        const value = element[column.field];
        const hasValue = value != null && value !== '' && value !== '-';
        if (hasValue) {
          return 'flex-start';
        }
      }

      const value = element[column.field];
      const hasValue = value != null && value !== '' && value !== '-';
      if (!hasValue && this.canEditColumn(column)) {
        return 'center';
      }
    }
    switch (align) {
      case 'center': return 'center';
      case 'right': return 'flex-end';
      default: return 'flex-start';
    }
  }

  private resolveValign(valign: 'top' | 'middle' | 'bottom'): string {
    switch (valign) {
      case 'top': return 'flex-start';
      case 'bottom': return 'flex-end';
      default: return 'center';
    }
  }

  private getColumnListKey(column: IGridColumn): string {
    return column?.columnDef || column?.field || '';
  }

  private setResolvedColumnList(column: IGridColumn, list: any): void {
    const key = this.getColumnListKey(column);
    if (!key) return;
    this.resolvedColumnLists.update((state) => {
      if (state[key] === list) return state;
      return {
        ...state,
        [key]: list,
      };
    });
    this.cdr.markForCheck();
  }

  private preloadColumnList(column: IGridColumn): void {
    if (!column) return;
    const catalogName = typeof column?.options?.catalog === 'string' ? column.options.catalog : null;
    const bootstrapValue = catalogName ? this.bootstrapCatalogValues()?.[catalogName] : undefined;
    if (bootstrapValue !== undefined) {
      this.setResolvedColumnList(column, bootstrapValue);
      return;
    }
    const source = this.resolveCatalogSource(column);
    if (column.list != null) {
      this.setResolvedColumnList(column, column.list);
      if (source && column?.options?.catalog) this.catalogService.set(source, column.list);
      if (source && column.type === 'status') this.statusCatalog.set(this.resolveCatalogWriteEndpoint(source) ?? source.endpoint, column.list);
      return;
    }
    if (!source?.endpoint) return;
    const cacheKey = source.cacheKey ?? source.endpoint;
    if (this.loadedColumnListUrls.has(cacheKey)) return;
    this.loadedColumnListUrls.add(cacheKey);

    this.catalogService
      .get<any>(source, {fallback: column.type === 'status' ? null : []})
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((data) => {
        if (data == null) return;
        if (column.type === 'status') this.statusCatalog.set(this.resolveCatalogWriteEndpoint(source) ?? source.endpoint, data);
        this.setResolvedColumnList(column, data);
      });
  }

  private resolveCatalogSource(column: IGridColumn): GridCatalogSource | null {
    const configured = column?.options?.catalog;
    const source = typeof configured === 'string'
      ? this.effectiveCatalogs()?.[configured]
      : configured && typeof configured === 'object' ? configured as GridCatalogSource : null;
    const endpoint = source?.endpoint ?? column?.options?.endpoint ?? column?.endpoint;
    if (!endpoint) return null;
    const guid = String(column?.options?.guid ?? '');
    const url = source
      ? String(endpoint).replace(':guid', encodeURIComponent(guid))
      : this._resolveUrl({...column, options: {...(column.options ?? {}), endpoint}});
    if (!url) return null;
    const replaceTokens = (value: string | undefined) => value
      ? value.replace(':guid', encodeURIComponent(guid)).replace(':listId', encodeURIComponent(String(source?.listId ?? ''))).replace(':id', encodeURIComponent(String(source?.listId ?? guid)))
      : undefined;
    return {
      ...(source ?? {}),
      endpoint: replaceTokens(url)!,
      writeEndpoint: replaceTokens(source?.writeEndpoint),
      headers: source?.headers ?? this.remote()?.headers,
    };
  }

  private resolveCatalogWriteEndpoint(source: GridCatalogSource): string | null {
    return (source.writeEndpoint ?? source.endpoint ?? '').toString().trim() || null;
  }

  onPerPageSelected(item: any): void {
    const value = Number(item?.value ?? item?.id ?? item);
    if (!Number.isFinite(value)) return;
    const normalized = this.normalizePerPage(value, this.perPageOptions(), true);
    this.perPageState.set(normalized);
    this.queuePreferencesSave({pageSize: normalized});
  }

  private normalizePerPageOptions(input: (number | string)[] | null | undefined): number[] {
    const raw = Array.isArray(input) ? input : [];
    const cleaned = raw
      .map((value) => Number(value))
      .filter((value) => Number.isFinite(value) && value > 0)
      .map((value) => Math.floor(value));
    const deduped = Array.from(new Set(cleaned));
    return deduped.length ? deduped : [10, 20, 30, 50, 100];
  }

  private normalizePerPage(value: number, options: number[], enforceOptions: boolean): number {
    if (!Number.isFinite(value) || value < 1) {
      return enforceOptions ? (options[0] ?? 10) : value;
    }
    const base = Math.floor(value);
    if (enforceOptions && options.length && !options.includes(base)) return options[0];
    return base;
  }

  // --- variables ---
  // rowError = signal(false);
  // changeColor = signal(false);


  // --- Lifecycle Hooks ---

  constructor() {
    this.dataSource = new GridDataSource(
      [],
      undefined,
      undefined,
      '',
      this.http,
      {
        store: this.store,
        injector: this.injector,
      },
    );

    this.setupPersistPipeline();
    this.setupPreferencesPipeline();

    effect(() => {
      const context = {
        config: this.rowDetails(), tableKey: this.detailsTableKey(), userKey: this.userKey(), columns: this.configuredColumns(),
        externalComments: !!(this.activeRemoteAdapter()?.update || this.persistCell() || this.persistConfig()?.endpoint || this.endpoint()),
        rowId: (row: IGridRow) => this.getRowId(row),
        resolveRow: (row: IGridRow) => this.dataSource.resolveRow(row),
        patch: (row: IGridRow, field: string, value: unknown) => {
          this.dataSource.updateCell(row, field, value, this.getRowId(row) ?? this.resolveRowIdentity(row));
        },
      };
      untracked(() => { this.details.configure(context); this.details.hydrate(this.renderedRows()); });
    });
    effect(() => {
      const rows = this.renderedRows();
      untracked(() => this.details.hydrate(rows));
    });

    effect((onCleanup) => {
      const bootstrapEndpoint = this.bootstrapEndpoint().trim();
      const definitionEndpoint = this.definitionEndpoint().trim();
      const headers = this.configurationHeaders() ?? this.remote()?.headers;
      this.bootstrapPage.set(null);
      const request$: Observable<any> | null = bootstrapEndpoint
        ? this.configurationService.loadBootstrap(bootstrapEndpoint, headers)
        : definitionEndpoint
          ? this.configurationService.loadDefinition(definitionEndpoint, headers).pipe(map(definition => ({definition})))
          : null;
      if (!request$) {
        this.remoteDefinition.set(null);
        this.remoteSettings.set(null);
        this.bootstrapCatalogValues.set({});
        this.bootstrapHasPreferences.set(false);
        this.definitionReady.set(true);
        return;
      }
      this.definitionReady.set(false);
      this.bootstrapHasPreferences.set(false);
      const subscription = request$.subscribe({
        next: response => this.applyRemoteBootstrap(response),
        error: () => this.definitionReady.set(true),
        complete: () => this.definitionReady.set(true),
      });
      onCleanup(() => subscription.unsubscribe());
    });

    effect((onCleanup) => {
      const tableKey = this.tableKey().trim() || this.remoteDefinition()?.key || '';
      if ((this.bootstrapEndpoint().trim() || this.definitionEndpoint().trim()) && !this.definitionReady()) return;
      if (!tableKey) {
        this.remotePreferences.set(null);
        this.columnSizing.widths.set(new Map());
        this.columnStyleCache.clear();
        this.preferencesReady.set(!this.preferencesEndpoint().trim());
        return;
      }
      if (this.bootstrapHasPreferences()) {
        this.preferencesReady.set(true);
        return;
      }
      this.preferencesReady.set(!this.preferencesEndpoint().trim());
      const subscription = this.preferencesService.load({
        endpoint: this.preferencesEndpoint().trim() || undefined,
        headers: this.configurationHeaders() ?? this.remote()?.headers,
        tableKey,
        userKey: this.userKey(),
        localFallback: this.preferencesLocalFallback(),
      }).subscribe(preferences => {
        this.applyPreferences(preferences);
        this.preferencesReady.set(true);
      });
      onCleanup(() => subscription.unsubscribe());
    });

    effect(() => {
      const rawPerPage = this.remotePreferences()?.pageSize ?? this.remoteSettings()?.pageSize ?? this.perPage();
      const options = this.perPageOptions();
      const normalized = this.normalizePerPage(rawPerPage, options, this.showPerPage());
      this.perPageState.set(normalized);
    });

    effect(() => {
      const currentPaginator = this.paginator();
      const currentSort = this.sort();
      const currentRemote = this.remote();
      const currentAdapter = this.activeRemoteAdapter();
      const initialPage = this.bootstrapPage();
      const remoteReady = this.remoteConfigurationReady();
      const currentEndpoint = currentRemote?.endpoint ?? this.endpoint();
      const currentParams = this.params();
      const responsePaths = this.serverResponsePaths();
      const reloadDebounceMs = this.reloadDebounceMs();
      const currentColumns = this.configuredColumns();
      const itemsPerPage = this.perPageState();
      const primaryKey = this.primaryKey();

      if (!currentPaginator || !currentSort) return;
      if (currentAdapter && !remoteReady) return;
      // Wait for input propagation instead of issuing a request with paginator defaults.
      if (currentPaginator.itemsPerPage() !== itemsPerPage) return;

      const endpoint = (currentEndpoint ?? '').trim() || (currentAdapter ? 'adapter://grid' : '');
      const desiredMode: GridDataSourceMode = currentAdapter || endpoint ? 'server' : 'client';
      
      untracked(() => {
        this.store.configure({
          mode: desiredMode,
          endpoint,
          params: currentParams ?? null,
          serverResponsePaths: responsePaths,
          columns: currentColumns,
          primaryKey,
          itemsPerPage: itemsPerPage,
          adapter: currentAdapter,
        });

        this.dataSource.syncBindings({
          paginator: currentPaginator,
          sort: currentSort,
          endpoint,
          mode: desiredMode,
          params: currentParams,
          serverResponsePaths: responsePaths,
          reloadDebounceMs: reloadDebounceMs ?? undefined,
          resolveSortField: this.resolveSortField,
          itemsPerPage: itemsPerPage,
          page: currentPaginator.page(),
          adapter: currentAdapter,
          initialPage,
        });
        if (initialPage) this.bootstrapPage.set(null);
      });
    });

    effect(() => {
      const currentColumns = this.configuredColumns();
      if (!this.definitionReady()) return;
      untracked(() => {
        const prev = this.store.columns();
        if (currentColumns?.length !== prev?.length || currentColumns?.some((c, i) => c.field !== prev[i]?.field || c.columnDef !== prev[i]?.columnDef)) {
          this.store.setColumns(currentColumns);
        }
      });
    });

    effect(() => {
      const currentData = this.data();
      const endpoint = this.remote()?.endpoint ?? this.endpoint();
      const adapter = this.activeRemoteAdapter();
      untracked(() => {
        if (endpoint?.trim() || adapter) return;
        this.store.configure({mode: 'client'});
        this.store.replaceData(currentData);
      });
    });

    effect(() => {
      const rows = this.renderedRows();
      const cols = this.viewColumns();
      if (!this.enableCellNavigation()) {
        untracked(() => {
          this.activeCell.set(null);
          this.cellAnchor.set(null);
          this.selectedRange.set(null);
          this.selectedCells.set(new Set());
        });
        return;
      }
      if (!rows.length || !cols.length) {
        untracked(() => {
          this.activeCell.set(null);
          this.cellAnchor.set(null);
          this.selectedRange.set(null);
        });
        return;
      }

      untracked(() => {
        const current = this.activeCell() ?? {rowIndex: 0, colIndex: 0};
        const clamped = this.clampCell(current, rows.length, cols.length);
        if (!this.activeCell() || clamped.rowIndex !== current.rowIndex || clamped.colIndex !== current.colIndex) {
          this.activeCell.set(clamped);
        }

        if (!this.cellAnchor()) {
          this.cellAnchor.set(clamped);
        }
      });
    });

    effect(() => {
      for (const column of this.configuredColumns() ?? []) {
        this.preloadColumnList(column);
      }
    });

    effect((onCleanup) => {
      const filter = this.searchText();
      const handle = setTimeout(() => {
        this.dataSource.filter = filter;
      }, 300);
      onCleanup(() => clearTimeout(handle));
    });

    effect((onCleanup) => {
      if (this._isServer) return;
      const root: HTMLElement | undefined = this.gridRootEl()?.nativeElement;
      const columnDefs = this.store.visibleColumns()
        .filter((column: IGridColumn) => !!column?.sticky)
        .map((column: IGridColumn) => column.columnDef);
      if (!root || !columnDefs.length) {
        untracked(() => this.renderedStickyWidths.set(new Map()));
        return;
      }

      let frame: number | null = null;
      const observer = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => update()) : null;
      const observeHeaderCells = () => {
        for (const cell of root.querySelectorAll<HTMLElement>(':scope > .ngt-header-row > [data-column-def]')) {
          observer?.observe(cell);
        }
      };
      const update = () => {
        if (frame != null) cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => {
          frame = null;
          observeHeaderCells();
          this.measureStickyColumnWidths(root, columnDefs);
        });
      };
      observer?.observe(root);
      observeHeaderCells();
      const mutationObserver = typeof MutationObserver !== 'undefined'
        ? new MutationObserver(() => update())
        : null;
      mutationObserver?.observe(root, {childList: true, subtree: true});
      window.addEventListener('resize', update);
      update();

      onCleanup(() => {
        if (frame != null) cancelAnimationFrame(frame);
        observer?.disconnect();
        mutationObserver?.disconnect();
        window.removeEventListener('resize', update);
      });
    });
  }

  ngOnInit(): void {
  }

  ngOnDestroy() {
    this.dataSource.disconnect();
    this.closeContextMenu();
  }

  closeContextMenu() {
    if (this.contextMenuOverlayRef) {
      this.contextMenuOverlayRef.dispose();
      this.contextMenuOverlayRef = null;
    }
  }

  onHostContextMenu(event: MouseEvent): void {
    // We ALWAYS prevent default first to ensure native menu is blocked
    event.preventDefault();
    event.stopPropagation();

    const row = this.resolveContextRow(event);

    if (!row) {
      return;
    }

    const items = this.contextMenu();

    if (!items || items.length === 0) {
      return;
    }

    this.onContextMenu(event, row);
  }

  onContextMenu(event: MouseEvent, row: IGridRow): void {
    const items = this.contextMenu();
    if (!items || items.length === 0) {
      return;
    }

    this.closeContextMenu();

    const positionStrategy = this.overlay
      .position()
      .flexibleConnectedTo({x: event.clientX, y: event.clientY})
      .withPush(true)
      .withPositions([
        {
          originX: 'start',
          originY: 'bottom',
          overlayX: 'start',
          overlayY: 'top',
          offsetX: 2,
          offsetY: 2
        },
        {
          originX: 'start',
          originY: 'top',
          overlayX: 'start',
          overlayY: 'bottom',
          offsetX: 2,
          offsetY: -2
        },
        {
          originX: 'end',
          originY: 'bottom',
          overlayX: 'end',
          overlayY: 'top',
          offsetX: -2,
          offsetY: 2
        },
        {
          originX: 'end',
          originY: 'top',
          overlayX: 'end',
          overlayY: 'bottom',
          offsetX: -2,
          offsetY: -2
        }
      ]);

    try {
      this.contextMenuOverlayRef = this.overlay.create({
        positionStrategy,
        scrollStrategy: this.overlay.scrollStrategies.close(),
        hasBackdrop: true,
        backdropClass: 'cdk-overlay-transparent-backdrop',
        panelClass: 'grid-context-menu-panel',
      });

      this.contextMenuOverlayRef.backdropClick().subscribe(() => {
        this.closeContextMenu();
      });

      const portal = new ComponentPortal(GridContextMenuComponent, this.viewContainerRef);
      const componentRef = this.contextMenuOverlayRef.attach(portal);

      componentRef.instance.menuItems = items;
      componentRef.instance.row = row;
      componentRef.instance.close.subscribe(() => {
        this.closeContextMenu();
      });
    } catch (err) {
      console.error('GridTableComponent: error creating or attaching context menu overlay', err);
    }
  }

  private resolveContextRow(event: MouseEvent): IGridRow | null {
    const target = event.target as HTMLElement | null;
    if (!target) {
      return null;
    }

    // Use a more generic selection to find the row
    const rowEl = target.closest<HTMLElement>('.nifty-flex-table-item.body, cdk-row, [data-row-index], [data-row-id]');
    if (!rowEl) return null;

    const rows = this.renderedRows();

    // Prioritize data-row-index as it is more reliable for rendered rows mapping
    const rowIndexAttr = rowEl.getAttribute('data-row-index');
    if (rowIndexAttr != null) {
      const rowIndex = Number(rowIndexAttr);
      if (Number.isFinite(rowIndex) && rows[rowIndex]) {
        return rows[rowIndex];
      }
    }

    const rowIdAttr = rowEl.getAttribute('data-row-id');
    if (rowIdAttr) {
      const match = rows.find((row) => `${this.getRowId(row) ?? ''}` === rowIdAttr);
      if (match) return match;
    }

    return null;
  }

  closeBulkSwitcher(): void {
    if (this.bulkSwitcherOverlayRef) {
      this.bulkSwitcherOverlayRef.dispose();
      this.bulkSwitcherOverlayRef = null;
    }
  }

  onBulkSwitcherTrigger(column: IGridColumn, anchorOrEvent: HTMLElement | MouseEvent): void {
    const anchor = anchorOrEvent instanceof HTMLElement
      ? anchorOrEvent
      : anchorOrEvent.currentTarget as HTMLElement | null;
    if (!anchor) return;
    const isAllChecked = this.allChecked(column);
    this.openBulkSwitcherPopup(column, isAllChecked, anchor);
  }

  private openBulkSwitcherPopup(column: IGridColumn, initialState: boolean, anchor: HTMLElement): void {
    this.closeBulkSwitcher();

    const positionStrategy = this.overlay
      .position()
      .flexibleConnectedTo(anchor)
      .withFlexibleDimensions(false)
      .withViewportMargin(8)
      .withPush(true)
      .withPositions([
        {
          originX: 'end',
          originY: 'bottom',
          overlayX: 'end',
          overlayY: 'top',
          offsetY: 8
        },
        {
          originX: 'end',
          originY: 'top',
          overlayX: 'end',
          overlayY: 'bottom',
          offsetY: -8
        },
        {
          originX: 'start',
          originY: 'bottom',
          overlayX: 'start',
          overlayY: 'top',
          offsetY: 8
        }
      ]);

    this.bulkSwitcherOverlayRef = this.overlay.create({
      positionStrategy,
      scrollStrategy: this.overlay.scrollStrategies.close(),
      hasBackdrop: true,
      backdropClass: 'cdk-overlay-transparent-backdrop'
    });

    this.bulkSwitcherOverlayRef.backdropClick().subscribe(() => this.closeBulkSwitcher());
    this.bulkSwitcherOverlayRef.keydownEvents().pipe(
      filter(event => event.key === 'Escape'),
      take(1),
    ).subscribe(() => this.closeBulkSwitcher());

    const portal = new ComponentPortal(GridBulkSwitcherOptionsComponent, this.viewContainerRef);
    const componentRef = this.bulkSwitcherOverlayRef.attach(portal);

    componentRef.instance.checkedValue.set(initialState);
    queueMicrotask(() => componentRef.location.nativeElement.querySelector('select')?.focus({preventScroll: true}));

    componentRef.instance.scopeSelected.subscribe((result: { scope: 'screen' | 'server', value: boolean }) => {
      if (result.scope === 'screen') {
        this.applyValueToAll(column, result.value);
      } else {
        this.applyValueToAllServer(column, result.value);
      }
    });

    componentRef.instance.close.subscribe(() => this.closeBulkSwitcher());
  }

  applyValueToAllServer(column: IGridColumn, value: boolean): void {
    const field = column.field;
    if (!field) return;

    // We emit the statusChanged event with scope 'server' and no specific element
    // This allows the parent to handle the global update
    const payload: IGridStatusChangePayload = {
      element: {}, // Empty element for server scope
      newStatus: value,
      column: column,
      scope: 'server'
    };
    this.statusChanged.emit(payload);
  }

  allChecked(column: IGridColumn): boolean {
    const rows = this.renderedRows();
    if (rows.length === 0) return false;
    return rows.every(row => !!row[column.field]);
  }

  applyFilter(event: Event): void {
    this.searchText.set((event.target as HTMLInputElement).value ?? '');
  }

  reload() {
    this.dataSource?.reload();
  }

  createRemoteRow(row: Partial<IGridRow>): Observable<IGridRow> {
    const adapter = this.activeRemoteAdapter();
    if (!adapter?.create) return throwError(() => new Error('Remote data source does not support create.'));
    return adapter.create(row).pipe(tap(() => this.dataSource.reload()));
  }

  deleteRemoteRow(rowOrId: IGridRow | string | number): Observable<void> {
    const adapter = this.activeRemoteAdapter();
    if (!adapter?.delete) return throwError(() => new Error('Remote data source does not support delete.'));
    const row = typeof rowOrId === 'object' ? rowOrId : this.dataSource.data.find(item => String(item?.[this.primaryKey()]) === String(rowOrId));
    const id = typeof rowOrId === 'object' ? rowOrId?.[this.primaryKey()] ?? rowOrId?.id ?? rowOrId?.guid : rowOrId;
    if (id == null) return throwError(() => new Error('Remote row id is required.'));
    return adapter.delete(id, row).pipe(tap(() => this.dataSource.reload()));
  }

  reloadSubGridBy<T extends Record<string, any>, K extends keyof T>(
    field: K,
    value: T[K]
  ) {
    const subGrid = this.subGrids().find(sg => {
      const el = sg.element() as T | undefined;
      return el?.[field] === value;
    });

    if (subGrid) {
      this.ngZone.run(() => subGrid.reload());
    }
  }
  reloadSubGrid(element: any) {
    const subGrid = this.subGrids().find(sg => sg.element() === element);
    if (subGrid) {
      this.ngZone.run(() => subGrid.reload());
    }
  }

  patchSubGridRowBy<T extends Record<string, any>, K extends keyof T>(
    field: K,
    value: T[K],
    rowId: string | number,
    patch: Partial<IGridRow>,
  ): boolean {
    const subGrid = this.subGrids().find(sg => {
      const el = sg.element() as T | undefined;
      return el?.[field] === value;
    });
    if (!subGrid || typeof (subGrid as any).patchRow !== 'function') return false;
    return this.ngZone.run(() => (subGrid as any).patchRow(rowId, patch));
  }

  // IMPORTANT: when `multiTemplateDataRows` is enabled (sub-items), CDK renders multiple rows per data item.
  // A trackBy based only on row id will produce duplicate keys and can cause extreme DOM churn/freezes.
  trackByRow = (index: number, row: IGridRow) => {
    const baseId = row?.guid ?? row?.[this.primaryKey()] ?? index;
    if (!this.effectiveHasSubItems()) return baseId;
    const rowSlot = (index % 2) === 0 ? 'main' : 'detail';
    return `${baseId}::${rowSlot}`;
  };

  onGridKeydown(event: KeyboardEvent): void {
    if (!this.shouldHandleGridKeydown(event)) return;

    const rows = this.renderedRows();
    const cols = this.viewColumns();
    if (!rows.length || !cols.length) return;

    const current = this.activeCell() ?? {rowIndex: 0, colIndex: 0};
    const key = event.key;

    const move = (next: { rowIndex: number; colIndex: number }) => {
      const clamped = this.clampCell(next, rows.length, cols.length);
      this.setActiveCell(clamped, {extendSelection: event.shiftKey, source: 'keyboard'});
    };

    if (key === 'Escape') {
      event.preventDefault();
      this.selectedRange.set(null);
      this.selectedCells.set(new Set());
      return;
    }

    if (key === 'ArrowRight') {
      event.preventDefault();
      move({rowIndex: current.rowIndex, colIndex: current.colIndex + 1});
      return;
    }
    if (key === 'ArrowLeft') {
      event.preventDefault();
      move({rowIndex: current.rowIndex, colIndex: current.colIndex - 1});
      return;
    }
    if (key === 'ArrowDown') {
      event.preventDefault();
      move({rowIndex: current.rowIndex + 1, colIndex: current.colIndex});
      return;
    }
    if (key === 'ArrowUp') {
      event.preventDefault();
      move({rowIndex: current.rowIndex - 1, colIndex: current.colIndex});
      return;
    }

    // Tab follows the native focus order; arrow keys navigate grid cells.
    if (key === 'Tab') return;

    if (key === 'Home') {
      event.preventDefault();
      move({rowIndex: current.rowIndex, colIndex: 0});
      return;
    }
    if (key === 'End') {
      event.preventDefault();
      move({rowIndex: current.rowIndex, colIndex: cols.length - 1});
      return;
    }

    if (key === 'Enter' || key === 'F2') {
      event.preventDefault();
      this.openEditorForActiveCell();
      return;
    }

    if (key === ' ' || key === 'Spacebar') {
      const column = cols[current.colIndex];
      const row = rows[current.rowIndex];
      if (column?.type === 'switcher' && isGridColumnEditable(column) && column.field) {
        event.preventDefault();
        this.handleStatusChange(!row?.[column.field], row, column);
      }
    }
  }

  onCellMouseDown(event: MouseEvent, row: IGridRow, rowIndex: number, colIndex: number): void {
    if (event.button !== 0) return;
    const target = event.target as HTMLElement | null;
    const interactive = !!target?.closest(
      'input,textarea,select,button,a,[role=\"button\"],[role=\"checkbox\"],[role=\"combobox\"],[role=\"listbox\"],[contenteditable=\"true\"]',
    );
    if (!interactive) {
      event.preventDefault();
      this.focusGrid();
    }
    const rows = this.renderedRows();
    const cols = this.viewColumns();
    if (!rows.length || !cols.length) return;

    const next = this.clampCell({rowIndex, colIndex}, rows.length, cols.length);

    // Ctrl/Cmd toggles single-cell selection (non-contiguous).
    if (event.ctrlKey || event.metaKey) {
      this.activeCell.set(next);
      if (!this.cellAnchor()) this.cellAnchor.set(next);
      this.selectedRange.set(null);

      const key = this.cellKey(next);
      const nextSet = new Set(this.selectedCells());
      if (nextSet.has(key)) nextSet.delete(key); else nextSet.add(key);
      this.selectedCells.set(nextSet);
      return;
    }

    // Shift selects a rectangular range from the anchor.
    const extend = event.shiftKey && !!this.cellAnchor();
    if (!extend) {
      this.selectedCells.set(new Set());
    }
    this.setActiveCell(next, {extendSelection: extend, source: 'pointer'});
  }

  onCellDblClick(event: MouseEvent, row: IGridRow, column: IGridColumn, rowIndex: number, colIndex: number): void {
    if (this._isServer) return;
    if (event.button !== 0) return;
    event.preventDefault();

    const cols = this.viewColumns();
    const rows = this.renderedRows();
    if (!cols.length || !rows.length) return;

    if (!this.canEditColumn(column)) return;
    if (this.isInlineSelectEditor(column)) return;

    if (this.enableCellNavigation()) {
      const next = this.clampCell({rowIndex, colIndex}, rows.length, cols.length);
      this.setActiveCell(next, {extendSelection: false, source: 'pointer'});
    }

    const anchor = event.currentTarget as HTMLElement | null;
    if (!anchor) return;
    this.openEditor(anchor, row, column);
  }

  isActiveCell(rowIndex: number, colIndex: number): boolean {
    const active = this.activeCell();
    return !!active && active.rowIndex === rowIndex && active.colIndex === colIndex;
  }

  isCellInRange(rowIndex: number, colIndex: number): boolean {
    const range = this.selectedRange();
    if (!range) return false;
    const rMin = Math.min(range.r1, range.r2);
    const rMax = Math.max(range.r1, range.r2);
    const cMin = Math.min(range.c1, range.c2);
    const cMax = Math.max(range.c1, range.c2);
    return rowIndex >= rMin && rowIndex <= rMax && colIndex >= cMin && colIndex <= cMax;
  }

  isCellSelected(rowIndex: number, colIndex: number): boolean {
    if (this.isCellInRange(rowIndex, colIndex)) return true;
    const active = this.activeCell();
    if (active && active.rowIndex === rowIndex && active.colIndex === colIndex) return true;
    return this.selectedCells().has(this.cellKey({rowIndex, colIndex}));
  }

  isRowSelected(row: IGridRow): boolean {
    const rowId = this.getRowId(row);
    if (rowId == null) return false;
    return this.selectedRowIds().has(rowId);
  }

  resolveSubItemEndpoint(element: IGridRow): string {
    const endpointConfig = this.endpointSubItem();
    if (typeof endpointConfig === 'function') {
      return endpointConfig(element);
    }
    return endpointConfig || ''; // Return string endpoint or empty string
  }

  private readonly subRemoteResolver = computed(() => {
    const config = this.subRemote();
    const cache = new WeakMap<IGridRow, GridRemoteConfig<IGridRow> | null>();
    return (element: IGridRow): GridRemoteConfig<IGridRow> | null => {
      if (typeof config !== 'function') return config;
      if (!cache.has(element)) cache.set(element, config(element));
      return cache.get(element) ?? null;
    };
  });

  resolveSubRemote(element: IGridRow): GridRemoteConfig<IGridRow> | null {
    return this.subRemoteResolver()(element);
  }

  shouldShowExpandCollapse(element: IGridRow, column: IGridColumn, colIndex: number, columns: IGridColumn[]): boolean {
    return this.effectiveHasSubItems() && this.hasSubTable(element) && (columns.some(c => ['comment', 'activity', 'activities', 'details'].includes(c.type)) ? (colIndex == 1) : (colIndex == 0));
  }

  // Renamed for clarity, emits event
  handleRendererChange(change: any, element: IGridRow, column: IGridColumn): void {
    if (column?.type === 'switcher') {
      this.handleStatusChange(!!change, element, column);
      this.focusGrid();
      return;
    }

    if (change && typeof change === 'object' && 'value' in change) {
      this.handleItemChange({
        value: (change as any).value,
        field: (change as any).field ?? column?.field
      }, element, column);
      if (!isInlineEditor(column, ['text'])) this.focusGrid();
      return;
    }

    // Fallback: treat as raw value for the column field.
    if (column?.field) {
      this.handleItemChange({value: change, field: column.field}, element, column);
      if (!isInlineEditor(column, ['text'])) this.focusGrid();
    }
  }

  onSubItemChanged(change: IGridItemChangePayload, parent: IGridRow): void {
    this.syncLocalSubRows(parent);
    this.itemChanged.emit(change);
  }

  onSubStatusChanged(change: IGridStatusChangePayload, parent: IGridRow): void {
    this.syncLocalSubRows(parent);
    this.statusChanged.emit(change);
  }

  private syncLocalSubRows(parent: IGridRow): void {
    if (this.resolveSubItemEndpoint(parent) || this.resolveSubRemote(parent)?.endpoint) return;
    const subGrid = this.subGrids().find(grid => grid.element() === parent);
    if (!subGrid) return;
    this.dataSource.updateCell(parent, this.effectiveSubItemField(), subGrid.dataSource.data);
  }

  // Renamed for clarity, emits event
  handleItemChange(change: { value: any, field: string }, element: IGridRow, column: IGridColumn): void {
    const field = change?.field || column?.field;
    if (!field) return;
    element = this.dataSource.resolveRow(element);
    change = {...change, value: normalizeGridCellValue(change.value, column)};
    if (column.type === 'currency' && typeof change.value === 'number' && !Number.isFinite(change.value)) return;
    const previousValue = element?.[field];
    if (gridCellValuesEqual(previousValue, change.value)) return;
    const rowSnapshot = {
      ...element,
      [field]: change.value,
    };
    const rowId = this.getRowId(element);
    const rowIdentity = this.resolveRowIdentity(element);
    this.dataSource.updateCell(element, field, change.value, rowId ?? rowIdentity);
    if (rowId == null) this.rowIdentityMap.set(this.dataSource.resolveRow(element), String(rowIdentity));
    this.details.record(element, column, previousValue, change.value);
    if (!['comment', 'details'].includes(column.type) || !this.details.ownsComments(element)) this.queuePersistChange({
      rowId,
      rowIdentity,
      field,
      value: change.value,
      column,
      rowSnapshot,
      rowRef: element,
      parentRow: null,
      previousValue
    });
    const payload: IGridItemChangePayload = {
      element: {
        ...element,
        [field]: change.value,
      },
      newValue: change.value,
      column: column
    };
    this.itemChanged.emit(payload);
  }

  // Renamed for clarity, emits event
  handleStatusChange(newStatus: boolean, element: IGridRow, column: IGridColumn): void {
    element = this.dataSource.resolveRow(element);
    newStatus = normalizeGridCellValue(newStatus, column);
    if (gridCellValuesEqual(element?.[column.field], newStatus)) return;
    if (column?.field) {
      const previousValue = element?.[column.field];
      const rowSnapshot = {
        ...element,
        [column.field]: newStatus,
      };

      const rowId = this.getRowId(element);
      const rowIdentity = this.resolveRowIdentity(element);
      this.dataSource.updateCell(element, column.field, newStatus, rowId ?? rowIdentity);
      if (rowId == null) this.rowIdentityMap.set(this.dataSource.resolveRow(element), String(rowIdentity));
      this.details.record(element, column, previousValue, newStatus);
      this.queuePersistChange({
        rowId,
        rowIdentity,
        field: column.field,
        value: newStatus,
        column,
        rowSnapshot,
        rowRef: element,
        parentRow: null,
        previousValue,
      });
    }
    const payload: IGridStatusChangePayload = {
      element: this.dataSource.resolveRow(element),
      newStatus: newStatus,
      column: column
    };
    this.statusChanged.emit(payload);
  }

  handleRowClick(event: MouseEvent, row: IGridRow, rowIndex: number): void {
    const rowId = this.getRowId(row);
    if (rowId != null) {
      this.applyRowSelectionFromPointer(event, rowId, rowIndex);
    }
    if (this.emitRowClicked()) {
      this.rowClicked.emit(row);
    }
  }

  /* hasSubTable(element: IGridRow) {
      if (element.hasOwnProperty(this.effectiveSubItemField())) {
        return Array.isArray(element[this.effectiveSubItemField()]) && element[this.effectiveSubItemField()].length > 0;
     }
     return false;
   }*/

// Checks if a sub-table should be rendered for the element
  hasSubTable(element: IGridRow): boolean {
    const hasLocalSubData = Array.isArray(element[this.effectiveSubItemField()]) && element[this.effectiveSubItemField()].length > 0;
    const endpoint = this.resolveSubItemEndpoint(element);
    const hasEndpoint = typeof endpoint === 'string' && endpoint.trim().length > 0;
    const hasRemote = !!this.resolveSubRemote(element)?.endpoint?.trim();
    return hasEndpoint || hasRemote || hasLocalSubData;
  }

  // Used by `cdkRowDef` (detail row) to avoid rendering sub-rows when collapsed.
  isExpandedDetailRow = (_index: number, row: IGridRow): boolean => {
    return !!(row as any)?.open && this.hasSubTable(row);
  };

  private _resolveUrl(column: any): string {
    const apiBase = environment.api;
    const endpoint = column?.options?.endpoint;
    const guid = column?.options?.guid;
    const type = column?.type;
    const replaceGuid = (url: string) => url.replace(':guid', guid ?? '');
    if (endpoint) {
      if (endpoint.includes('http')) {
        return endpoint.includes(':guid') ? replaceGuid(endpoint) : endpoint;
      }
      if (endpoint.includes(':guid')) {
        const endpointWithGuid = replaceGuid(endpoint);
        return `${apiBase}/${endpointWithGuid}`;
      }
      const normalized = endpoint.startsWith('/') ? endpoint.slice(1) : endpoint;
      return `${apiBase}/${normalized}`;
    }
    return type === 'status'
      ? `${apiBase}/status/${guid}`
      : `${apiBase}/owners/${guid}`;
  }

  // --- Template Helpers ---
  protected readonly getFormattedAmount = getCurrencyFormatted;
  protected readonly parseNumeric = parseNumeric;

  private shouldHandleGridKeydown(event: KeyboardEvent): boolean {
    if (event.defaultPrevented) return false;
    const target = event.target as HTMLElement | null;
    if (!target) return true;

    if (target.closest('input,textarea,select,button,a,[role="button"],[role="checkbox"],[role="combobox"],[contenteditable="true"]')) return false;
    const owner = target.closest('[role="grid"]');
    if (owner && owner !== this.gridRootEl()?.nativeElement) return false;
    return true;
  }

  private clampCell(cell: { rowIndex: number; colIndex: number }, rowCount: number, colCount: number): {
    rowIndex: number;
    colIndex: number
  } {
    const safeRowIndex = Number.isFinite(cell.rowIndex) ? cell.rowIndex : 0;
    const safeColIndex = Number.isFinite(cell.colIndex) ? cell.colIndex : 0;
    return {
      rowIndex: Math.min(Math.max(0, safeRowIndex), Math.max(0, rowCount - 1)),
      colIndex: Math.min(Math.max(0, safeColIndex), Math.max(0, colCount - 1)),
    };
  }

  private setActiveCell(
    cell: { rowIndex: number; colIndex: number },
    opts: { extendSelection: boolean; source: 'keyboard' | 'pointer' },
  ): void {
    this.activeCell.set(cell);

    if (opts.extendSelection && this.cellAnchor()) {
      const anchor = this.cellAnchor()!;
      this.selectedCells.set(new Set());
      this.selectedRange.set({r1: anchor.rowIndex, c1: anchor.colIndex, r2: cell.rowIndex, c2: cell.colIndex});
    } else {
      this.cellAnchor.set(cell);
      this.selectedRange.set(null);
    }

    if (opts.source === 'keyboard') {
      this.scrollCellIntoView(cell);
    }
  }

  private cellKey(cell: { rowIndex: number; colIndex: number }): string {
    return `${cell.rowIndex}:${cell.colIndex}`;
  }

  private focusGrid(): void {
    if (this._isServer) return;
    queueMicrotask(() => this.gridRootEl()?.nativeElement?.focus({preventScroll: true}));
  }

  private scrollCellIntoView(cell: { rowIndex: number; colIndex: number }): void {
    if (this._isServer) return;
    this.ngZone.runOutsideAngular(() => {
      requestAnimationFrame(() => {
        const root = this.gridTableEl()?.nativeElement;
        if (!root) return;
        const el = root.querySelector<HTMLElement>(`#${this.cellDomId(cell.rowIndex, cell.colIndex)}`);
        if (!el) return;
        el.scrollIntoView({block: 'nearest', inline: 'nearest'});
      });
    });
  }

  cellDomId(rowIndex: number, colIndex: number): string {
    return `${this.gridId}-r${rowIndex}-c${colIndex}`;
  }

  getRowId(row: IGridRow): string | number | null {
    if (!row) return null;
    const primaryKey = this.primaryKey();
    if (primaryKey) {
      if (Object.prototype.hasOwnProperty.call(row, primaryKey)) {
        const direct = (row as any)?.[primaryKey];
        if (direct != null) return direct;
      }
      if (primaryKey.includes('.')) {
        const nested = this.resolveValueByPath(row, primaryKey);
        if (nested != null) return nested;
      }
    }
    return row?.guid ?? row?.id ?? null;
  }

  isRowEdited(row: IGridRow): boolean {
    const rowId = this.getRowId(row);
    return rowId != null && this.store.isRowEdited(rowId);
  }

  private getRowIdentity(row: IGridRow): string | number {
    const existing = this.rowIdentityMap.get(row);
    if (existing) return existing;
    const next = `row-${++this.rowIdentitySeq}`;
    this.rowIdentityMap.set(row, next);
    return next;
  }

  private resolveRowIdentity(row: IGridRow): string | number {
    return this.getRowId(row) ?? this.getRowIdentity(row);
  }

  cellPersistKey(rowId: string | number, field: string): GridCellPersistKey {
    return `${rowId}::${field}`;
  }

  isCellSaving(row: IGridRow, column: IGridColumn): boolean {
    if (!column?.editable) return false;
    const field = column?.field;
    if (!field) return false;
    const rowIdentity = this.resolveRowIdentity(row);
    const state = this.cellSaveStates().get(this.cellPersistKey(rowIdentity, field));
    if (state?.status !== 'saving') return false;
    const columnKey = this.getColumnKey(column);
    return !state.columnKey || state.columnKey === columnKey;
  }

  isCellError(row: IGridRow, column: IGridColumn): boolean {
    if (!column?.editable) return false;
    const field = column?.field;
    if (!field) return false;
    const rowIdentity = this.resolveRowIdentity(row);
    const state = this.cellSaveStates().get(this.cellPersistKey(rowIdentity, field));
    if (state?.status !== 'error') return false;
    const columnKey = this.getColumnKey(column);
    return !state.columnKey || state.columnKey === columnKey;
  }

  getCellError(row: IGridRow, column: IGridColumn): string {
    if (!column?.editable) return "";
    const field = column?.field;
    if (!field) return "";
    const rowIdentity = this.resolveRowIdentity(row);
    const state = this.cellSaveStates().get(this.cellPersistKey(rowIdentity, field));
    if (state?.status !== 'error') return "";

    const error = state.error;
    if (!error) return "Erro ao salvar";
    return errorToText(normalizeApiError(error, 'Erro ao salvar'));
  }

  private queuePersistChange(args: {
    rowId: string | number | null;
    rowIdentity: string | number;
    field: string;
    value: any;
    column: IGridColumn;
    rowSnapshot: IGridRow;
    rowRef: IGridRow;
    parentRow?: IGridRow | null;
    previousValue: any;
  }): void {
    const persist = this.persistCell();
    const config = this.resolvePersistConfig(args.column);
    const adapter = this.activeRemoteAdapter();
    if (!persist && !config && !adapter?.update) return;

    const key = this.cellPersistKey(args.rowIdentity, args.field);
    const current = this.cellSaveStates().get(key);
    const baseValue = current ? current.baseValue : args.previousValue;
    const rev = (current?.rev ?? 0) + 1;

    const next = new Map(this.cellSaveStates());
    next.set(key, {
      status: 'saving',
      baseValue,
      lastValue: args.value,
      rev,
      columnKey: this.getColumnKey(args.column),
    });
    this.cellSaveStates.set(next);

    this.persistChanges$.next({
      key,
      rowId: args.rowId,
      rowIdentity: args.rowIdentity,
      field: args.field,
      value: args.value,
      column: args.column,
      rowSnapshot: args.rowSnapshot,
      rowRef: args.rowRef,
      parentRow: args.parentRow ?? null,
      previousValue: args.previousValue,
      rev,
    });
  }

  private setupPersistPipeline(): void {
    this.persistChanges$
      .pipe(
        map((change) => this.attachPersistMeta(change)),
        groupBy((change) => change.meta.groupKey),
        mergeMap((group$) =>
          group$.pipe(
            buffer(group$.pipe(debounce(() => timer(Math.max(0, this.persistDebounceMs()))))),
            filter((batch) => batch.length > 0),
            concatMap((batch) => this.persistBatch(batch)),
          ),
        ),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((result) => {
        if (result.type === 'noop') return;

        const changes = this.collapseChanges(result.changes);
        if (!changes.length) return;

        const next = new Map(this.cellSaveStates());
        let touched = false;

        for (const change of changes) {
          const current = next.get(change.key);
          if (!current) continue;
          if (current.rev !== change.rev) continue;

          if (result.type === 'success') {
            next.delete(change.key);
            touched = true;
            continue;
          }

          next.set(change.key, {
            status: 'error',
            baseValue: current.baseValue,
            lastValue: current.lastValue,
            error: result.error,
            rev: current.rev,
            columnKey: current.columnKey,
          });
          touched = true;
        }

        if (touched) {
          this.cellSaveStates.set(next);
        }
      });
  }

  private attachPersistMeta(change: GridCellPersistChange): GridPersistChangeWithMeta {
    const persist = this.persistCell();
    const useCustom = !!persist;
    const config = useCustom ? null : this.resolvePersistConfig(change.column);
    const useAdapter = !useCustom && !config && !!this.activeRemoteAdapter()?.update;
    const args = this.buildPersistArgs(change);
    const method = config ? this.resolvePersistMethod(config) : 'patch';
    const mode = config ? this.resolveBatchMode(config) : 'cell';
    const endpoint = config ? this.resolvePersistEndpoint(args, config) : null;
    const groupKey = this.buildPersistGroupKey(change, mode, method, endpoint, useCustom, useAdapter);

    return {
      ...change,
      meta: {
        mode,
        method,
        endpoint,
        config,
        useCustom,
        useAdapter,
        groupKey,
      },
    };
  }

  private persistBatch(changes: GridPersistChangeWithMeta[]): Observable<GridPersistResult> {
    const collapsed = this.collapseChanges(changes);
    if (!collapsed.length) return of({type: 'noop', changes: []} as const);

    const meta = collapsed[collapsed.length - 1].meta;
    const persist = this.persistCell();

    if (meta.useCustom) {
      if (!persist) return of({type: 'noop', changes: collapsed} as const);
      const last = collapsed[collapsed.length - 1];
      let obs: Observable<unknown>;
      try {
        obs = persist({
          rowId: last.rowId,
          field: last.field,
          value: last.value,
          column: last.column,
          row: last.rowSnapshot,
          parentRow: last.parentRow ?? null,
          previousValue: last.previousValue,
        });
      } catch (error) {
        return of({type: 'error', changes: collapsed, error} as const);
      }

      return obs.pipe(
        switchMap(() => of({type: 'success', changes: collapsed} as const)),
        catchError((error) => of({type: 'error', changes: collapsed, error} as const)),
      );
    }

    if (meta.useAdapter) {
      const adapter = this.activeRemoteAdapter();
      const last = collapsed[collapsed.length - 1];
      if (!adapter?.update || last.rowId == null) return of({type: 'noop', changes: collapsed} as const);
      const changesPayload = Object.fromEntries(collapsed.map(change => [change.field, change.value]));
      return adapter.update(last.rowId, changesPayload, this.resolveLatestRowSnapshot(last)).pipe(
        map(() => ({type: 'success', changes: collapsed} as const)),
        catchError((error) => of({type: 'error', changes: collapsed, error} as const)),
      );
    }

    const config = meta.config;
    if (!config) return of({type: 'noop', changes: collapsed} as const);

    const obs =
      meta.mode === 'row'
        ? this.persistRowBatch(collapsed, config)
        : this.persistViaConfig(collapsed[collapsed.length - 1], config);

    return obs.pipe(
      switchMap(() => of({type: 'success', changes: collapsed} as const)),
      catchError((error) => of({type: 'error', changes: collapsed, error} as const)),
    );
  }

  private collapseChanges(changes: GridPersistChangeWithMeta[]): GridPersistChangeWithMeta[] {
    const byKey = new Map<string, GridPersistChangeWithMeta>();
    for (const change of changes) {
      byKey.set(change.key, change);
    }
    return Array.from(byKey.values());
  }

  private getColumnKey(column: IGridColumn | null | undefined): string {
    return (column?.columnDef ?? column?.field ?? '').toString();
  }

  private resolveBatchMode(config: GridPersistConfig): GridPersistBatchMode {
    const raw = (config?.batchMode ?? 'cell').toString().trim().toLowerCase();
    return raw === 'row' ? 'row' : 'cell';
  }

  private buildPersistGroupKey(
    change: GridCellPersistChange,
    mode: GridPersistBatchMode,
    method: GridPersistMethod,
    endpoint: string | null,
    useCustom: boolean,
    useAdapter: boolean,
  ): string {
    if (useCustom) return `${change.key}::custom`;
    if (useAdapter) return `${change.rowId ?? change.rowIdentity}::adapter`;
    if (!endpoint) return change.key;
    if (mode === 'row') {
      const rowKey = change.rowId ?? change.rowIdentity;
      return `${rowKey}::${method}::${endpoint}`;
    }
    return change.key;
  }

  private buildPersistArgs(change: GridCellPersistChange, rowSnapshot?: IGridRow): GridPersistArgs {
    const baseSnapshot = rowSnapshot ?? this.resolveLatestRowSnapshot(change);
    const mergedSnapshot = this.applyFieldValue(baseSnapshot, change.field, change.value);
    return {
      rowId: change.rowId,
      field: change.field,
      value: change.value,
      column: change.column,
      rowSnapshot: mergedSnapshot,
      parentRow: change.parentRow ?? null,
      previousValue: change.previousValue,
    };
  }

  private persistRowBatch(changes: GridPersistChangeWithMeta[], config: GridPersistConfig): Observable<unknown> {
    const latest = this.resolveLatestRowSnapshot(changes[changes.length - 1]);
    const mergedRow = this.mergeRowSnapshot(changes, latest);
    const last = changes[changes.length - 1];
    const args = this.buildPersistArgs(last, mergedRow);

    const method = this.resolvePersistMethod(config);
    const url = this.resolvePersistEndpoint(args, config);
    if (!url) {
      console.warn('[GridTable] Persist endpoint missing for batch', {rowId: args.rowId});
      return of(null);
    }

    let body: any;
    if (typeof config.body === 'function') {
      body = config.body(args);
    } else if (config.body !== undefined) {
      body = config.body;
    } else {
      const bodyMode = this.resolvePersistBodyMode(config, method);
      if (method === 'patch' && bodyMode === 'patch') {
        body = this.buildBatchPatchOps(changes, config, mergedRow);
      } else {
        body = this.buildRowPayload(mergedRow, bodyMode);
      }
    }

    const headers = this.buildPersistHeaders(config, method, body);
    const options = headers ? {headers} : {};

    if (method === 'put') return this.http.put(url, body, options);
    if (method === 'post') return this.http.post(url, body, options);
    return this.http.patch(url, body, options);
  }

  private mergeRowSnapshot(changes: GridPersistChangeWithMeta[], baseRow?: IGridRow): IGridRow {
    let base = {...(baseRow ?? changes[changes.length - 1]?.rowSnapshot ?? {})};
    for (const change of changes) {
      base = this.applyFieldValue(base, change.field, change.value);
    }
    return base;
  }

  private buildBatchPatchOps(
    changes: GridPersistChangeWithMeta[],
    config: GridPersistConfig,
    mergedRow: IGridRow,
  ): GridPersistPatchOp[] {
    const tests: GridPersistPatchOp[] = [];
    const extraOps: GridPersistPatchOp[] = [];
    const replaceByPath = new Map<string, GridPersistPatchOp>();

    for (const change of changes) {
      const args = this.buildPersistArgs(change, mergedRow);
      const path = this.resolvePatchPath(args, config);
      replaceByPath.set(path, {op: 'replace', path, value: change.value});

      if (config.patchTests === true) {
        if (change.previousValue !== undefined) {
          tests.push({op: 'test', path, value: change.previousValue});
        }
      } else if (config.patchTests) {
        tests.push(...this.normalizePatchOps(this.resolveOpsInput(config.patchTests, args), path));
      }

      if (config.patchOps) {
        extraOps.push(...this.normalizePatchOps(this.resolveOpsInput(config.patchOps, args), path));
      }
    }

    const dedupedTests = this.dedupePatchOps(tests, true);
    const extraByKey = new Map<string, GridPersistPatchOp>();
    for (const op of extraOps) {
      extraByKey.set(`${op.op}|${op.path}`, op);
    }

    const autoReplace: GridPersistPatchOp[] = [];
    for (const [path, op] of replaceByPath) {
      if (!extraByKey.has(`replace|${path}`)) {
        autoReplace.push(op);
      }
    }

    return [...dedupedTests, ...extraByKey.values(), ...autoReplace];
  }

  private dedupePatchOps(ops: GridPersistPatchOp[], includeValue: boolean): GridPersistPatchOp[] {
    const map = new Map<string, GridPersistPatchOp>();
    for (const op of ops) {
      const key = includeValue ? this.buildOpKeyWithValue(op) : `${op.op}|${op.path}`;
      map.set(key, op);
    }
    return Array.from(map.values());
  }

  private buildOpKeyWithValue(op: GridPersistPatchOp): string {
    return `${op.op}|${op.path}|${this.serializeOpValue(op.value)}`;
  }

  private serializeOpValue(value: any): string {
    if (value == null) return '';
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
      return String(value);
    }
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }

  private resolvePersistConfig(column: IGridColumn | null | undefined): GridPersistConfig | null {
    const base = this.persistConfig();
    const opts: any = column?.options ?? {};
    const columnPersist: GridPersistConfig | null = (opts.persist ?? null) as GridPersistConfig | null;

    const hasExplicitConfig =
      base !== null ||
      columnPersist != null ||
      opts.persistMethod != null ||
      opts.updateMethod != null ||
      opts.persistEndpoint != null ||
      opts.updateEndpoint != null ||
      opts.persistPath != null ||
      opts.patchPath != null ||
      opts.patchTests != null ||
      opts.persistTests != null ||
      opts.patchOps != null ||
      opts.persistOps != null ||
      opts.persistBody != null ||
      opts.persistHeaders != null ||
      opts.appendId != null ||
      opts.batchMode != null ||
      opts.persistBatchMode != null ||
      opts.bodyMode != null ||
      opts.persistBodyMode != null;

    // Se não há configuração explícita, mas a coluna é editável, usamos defaults
    if (!hasExplicitConfig) {
      if (this.activeRemoteAdapter()?.update) return null;
      if (column?.editable && this.endpoint()?.trim()) {
        return {
          method: 'put',
          bodyMode: 'columns'
        };
      }
      return null;
    }

    const merged: GridPersistConfig = {
      ...(base ?? {}),
      ...(columnPersist ?? {}),
    };

    const method = (columnPersist as any)?.method ?? opts.persistMethod ?? opts.updateMethod ?? base?.method;
    if (method) merged.method = method as GridPersistMethod;

    const batchMode = (columnPersist as any)?.batchMode ?? opts.batchMode ?? opts.persistBatchMode ?? base?.batchMode;
    if (batchMode) merged.batchMode = batchMode as GridPersistBatchMode;

    const endpoint = (columnPersist as any)?.endpoint ?? opts.persistEndpoint ?? opts.updateEndpoint ?? base?.endpoint;
    if (endpoint) merged.endpoint = endpoint;

    const appendId = (columnPersist as any)?.appendId ?? opts.appendId ?? base?.appendId;
    if (appendId != null) merged.appendId = !!appendId;

    const patchPath = (columnPersist as any)?.patchPath ?? opts.persistPath ?? opts.patchPath ?? base?.patchPath;
    if (patchPath) merged.patchPath = patchPath;

    const patchTests = (columnPersist as any)?.patchTests ?? opts.patchTests ?? opts.persistTests ?? base?.patchTests;
    if (patchTests != null) merged.patchTests = patchTests;

    const patchOps = (columnPersist as any)?.patchOps ?? opts.patchOps ?? opts.persistOps ?? base?.patchOps;
    if (patchOps != null) merged.patchOps = patchOps;

    const bodyMode = (columnPersist as any)?.bodyMode ?? opts.persistBodyMode ?? opts.bodyMode ?? base?.bodyMode;
    if (bodyMode != null) merged.bodyMode = bodyMode as GridPersistBodyMode;

    const body = (columnPersist as any)?.body ?? opts.persistBody ?? base?.body;
    if (body != null) merged.body = body;

    const headers = {
      ...(base?.headers ?? {}),
      ...(columnPersist?.headers ?? {}),
      ...(opts.persistHeaders ?? {}),
    };
    if (Object.keys(headers).length) merged.headers = headers;

    return merged;
  }

  private persistViaConfig(change: GridCellPersistChange, config: GridPersistConfig): Observable<unknown> {
    const args = this.buildPersistArgs(change);

    const method = this.resolvePersistMethod(config);
    const url = this.resolvePersistEndpoint(args, config);
    if (!url) {
      console.warn('[GridTable] Persist endpoint missing for change', {field: change.field, column: change.column});
      return of(null);
    }

    const body = this.buildPersistBody(args, config, method);
    const headers = this.buildPersistHeaders(config, method, body);
    const options = headers ? {headers} : {};

    if (method === 'put') return this.http.put(url, body, options);
    if (method === 'post') return this.http.post(url, body, options);
    return this.http.patch(url, body, options);
  }

  private resolvePersistMethod(config: GridPersistConfig): GridPersistMethod {
    const bodyMode = (config.bodyMode ?? '').toString().trim().toLowerCase();
    if (bodyMode === 'patch' || bodyMode === 'ops' || bodyMode === 'json-patch') return 'patch';
    const raw = (config?.method ?? 'patch').toString().trim().toLowerCase();
    if (raw === 'put' || raw === 'post' || raw === 'patch') return raw as GridPersistMethod;
    return 'patch';
  }

  private resolvePersistEndpoint(args: GridPersistArgs, config: GridPersistConfig): string | null {
    const endpointInput = config.endpoint ?? this.endpoint();
    const rawEndpoint =
      typeof endpointInput === 'function' ? endpointInput(args) : endpointInput;
    const endpoint = (rawEndpoint ?? '').toString().trim();
    if (!endpoint) return null;

    const parts = endpoint.split('?');
    const base = parts[0];
    const query = parts.length > 1 ? parts.slice(1).join('?') : '';
    const method = this.resolvePersistMethod(config);
    const tokens = this.replaceEndpointTokens(base, args);
    if (tokens.missing) return null;

    const bodyMode = this.resolvePersistBodyMode(config, method);
    const appendIdDefault = !tokens.hasTokens &&
                           method !== 'post' &&
                           !config.endpoint;

    const appendId = config.appendId ?? appendIdDefault;
    const shouldAppendId = appendId && !tokens.hasIdToken;

    let resolved = tokens.resolved;
    if (shouldAppendId) {
      const idValue = this.resolveTokenValue('id', args);
      if (idValue == null || `${idValue}` === '') return null;
      const idToken = encodeURIComponent(String(idValue));
      resolved = resolved.endsWith('/') ? `${resolved}${idToken}` : `${resolved}/${idToken}`;
    }

    const combined = query ? `${resolved}?${query}` : resolved;
    return this.normalizePersistUrl(combined);
  }

  private replaceEndpointTokens(
    template: string,
    args: GridPersistArgs,
  ): { resolved: string; hasTokens: boolean; hasIdToken: boolean; missing: boolean } {
    const absoluteMatch = template.match(/^(https?:\/\/[^/]+)(\/.*)?$/i);
    if (absoluteMatch) {
      const origin = absoluteMatch[1];
      const path = absoluteMatch[2] ?? '';
      const result = this.replaceEndpointTokensInPath(path, args);
      return {
        resolved: `${origin}${result.resolved}`,
        hasTokens: result.hasTokens,
        hasIdToken: result.hasIdToken,
        missing: result.missing,
      };
    }
    return this.replaceEndpointTokensInPath(template, args);
  }

  private replaceEndpointTokensInPath(
    template: string,
    args: GridPersistArgs,
  ): { resolved: string; hasTokens: boolean; hasIdToken: boolean; missing: boolean } {
    const tokenRegex = /:([A-Za-z0-9_.-]+)/g;
    const braceRegex = /\{([A-Za-z0-9_.-]+)\}/g;
    let hasTokens = false;
    let hasIdToken = false;
    let missing = false;

    const replace = (match: string, token: string): string => {
      hasTokens = true;
      const key = (token ?? '').trim();
      if (key === 'id') hasIdToken = true;
      const value = this.resolveTokenValue(key, args);
      if (value == null || `${value}` === '') {
        missing = true;
        return match;
      }
      return encodeURIComponent(String(value));
    };

    const resolved = template
      .replace(tokenRegex, replace)
      .replace(braceRegex, replace);

    return {resolved, hasTokens, hasIdToken, missing};
  }

  private resolveTokenValue(token: string, args: GridPersistArgs): any {
    if (!token) return null;
    const row = args.rowSnapshot ?? {};
    const parent = args.parentRow ?? null;
    const primaryKey = this.primaryKey();

    const fromRow = this.resolveTokenValueInRow(token, args.rowId, row, primaryKey);
    if (fromRow != null) return fromRow;
    if (!parent) return null;

    if (token === 'guid') {
      return parent?.guid ?? parent?.id ?? null;
    }
    if (token === 'id' || token === 'rowId' || (primaryKey && token === primaryKey)) {
      return null;
    }

    const direct = parent?.[token];
    if (direct != null) return direct;

    if (token.includes('.')) {
      return this.resolveValueByPath(parent, token);
    }

    return null;
  }

  private resolveTokenValueInRow(
    token: string,
    rowId: string | number | null,
    row: any,
    primaryKey: string,
  ): any {
    if (token === 'id') {
      return rowId ?? row?.id ?? row?.guid ?? (primaryKey ? row?.[primaryKey] : null) ?? null;
    }

    if (token === 'guid') {
      return row?.guid ?? rowId ?? null;
    }

    if (token === 'rowId') {
      return rowId ?? null;
    }

    if (primaryKey && token === primaryKey) {
      return row?.[primaryKey] ?? rowId ?? null;
    }

    const direct = row?.[token];
    if (direct != null) return direct;

    if (token.includes('.')) {
      return this.resolveValueByPath(row, token);
    }

    return null;
  }

  private resolveValueByPath(source: any, path: string): any {
    if (!source || !path) return null;
    return path.split('.').reduce((acc, part) => {
      if (acc == null) return null;
      return acc?.[part];
    }, source);
  }

  private applyFieldValue(row: IGridRow, field: string, value: any): IGridRow {
    const safeRow = row ?? {};
    if (!field || !field.includes('.')) {
      return {
        ...safeRow,
        [field]: value,
      };
    }

    const parts = field.split('.');
    const next: any = {...safeRow};
    let cursor: any = next;

    for (let i = 0; i < parts.length; i++) {
      const key = parts[i];
      if (i === parts.length - 1) {
        cursor[key] = value;
        break;
      }
      const existing = cursor[key];
      const clone =
        existing && typeof existing === 'object'
          ? Array.isArray(existing)
            ? existing.slice()
            : {...existing}
          : {};
      cursor[key] = clone;
      cursor = clone;
    }

    return next as IGridRow;
  }

  private resolveLatestRowSnapshot(change: GridCellPersistChange): IGridRow {
    const rowId = change.rowId;
    if (rowId != null) {
      const rendered = this.renderedRows();
      const match = this.findRowById(rendered, rowId);
      if (match) return match;

      const data = this.dataSource?.data ?? [];
      const matchData = this.findRowById(data, rowId);
      if (matchData) return matchData;
    }

    return change.rowRef ?? change.rowSnapshot;
  }

  private findRowById(rows: IGridRow[], rowId: string | number): IGridRow | null {
    if (!Array.isArray(rows) || rowId == null) return null;
    for (const row of rows) {
      if (this.matchesRowId(row, rowId)) return row;
    }
    return null;
  }

  private matchesRowId(row: IGridRow, rowId: string | number): boolean {
    if (!row) return false;
    const primaryKey = this.primaryKey();
    const candidates: any[] = [row?.guid, row?.id];
    if (primaryKey) {
      if (Object.prototype.hasOwnProperty.call(row, primaryKey)) {
        candidates.push((row as any)?.[primaryKey]);
      } else if (primaryKey.includes('.')) {
        candidates.push(this.resolveValueByPath(row, primaryKey));
      }
    }
    return candidates.some((candidate) => candidate != null && `${candidate}` === `${rowId}`);
  }

  private normalizePersistUrl(endpoint: string): string {
    const trimmed = (endpoint ?? '').toString().trim();
    if (!trimmed) return trimmed;
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    if (trimmed.startsWith('/')) return trimmed;
    return `${environment.api}/${trimmed}`;
  }

  private resolvePersistBodyMode(config: GridPersistConfig, method: GridPersistMethod): GridPersistBodyMode {
    const raw = (config.bodyMode ?? '').toString().trim().toLowerCase();
    if (raw === 'columns' || raw === 'column') return 'columns';
    if (raw === 'row' || raw === 'all') return 'row';
    if (raw === 'patch' || raw === 'ops' || raw === 'json-patch') return 'patch';
    if (method === 'patch' && this.hasPatchOpsConfig(config)) return 'patch';
    return 'row';
  }

  private hasPatchOpsConfig(config: GridPersistConfig): boolean {
    return config.patchOps != null || config.patchTests != null || config.patchPath != null;
  }

  private buildRowPayload(row: IGridRow, mode: GridPersistBodyMode): IGridRow {
    if (mode === 'row') return row;
    const cols = this.viewColumns() ?? [];

    let payload: IGridRow = {};
    const primaryKey = this.primaryKey();
    const rowId = this.getRowId(row);
    if (rowId != null) {
      payload[primaryKey] = rowId;
    }

    if (!cols.length) return payload;

    const seen = new Set<string>([primaryKey]);
    const source = row ?? {};

    for (const col of cols) {
      const field = (col?.field ?? '').toString().trim();
      if (!field || seen.has(field)) continue;
      seen.add(field);

      const value = Object.prototype.hasOwnProperty.call(source, field)
        ? (source as any)?.[field]
        : this.resolveValueByPath(source, field);

      if (value === undefined) continue;
      payload = this.applyFieldValue(payload, field, value);
    }

    return payload;
  }

  private buildPersistBody(
    args: GridPersistArgs,
    config: GridPersistConfig,
    method: GridPersistMethod,
  ): any {
    const bodyInput = config.body;
    if (typeof bodyInput === 'function') return bodyInput(args);
    if (bodyInput !== undefined) return bodyInput;

    const bodyMode = this.resolvePersistBodyMode(config, method);
    if (method === 'patch' && bodyMode === 'patch') {
      return this.buildPatchOps(args, config);
    }
    return this.buildRowPayload(args.rowSnapshot, bodyMode);
  }

  private buildPatchOps(args: GridPersistArgs, config: GridPersistConfig): GridPersistPatchOp[] {
    const patchPath = this.resolvePatchPath(args, config);
    const tests: GridPersistPatchOp[] = [];

    if (config.patchTests === true) {
      if (args.previousValue !== undefined) {
        tests.push({op: 'test', path: patchPath, value: args.previousValue});
      }
    } else if (config.patchTests) {
      tests.push(...this.normalizePatchOps(this.resolveOpsInput(config.patchTests, args), patchPath));
    }

    const extraOps = this.normalizePatchOps(this.resolveOpsInput(config.patchOps, args), patchPath);
    const hasReplace = extraOps.some(
      (op) => op.op === 'replace' && this.normalizePatchPath(op.path, patchPath) === patchPath,
    );

    if (!hasReplace) {
      extraOps.push({op: 'replace', path: patchPath, value: args.value});
    }

    return [...tests, ...extraOps];
  }

  private resolvePatchPath(args: GridPersistArgs, config: GridPersistConfig): string {
    const raw = typeof config.patchPath === 'function' ? config.patchPath(args) : config.patchPath;
    const path = (raw ?? args.field ?? '').toString();
    return this.normalizePatchPath(path, `/${args.field}`);
  }

  private normalizePatchPath(path: string | undefined, fallback: string): string {
    const normalized = (path ?? '').toString().trim();
    if (!normalized) return fallback;
    return normalized.startsWith('/') ? normalized : `/${normalized}`;
  }

  private resolveOpsInput(input: GridPersistOpsInput | undefined, args: GridPersistArgs): GridPersistPatchOp[] {
    if (!input) return [];
    const ops = typeof input === 'function' ? input(args) : input;
    return Array.isArray(ops) ? ops : [];
  }

  private normalizePatchOps(ops: GridPersistPatchOp[], fallbackPath: string): GridPersistPatchOp[] {
    if (!Array.isArray(ops)) return [];
    return ops
      .filter((op) => !!op && typeof op.op === 'string')
      .map((op) => ({
        ...op,
        path: this.normalizePatchPath(op.path, fallbackPath),
      }));
  }

  private buildPersistHeaders(
    config: GridPersistConfig,
    method: GridPersistMethod,
    body: any,
    bodyMode?: GridPersistBodyMode,
  ): HttpHeaders | null {
    let headers = new HttpHeaders(config.headers ?? {});
    const resolvedBodyMode = bodyMode ?? this.resolvePersistBodyMode(config, method);
    const isPatchBody = method === 'patch' || resolvedBodyMode === 'patch' || Array.isArray(body);
    if (isPatchBody && !headers.has('Content-Type')) {
      headers = headers.set('Content-Type', 'application/json-patch+json');
    }
    if (isPatchBody && !headers.has('Accept')) {
      headers = headers.set('Accept', 'application/json');
    }
    return headers.keys().length ? headers : null;
  }

  private applyRowSelectionFromPointer(event: MouseEvent, rowId: string | number, rowIndex: number): void {
    const current = this.selectedRowIds();

    if (event.shiftKey && this.rowAnchorIndex() != null) {
      const anchor = this.rowAnchorIndex()!;
      const start = Math.min(anchor, rowIndex);
      const end = Math.max(anchor, rowIndex);
      const next = new Set<string | number>();
      const rows = this.renderedRows();
      for (let i = start; i <= end; i++) {
        const id = this.getRowId(rows[i]);
        if (id != null) next.add(id);
      }
      this.selectedRowIds.set(next);
      return;
    }

    if (event.ctrlKey || event.metaKey) {
      const next = new Set(current);
      if (next.has(rowId)) {
        next.delete(rowId);
      } else {
        next.add(rowId);
      }
      this.selectedRowIds.set(next);
      this.rowAnchorIndex.set(rowIndex);
      return;
    }

    this.selectedRowIds.set(new Set([rowId]));
    this.rowAnchorIndex.set(rowIndex);
  }

  private openEditorForActiveCell(): void {
    const active = this.activeCell();
    if (!active) return;

    const cols = this.viewColumns();
    const rows = this.renderedRows();
    const column = cols[active.colIndex];
    const row = rows[active.rowIndex];
    if (!column || !row) return;
    if (!this.canEditColumn(column)) return;

    const root = this.gridTableEl()?.nativeElement;
    const anchor = root?.querySelector<HTMLElement>(`#${this.cellDomId(active.rowIndex, active.colIndex)}`);
    if (!anchor) return;
    this.openEditor(anchor, row, column);
  }

  private openEditor(anchor: HTMLElement, row: IGridRow, column: IGridColumn): void {
    const field = column?.field;
    if (!field) return;
    if (this.isInlineSelectEditor(column)) {
      anchor.querySelector('grid-text-cell, grid-select-cell, grid-person-cell')?.dispatchEvent(new Event('grid-start-edit'));
      return;
    }

    this.cellEditor
      .open({
        anchor,
        viewContainerRef: this.viewContainerRef,
        row,
        column,
        field,
        appendTo: this.commentsAppendTo(),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((result) => {
        if (result.type === 'commit') {
          this.handleItemChange({value: result.change.value, field: result.change.field}, row, column);
        }
        if (!['comment', 'activity', 'activities', 'details'].includes(column.type) || result.type === 'cancel') this.focusGrid();
      });
  }

  openBulkEditor(event: MouseEvent, column: IGridColumn): void {
    const anchor = event.currentTarget as HTMLElement;
    const field = column?.field;
    if (!field) return;

    // Use a dummy row for the bulk editor
    const dummyRow: IGridRow = {};

    this.cellEditor
      .open({
        anchor,
        viewContainerRef: this.viewContainerRef,
        row: dummyRow,
        column,
        field,
      })
      .pipe(take(1)) // Ensure we take only one result (the commit)
      .subscribe((result: any) => {
        if (result.type === 'commit') {
          this.applyValueToAll(column, result.change.value);
        }
        this.focusGrid();
      });
  }

  applyValueToAll(column: IGridColumn, value: any): void {
    const field = column.field;
    if (!field) return;

    const rows = this.renderedRows();
    rows.forEach(row => {
      if (column.type === 'switcher') {
        this.handleStatusChange(!!value, row, column);
      } else {
        this.handleItemChange({value, field}, row, column);
      }
    });
  }

  canEditColumn(column: IGridColumn | null | undefined): boolean {
    if (!column) return false;
    if (['comment', 'activity', 'activities', 'details'].includes(column.type)) return true;
    if (!isGridColumnEditable(column)) return false;
    if (!column.field) return false;
    if (column.type === 'switcher') return false;
    return true;
  }

  private isInlineSelectEditor(column: IGridColumn | null | undefined): boolean {
    return isInlineEditor(column, ['select', 'text', 'person']);
  }

  alignment(col: IGridColumn): 'left' | 'center' | 'right' {
    if (!col) return 'left';
    const classes = col.class || '';
    if (classes.includes('ngt-text-center') || classes.includes('text-align-center')) return 'center';
    if (classes.includes('ngt-text-end') || classes.includes('text-right') || classes.includes('text-align-right')) return 'right';
    return 'left';
  }

  setVisibleColumns(columnDefs: string[]): void {
    this.store.setVisibleColumns(columnDefs);
    this.queuePreferencesSave({visibleColumns: columnDefs});
  }

  savePreferences(): void { this.queuePreferencesSave({}); }

  private setupPreferencesPipeline(): void {
    this.preferencesSave$
      .pipe(
        debounceTime(500),
        switchMap(preferences => {
          const tableKey = this.tableKey().trim() || this.remoteDefinition()?.key || '';
          if (!tableKey) return of(preferences);
          return this.preferencesService.save({
            endpoint: this.preferencesEndpoint().trim() || undefined,
            headers: this.configurationHeaders() ?? this.remote()?.headers,
            tableKey,
            userKey: this.userKey(),
            localFallback: this.preferencesLocalFallback(),
            preferences,
          });
        }),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(preferences => {
        this.remotePreferences.set(preferences);
        this.preferencesSaved.emit(preferences);
      });
  }

  private queuePreferencesSave(patch: Partial<GridTablePreferences>): void {
    const tableKey = this.tableKey().trim() || this.remoteDefinition()?.key || '';
    if (!tableKey) return;
    const current = this.remotePreferences() ?? {};
    const preferences: GridTablePreferences = {
      ...current,
      version: current.version ?? 1,
      visibleColumns: this.store.visibleColumnDefs(),
      knownColumns: this.configuredColumns().map(column => column.columnDef),
      columnWidths: Object.fromEntries(this.columnSizing.widths()),
      pageSize: this.perPageState(),
      sort: this.store.sort(),
      density: this.effectiveDensity(),
      theme: this.effectiveTheme(),
      appearance: this.effectiveAppearance(),
      ...patch,
    };
    this.remotePreferences.set(preferences);
    this.preferencesSave$.next(preferences);
  }

  private applyRemoteBootstrap(response: any): void {
    const definition = response?.definition as GridTableDefinition | undefined;
    if (definition) {
      this.remoteDefinition.set(this.sanitizeDefinition(definition));
      this.definitionLoaded.emit(this.remoteDefinition()!);
    }
    this.remoteSettings.set({...(definition?.table ?? {}), ...(response?.settings ?? {})});
    if (response?.catalogs && typeof response.catalogs === 'object') this.bootstrapCatalogValues.set(response.catalogs);
    if (response?.preferences) {
      this.bootstrapHasPreferences.set(true);
      this.applyPreferences(response.preferences);
    }
    if (response?.page?.items) {
      const page = response.page;
      // Bootstrap contains the first page, even when the previous source was on page 2+.
      this.paginator()?.page.set(1);
      this.store.setPagination(1, this.perPageState());
      if (this.activeRemoteAdapter()) this.bootstrapPage.set(page);
      else queueMicrotask(() => this.store.replaceData(page.items, page.totalItems));
    }
  }

  private applyPreferences(preferences: GridTablePreferences | null): void {
    this.remotePreferences.set(preferences);
    if (preferences?.columnWidths) {
      this.columnSizing.widths.set(new Map(Object.entries(preferences.columnWidths).map(([key, value]) => [key, Number(value)])));
      this.columnStyleCache.clear();
    }
    if (preferences?.pageSize) this.perPageState.set(preferences.pageSize);
    queueMicrotask(() => {
      if (preferences?.visibleColumns?.length) {
        // a column added after the preferences were saved is new, not hidden by the user
        const known = preferences.knownColumns ? new Set(preferences.knownColumns) : null;
        const added = known ? this.configuredColumns().map(column => column.columnDef).filter(def => !known.has(def)) : [];
        this.store.setVisibleColumns([...preferences.visibleColumns, ...added]);
      }
      if (preferences?.sort) {
        const sort = this.sort();
        if (sort) {
          sort.active = preferences.sort.column;
          sort.direction = preferences.sort.direction;
        }
        this.store.setSort(this.resolveSortField(preferences.sort.column), preferences.sort.direction);
      }
    });
    this.preferencesLoaded.emit(preferences);
  }

  private mergeRemoteColumns(remote: IGridColumn[], local: IGridColumn[]): IGridColumn[] {
    const result = new Map<string, IGridColumn>();
    for (const column of remote ?? []) {
      if (!column?.field || !column?.columnDef || !column?.type) continue;
      result.set(column.columnDef, {...column, options: {...(column.options ?? {})}});
    }
    for (const column of local ?? []) {
      if (!column?.columnDef) continue;
      const previous = result.get(column.columnDef);
      result.set(column.columnDef, previous
        ? {...previous, ...column, options: {...(previous.options ?? {}), ...(column.options ?? {})}, list: column.list ?? previous.list}
        : column);
    }
    return [...result.values()];
  }

  private applyColumnOrder(columns: IGridColumn[], order?: string[]): IGridColumn[] {
    if (!order?.length) return columns;
    const rank = new Map(order.map((key, index) => [key, index]));
    return [...columns].sort((a, b) => (rank.get(a.columnDef) ?? Number.MAX_SAFE_INTEGER) - (rank.get(b.columnDef) ?? Number.MAX_SAFE_INTEGER));
  }

  private sanitizeDefinition(definition: GridTableDefinition): GridTableDefinition {
    return {
      ...definition,
      columns: (definition.columns ?? []).filter(column => !!column?.field && !!column?.columnDef && !!column?.type),
      subtable: definition.subtable ? {
        ...definition.subtable,
        columns: (definition.subtable.columns ?? []).filter(column => !!column?.field && !!column?.columnDef && !!column?.type),
      } : undefined,
    };
  }

  private summarizeValue(value: any): any {
    if (value == null) return value;
    if (typeof value === 'string') return value.length > 80 ? `${value.slice(0, 80)}…` : value;
    if (typeof value === 'number' || typeof value === 'boolean') return value;
    if (value instanceof Date) return value.toISOString();
    if (typeof value === 'object') {
      const keys = Object.keys(value);
      return `{${keys.slice(0, 6).join(',')}${keys.length > 6 ? ',…' : ''}}`;
    }
    return String(value);
  }

}
