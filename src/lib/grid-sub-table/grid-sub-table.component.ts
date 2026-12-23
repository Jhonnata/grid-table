import {
  booleanAttribute, ChangeDetectionStrategy, ElementRef,
  ChangeDetectorRef,
  Component, computed, DestroyRef, effect, HostListener, inject, input, Injector, signal, untracked,
  Input,
  numberAttribute,
  OnDestroy,
  OnInit, output,
  TemplateRef, viewChild, viewChildren, ViewContainerRef
} from '@angular/core';
import {
  buffer,
  catchError,
  debounce,
  debounceTime,
  distinctUntilChanged,
  exhaustMap,
  filter,
  fromEvent,
  groupBy,
  map,
  merge,
  mergeMap,
  Observable,
  of,
  Subject,
  Subscription,
  switchMap,
  concatMap,
  timer,
} from 'rxjs';
import {HttpClient, HttpHeaders} from '@angular/common/http';
import {Platform} from "@angular/cdk/platform";
import { TypeGridTemplate} from '../directives/directives';
import {NiftyPaginationComponent} from '../../pagination/pagination.component';
import {NySort} from '../../sort/sort';
import {GridDataSource, GridDataSourceMode, GridServerResponsePaths} from '../grid-table.datasource';
import {getCurrencyFormatted, parseNumeric} from '../../shared-core/utilities/utils.helper';
import {
  CdkCell,
  CdkCellDef,
  CdkColumnDef,
  CdkHeaderCell,
  CdkHeaderCellDef,
  CdkHeaderRow, CdkHeaderRowDef, CdkNoDataRow, CdkRow, CdkRowDef,
  CdkTable
} from '@angular/cdk/table';
import {NgClass, NgStyle, NgTemplateOutlet} from '@angular/common';
import {SortHeader} from '../../sort/sort-header';
import {MatTooltip} from '@angular/material/tooltip';
import {GridEditCellDirective} from '../grid-edit-cell/grid-edit-cell.directive';
import {GridCellErrorPopoverDirective} from '../grid-edit-cell/grid-cell-error-popover.directive';
import {
  GridPersistArgs,
  GridPersistBatchMode,
  GridPersistBodyMode,
  GridPersistConfig,
  GridPersistMethod,
  GridPersistOpsInput,
  GridPersistPatchOp,
  IGridColumn,
  IGridContextMenu,
  IGridItemChangePayload,
  IGridRow,
  IGridStatusChangePayload
} from '../interfaces/grid-interfaces';
import {ToggleSwitchComponent} from '../../toggle-switch/toggle-switch.component';
import {FormatDatePipe} from '../../shared-core/pipes/format-date.pipe';
import {GridCellTypeRegistry} from '../cell-types/grid-cell-type-registry.service';
import {provideDefaultGridCellTypes} from '../cell-types/provide-default-grid-cell-types';
import {CdkScrollable} from '@angular/cdk/scrolling';
import {GridSelectCell} from '../grid-template-cell/grid-select-cell';
import {GridPersonCell} from '../grid-template-cell/grid-person-cell';
import {environment} from '../../environment';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {auditTime, take} from 'rxjs/operators';
import {GridCellEditorService} from '../grid-edit-cell/grid-cell-editor.service';
import {Overlay, OverlayRef} from '@angular/cdk/overlay';
import {ComponentPortal} from '@angular/cdk/portal';
import {GridContextMenuComponent} from '../grid-context-menu/grid-context-menu.component';

import {GridBulkSwitcherOptionsComponent} from '../grid-bulk-switcher-options/grid-bulk-switcher-options.component';
import {GridStatusCatalogService} from '../status/grid-status-catalog.service';
import {errorToText, normalizeApiError} from '../../shared-core/utilities/api-error';
import {GridColumnListCatalogService} from '../catalog/grid-column-list-catalog.service';
import {resolveSelectDisplay as resolveSelectDisplayCached, resolveStatusBackgroundColor, resolveStatusDisplay as resolveStatusDisplayCached} from '../utils/grid-cell-lookups';
import {isInlineEditor} from '../utils/grid-inline-editor';
import {GridColumnResize} from '../column-resize/grid-column-resize.component';
import {GridScrollbar, GridScrollbarMode} from '../scrollbar/grid-scrollbar.component';
import {GridColumnSizing, GridColumnWidthChange} from '../column-resize/grid-column-sizing';
import {configuredColumnWidth, GRID_COLUMN_MIN_WIDTH, gridTableMinWidth} from '../column-resize/grid-column-layout';
import {IGridColumnResizePayload} from '../interfaces/grid-interfaces';
import {gridCellValuesEqual, normalizeGridCellValue} from '../utils/grid-cell-value';
import {isGridColumnEditable} from '../utils/grid-column-value';
import {GridTemplateCell} from '../grid-template-cell/grid-template-cell';
import {GridDetailsCell} from '../grid-template-cell/grid-details-cell';
import {GridDetailIconComponent} from '../grid-template-cell/grid-detail-icon';
import {SelectBox} from '../../select-box/select-box.component';
import {GridTableStore} from '../state';
import {GridCatalogService} from '../catalog/grid-catalog.service';
import {GridCatalogSource, GridDataAdapter, GridRemoteConfig} from '../remote/grid-remote.types';
import {GridRestDataAdapter} from '../remote/grid-rest-data-adapter';
import {GridRowDetailsService} from '../details/grid-row-details.service';
import {GridRowDetailsConfig} from '../details/grid-row-details.types';

let gridSubTableUid = 0;

type GridCellPersistKey = string;

type GridCellSaveState =
  | {status: 'saving'; baseValue: any; lastValue: any; rev: number; columnKey?: string}
  | {status: 'error'; baseValue: any; lastValue: any; error: unknown; rev: number; columnKey?: string};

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
  useAdapter: boolean;
  groupKey: string;
};

type GridPersistChangeWithMeta = GridCellPersistChange & {
  meta: GridPersistMeta;
};

type GridPersistResult =
  | {type: 'success'; changes: GridPersistChangeWithMeta[]}
  | {type: 'error'; changes: GridPersistChangeWithMeta[]; error: unknown}
  | {type: 'noop'; changes: GridPersistChangeWithMeta[]};

@Component({
  selector: 'nifty-grid-sub-table',
  templateUrl: './grid-sub-table.component.html',
  styleUrls: ['./grid-sub-table.component.css'],
  providers: [GridTableStore, GridCellTypeRegistry, GridRowDetailsService, ...provideDefaultGridCellTypes()],
  imports: [
    GridColumnResize,
    CdkTable,
    CdkScrollable,
    NySort,
    CdkColumnDef,
    CdkHeaderCell,
    CdkCellDef,
    CdkHeaderCellDef,
    CdkCell,
    NgClass,
    NgStyle,
    SortHeader,
    NgTemplateOutlet,
    CdkHeaderRow,
    CdkHeaderRowDef,
    CdkRow,
    CdkRowDef,
    NiftyPaginationComponent,
    TypeGridTemplate,
    MatTooltip,
    GridEditCellDirective,
    GridCellErrorPopoverDirective,
    CdkNoDataRow,
    ToggleSwitchComponent,
    FormatDatePipe,
    GridSelectCell,
    GridPersonCell,
    GridTemplateCell,
    GridDetailsCell,
    GridDetailIconComponent,
    SelectBox,
    GridScrollbar,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class GridSubTableComponent implements OnInit, OnDestroy {

  http: HttpClient = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly injector = inject(Injector);
  _platform = inject(Platform);
  _isServer = !this._platform.isBrowser;
  private readonly store = inject(GridTableStore);
  private readonly details = inject(GridRowDetailsService);
  rowDetails = input<GridRowDetailsConfig | null>(null, {alias: 'row-details'});
  tableKey = input('sub-grid', {alias: 'table-key'});
  userKey = input('anonymous', {alias: 'user-key'});

  dataSource!: GridDataSource;
  readonly searchText = signal('');
  statusClass: any = 'default';
  private readonly loadedUrls = new Set<string>();
  private readonly cellSaveStates = signal<ReadonlyMap<GridCellPersistKey, GridCellSaveState>>(new Map());
  private readonly persistChanges$ = new Subject<GridCellPersistChange>();
  private readonly rowIdentityMap = new WeakMap<IGridRow, string>();
  private rowIdentitySeq = 0;
  renderedRows = computed(() => this.store.renderedData());
  totalItems = computed(() => this.store.pagination().totalItems);
  readonly isLoading = computed(() => this.store.loading());
  readonly loadError = computed(() => this.store.error());

  private readonly cellEditor = inject(GridCellEditorService);
  private readonly viewContainerRef = inject(ViewContainerRef);
  private readonly overlay = inject(Overlay);
  private readonly statusCatalog = inject(GridStatusCatalogService);
  private readonly listCatalog = inject(GridColumnListCatalogService);
  private readonly catalogService = inject(GridCatalogService);
  private contextMenuOverlayRef: OverlayRef | null = null;
  private bulkSwitcherOverlayRef: OverlayRef | null = null;
  private readonly columnStyleCache = new Map<string, Record<string, string>>();
  private readonly renderedStickyWidths = signal<ReadonlyMap<string, number>>(new Map());

  trackByRow = (index: number, row: IGridRow) => row?.guid ?? row?.[this.primaryKey] ?? row?.id ?? index;

  readonly subGridId = `nifty-sub-grid-${gridSubTableUid++}`;

  element = input.required<any>();
  columns = input.required<IGridColumn[]>();
  catalogs = input<Record<string, GridCatalogSource>>({});
  showConnector = input(true, {transform: booleanAttribute, alias: 'show-connector'});
  resizableColumns = input(false, {transform: booleanAttribute, alias: 'resizable-columns'});
  showSearch = input(true, {transform: booleanAttribute, alias: 'show-search'});
  showReload = input(true, {transform: booleanAttribute, alias: 'show-reload'});
  readonly columnSizing = new GridColumnSizing();
  readonly columnResized = output<IGridColumnResizePayload>();
  data = input<any[]>([]);
  endpoint = input<string | ((element: any) => string)>('');
  remote = input<GridRemoteConfig<IGridRow> | null>(null);
  dataSourceAdapter = input<GridDataAdapter<IGridRow> | null>(null, {alias: 'data-source'});
  @Input({alias: 'persist-config'}) persistConfig: GridPersistConfig | null = null;
  @Input({alias: 'persist-debounce-ms'}) persistDebounceMs = 350;
  @Input({alias: 'primary-key'}) primaryKey = 'id';
  comment = input(false, {transform: booleanAttribute});
  rowSelection = input(false, {transform: booleanAttribute, alias: 'row-selection'});
  commentsAppendTo = input<string | HTMLElement | ElementRef<HTMLElement> | null>('body', {alias: 'comments-append-to'});
  asideSide = input<'left' | 'right'>('right', {alias: 'aside-side'});
  perPage = input(5, {transform: numberAttribute, alias: 'per-page'});
  showPerPage = input(false, {transform: booleanAttribute, alias: 'show-per-page'});
  /** Mostra o ponto e o destaque das linhas alteradas na tabela (desligado por padrão). `data-edited="true"` fica na linha de qualquer forma. */
  showEditedIndicator = input(false, {transform: booleanAttribute, alias: 'show-edited-indicator'});
  /** Rolagem horizontal: barra sobreposta (padrão) ou a do navegador; vem da tabela principal. */
  scrollbar = input<GridScrollbarMode>('overlay');
  perPageOptionsInput = input<(number | string)[]>([10, 20, 30, 50, 100], {alias: 'per-page-options'});
  params = input<Record<string, any> | (() => Record<string, any>) | null>(null);
  reloadDebounceMs = input(50, {transform: numberAttribute, alias: 'reload-debounce-ms'});
  serverResponsePaths = input<GridServerResponsePaths | null>(null, {alias: 'server-response-paths'});
  noDataText = input('Não há dados para mostrar.', {alias: 'no-data-text'});
  noDataIcon = input('pli-window-2', {alias: 'no-data-icon'});
  contextMenu = input<IGridContextMenu[]>([], {alias: 'context-menu'});
  toolbarTemplate = input<TemplateRef<any> | null>(null, {alias: 'toolbar-template'});
  toolbarLeftTemplate = input<TemplateRef<any> | null>(null, {alias: 'toolbar-left-template'});
  toolbarRightTemplate = input<TemplateRef<any> | null>(null, {alias: 'toolbar-right-template'});
  columnDefinitions = input<any>();
  cellTemplateList = viewChildren(TypeGridTemplate);
  paginator = viewChild<NiftyPaginationComponent>('gridPagination');
  sort = viewChild(NySort);
  scrollViewport = viewChild<unknown, CdkScrollable>('scrollViewport', {read: CdkScrollable});
  subGridRootEl = viewChild('subGridRoot', {read: ElementRef<HTMLElement>});

  readonly toolbarContext = computed(() => ({element: this.element()}));
  // Expose parent element (the main grid row) to cell templates without colliding with `let element` locals.
  readonly parentElement = computed(() => this.element());
  readonly canScrollRight = signal(false);
  readonly columnListVersion = signal(0);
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

  // --- Outputs ---
  readonly rowClicked = output<IGridRow>(); // Emits when a row is clicked
  readonly itemChanged = output<IGridItemChangePayload>(); // Emits when an editable cell value changes
  readonly statusChanged = output<IGridStatusChangePayload>(); // Emits when a toggle/switcher changes
  readonly selectedRowsChange = output<IGridRow[]>();
  private readonly selectedRowKeys = signal<ReadonlySet<string | number>>(new Set());

  private readonly selectionColumn: IGridColumn = {
    field: '__ngtSelected',
    text: '',
    columnDef: '__ngtSelection',
    type: 'text',
    editable: false,
    sort: false,
    sticky: true,
    resizable: false,
    align: 'center',
    width: '44px',
    options: {utility: 'selection'},
  };

  private readonly commentColumn: IGridColumn = {
    field: 'comments',
    text: 'Comentários',
    columnDef: '__ngtComments',
    type: 'comment',
    editable: false,
    sort: false,
    sticky: true,
    resizable: false,
    align: 'center',
    width: '50px',
    options: {utility: 'comment'},
  };

  readonly renderColumns = computed<IGridColumn[]>(() => {
    const source = this.columns() ?? [];
    const result: IGridColumn[] = [];
    if (this.rowSelection() && !source.some(column => column.options?.utility === 'selection')) result.push(this.selectionColumn);
    if (this.comment() && !source.some(column => ['comment', 'details'].includes(column.type))) result.push(this.commentColumn);
    return [...result, ...source];
  });

  isFirstDataColumn(column: IGridColumn, index: number): boolean {
    if (column.options?.utility) return false;
    return this.renderColumns().findIndex(item => !item.options?.utility) === index;
  }

  displayedColumns = computed(() => {
    const columns = this.renderColumns().reduce((acc: string[], col: IGridColumn) => {
      if (!acc.includes(col.columnDef)) acc.push(col.columnDef);
      return acc;
    }, []);
    if (this.showConnector()) columns.unshift('arrow');
    return columns;
  });

  isSubRowSelected(row: IGridRow): boolean { return this.selectedRowKeys().has(this.getSelectionKey(row)); }

  allVisibleRowsSelected(): boolean {
    const rows = this.renderedRows();
    return rows.length > 0 && rows.every(row => this.isSubRowSelected(row));
  }

  someVisibleRowsSelected(): boolean {
    const rows = this.renderedRows();
    const selected = rows.filter(row => this.isSubRowSelected(row)).length;
    return selected > 0 && selected < rows.length;
  }

  toggleVisibleRows(event: Event): void {
    event.stopPropagation();
    const checked = (event.target as HTMLInputElement).checked;
    const next = new Set(this.selectedRowKeys());
    for (const row of this.renderedRows()) {
      const key = this.getSelectionKey(row);
      if (checked) next.add(key); else next.delete(key);
    }
    this.selectedRowKeys.set(next);
    this.emitSelectedRows();
  }

  toggleSubRowSelection(row: IGridRow, event: Event): void {
    event.stopPropagation();
    const next = new Set(this.selectedRowKeys());
    const key = this.getSelectionKey(row);
    if ((event.target as HTMLInputElement).checked) next.add(key); else next.delete(key);
    this.selectedRowKeys.set(next);
    this.emitSelectedRows();
  }

  private getSelectionKey(row: IGridRow): any { return row?.[this.primaryKey] ?? row?.guid ?? row?.id ?? row; }

  private emitSelectedRows(): void {
    this.selectedRowsChange.emit((this.dataSource?.data ?? this.renderedRows()).filter(row => this.isSubRowSelected(row)));
  }
  hasCommentColumn = computed(() => this.renderColumns().some((column) => ['comment', 'activity', 'activities', 'details'].includes(column.type)));
  /** Configured widths stay fixed; remaining columns fill the available space. */
  allColumnsHaveConfiguredWidths = computed(() => {
    const columns = this.renderColumns();
    return columns.length > 0 && columns.every(column => this.hasConfiguredWidth(column));
  });
  readonly tableMinWidth = computed(() => gridTableMinWidth(this.renderColumns(), this.columnSizing.widths(), this.showConnector() ? 36 : 0));
  private hasConfiguredWidth(column: IGridColumn): boolean {
    return this.columnSizing.widths().has(column.columnDef)
      || !!column.width
      || /\bnft-(?:w)?\d+\b/.test(column.class ?? '');
  }
  hasStickyColumns = computed(() => this.renderColumns().some((column) => !!column?.sticky));
  stickyMeta = computed(() => {
    const offsets = new Map<string, string>();
    let lastStickyDef: string | null = null;
    let offset = this.showConnector() ? 36 : 0;
    for (const col of this.renderColumns()) {
      if (!col?.sticky) continue;
      offsets.set(col.columnDef, `${offset}px`);
      offset += this.resolveColumnWidthPx(col);
      lastStickyDef = col.columnDef;
    }
    return {offsets, lastStickyDef};
  });
  templates = computed<Record<string, TemplateRef<any>>>(() => {
    const columnDefs = this.columnDefinitions();
    if (!columnDefs) return {};
    return columnDefs.reduce((acc: any, col: any) => ({
      ...acc,
      [col.column()]: col.template
    }), {});
  });

  cellTemplates = computed(() => {
    const templates = this.cellTemplateList();
    const result: { [key: string]: TemplateRef<any> } = {};
    for (const template of templates) {
      result[template.typeTemplate()] = template.templateRef;
    }
    return result;
  });
  currentElement = computed(() => this.element());
  subEndpoint = computed(() => {
    const fn = this.endpoint();
    return typeof fn === 'function' ? fn(this.element()) : fn;
  });

  private readonly sortFieldById = computed(() => {
    const cols = this.renderColumns() ?? [];
    return new Map((cols ?? []).map((col) => [col.columnDef, col.sortField ?? col.field] as const));
  });

  public canEditColumn(column: IGridColumn | null | undefined): boolean {
    return !!column && (['comment', 'activity', 'activities', 'details'].includes(column.type) || isGridColumnEditable(column));
  }

  private readonly resolveSortField = (sortId: string): string => {
    return this.sortFieldById().get(sortId) ?? sortId;
  };

  public getColumnStyle(column: IGridColumn, element?: IGridRow): Record<string, string> {
    const align = column.align || (['status', 'switcher', 'comment', 'activity', 'activities', 'details'].includes(column.type) ? 'center' : 'left');
    const justify = this.resolveJustify(align, column, element);
    const alignItems = this.resolveValign(column.valign || 'middle');
    const override = this.columnSizing.widths().get(column.columnDef);
    const width = override != null ? `${override}px` : configuredColumnWidth(column) ?? '';
    const className = column.class ?? '';
    const stickyLeft = column.sticky ? (this.stickyMeta().offsets.get(column.columnDef) ?? '') : '';

    const cacheKey = `${column.columnDef}|${width}|${column.minWidth ?? ''}|${column.maxWidth ?? ''}|${className}|${justify}|${alignItems}|${stickyLeft}`;
    const cached = this.columnStyleCache.get(cacheKey);
    if (cached) return cached;

    const styles: Record<string, string> = {};
    if (override != null) styles['--ngt-column-width'] = width;
    if (width) {
      styles['width'] = width;
      styles['min-width'] = override != null ? width : column.minWidth ? `${column.minWidth}px` : width;
      styles['max-width'] = width;
      styles['flex'] = '0 0 auto';
    } else {
      const hasWidthClass = column.class && (column.class.includes('nft-w') || /\bnft-\d+/.test(column.class));
      if (!hasWidthClass) {
        styles['flex'] = '1 0 0px';
        styles['min-width'] = `${column.minWidth ?? GRID_COLUMN_MIN_WIDTH}px`;
      }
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


  public isLastStickyColumn(column: IGridColumn): boolean {
    return !!column?.sticky && this.stickyMeta().lastStickyDef === column.columnDef;
  }

  resizeColumn(column: IGridColumn, change: GridColumnWidthChange): void {
    this.columnSizing.apply(column.columnDef, change);
    this.columnStyleCache.clear();
    if (change.phase === 'end') this.columnResized.emit({column, width: change.width, parentRow: this.element()});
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
      if (!hasValue && column.editable) {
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

  onPerPageSelected(item: any): void {
    const value = Number(item?.value ?? item?.id ?? item);
    if (!Number.isFinite(value)) return;
    const normalized = this.normalizePerPage(value, this.perPageOptions(), true);
    this.perPageState.set(normalized);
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

    effect(() => {
      const context = {
        config: this.rowDetails(), tableKey: this.tableKey(), userKey: this.userKey(), parentRow: this.element(), columns: this.renderColumns(),
        externalComments: !!(this.activeRemoteAdapter()?.update || this.persistConfig?.endpoint || this.subEndpoint()),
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

    effect(() => {
      const rawPerPage = this.perPage();
      const options = this.perPageOptions();
      const normalized = this.normalizePerPage(rawPerPage, options, this.showPerPage());
      this.perPageState.set(normalized);
    });

    effect((onCleanup) => {
      if (this._isServer) return;
      const viewport = this.scrollViewport();
      if (!viewport) return;

      const el = viewport.getElementRef().nativeElement as HTMLElement;
      const update = () => this.updateScrollHints(el);

      update();

      const sub = merge(viewport.elementScrolled(), fromEvent(window, 'resize'))
        .pipe(auditTime(16))
        .subscribe(update);

      const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
      ro?.observe(el);
      const tableEl = el.querySelector('cdk-table') as HTMLElement | null;
      if (tableEl) ro?.observe(tableEl);

      onCleanup(() => {
        sub.unsubscribe();
        ro?.disconnect();
      });
    });

    effect(() => {
      const paginator = this.paginator();
      const sort = this.sort();
      const adapter = this.activeRemoteAdapter();
      const endpoint = this.remote()?.endpoint ?? this.subEndpoint();
      const params = this.params();
      const responsePaths = this.serverResponsePaths();
      const reloadDebounceMs = this.reloadDebounceMs();
      const columns = this.renderColumns();
      const itemsPerPage = this.perPageState();

      if (paginator && sort) {
        if (paginator.itemsPerPage() !== itemsPerPage) return;
        const ep = (endpoint ?? '').toString().trim() || (adapter ? 'adapter://sub-grid' : '');
        const desiredMode: GridDataSourceMode = adapter || ep ? 'server' : 'client';

        untracked(() => {
          this.store.configure({
            mode: desiredMode,
            endpoint: ep,
            params: params ?? null,
            serverResponsePaths: responsePaths,
            columns,
            primaryKey: this.primaryKey,
            itemsPerPage: itemsPerPage,
            adapter,
          });

          this.dataSource.syncBindings({
            paginator,
            sort,
            endpoint: ep,
            mode: desiredMode,
            params: params ?? undefined,
            serverResponsePaths: responsePaths ?? undefined,
            reloadDebounceMs: reloadDebounceMs ?? undefined,
            resolveSortField: this.resolveSortField,
            itemsPerPage: itemsPerPage,
            page: paginator.page(),
            adapter,
          });
        });
      }
    });

    effect(() => {
      const currentColumns = this.renderColumns();
      untracked(() => {
        const prev = this.store.columns();
        if (currentColumns?.length !== prev?.length || currentColumns?.some((c, i) => c.field !== prev[i]?.field || c.columnDef !== prev[i]?.columnDef)) {
          this.store.setColumns(currentColumns);
        }
      });
    });

    effect(() => {
      const currentData = this.data();
      const endpoint = this.remote()?.endpoint ?? this.subEndpoint();
      const adapter = this.activeRemoteAdapter();
      untracked(() => {
        if (endpoint?.trim() || adapter) return;
        if (this.store.mode() !== 'client') return;
        this.store.replaceData(currentData);
      });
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
      const root: HTMLElement | undefined = this.subGridRootEl()?.nativeElement;
      const columnDefs = this.renderColumns().filter(column => !!column?.sticky).map(column => column.columnDef);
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
    this.preloadColumnLists();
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

    // Verificamos se há itens no menu antes de tentar abrir o overlay
    const items = this.contextMenu();

    if (!items || items.length === 0) {
      return;
    }

    this.onContextMenu(event, row);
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

    const payload: IGridStatusChangePayload = {
      element: {},
      newStatus: value,
      column: column,
      scope: 'server'
    };
    this.statusChanged.emit(payload);
  }

  allChecked(column: IGridColumn): boolean {
    const rows = this.dataSource.data;
    if (rows.length === 0) return false;
    return rows.every(row => !!row[column.field]);
  }

  onContextMenu(event: MouseEvent, row: IGridRow): void {
    const items = this.contextMenu();
    if (!items || items.length === 0) {
      return;
    }

    this.closeContextMenu();

    const positionStrategy = this.overlay
      .position()
      .flexibleConnectedTo({ x: event.clientX, y: event.clientY })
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
      console.error('GridSubTableComponent: error creating or attaching context menu overlay', err);
    }
  }

  private resolveContextRow(event: MouseEvent): IGridRow | null {
    const target = event.target as HTMLElement | null;
    if (!target) {
      return null;
    }
    const rows = this.renderedRows();

    // First try to find the row by data-row-id or data-row-index attribute
    const rowEl = target.closest<HTMLElement>('.nifty-flex-table-item.body, cdk-row, [data-row-index], [data-row-id]');
    if (!rowEl) return null;

    const rowIdAttr = rowEl.getAttribute('data-row-id');
    if (rowIdAttr) {
      const match = rows.find((row) => `${this.getRowId(row) ?? ''}` === rowIdAttr);
      if (match) return match;
    }

    const rowIndexAttr = rowEl.getAttribute('data-row-index');
    if (rowIndexAttr) {
      const rowIndex = Number(rowIndexAttr);
      if (Number.isFinite(rowIndex)) {
        return rows[rowIndex] ?? null;
      }
    }

    return null;
  }

  applyFilter(event: Event): void {
    this.searchText.set((event.target as HTMLInputElement).value ?? '');
  }

  reload() {
    this.dataSource.reload();
  }

  patchRow(rowId: string | number, patch: Partial<IGridRow>): boolean {
    if (!this.dataSource?.patchRow) return false;
    return this.dataSource.patchRow(rowId, patch, {primaryKey: this.primaryKey});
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
      .pipe(take(1))
      .subscribe((result: any) => {
        if (result.type === 'commit') {
          this.applyValueToAll(column, result.change.value);
        }
      });
  }

  applyValueToAll(column: IGridColumn, value: any): void {
    const field = column.field;
    if (!field) return;

    // Sub-table data is typically in this.dataSource.data (client mode)
    const rows = this.dataSource.data;
    rows.forEach(row => {
      if (column.type === 'switcher') {
        this.handleStatusChange(!!value, row, column);
      } else {
        this.handleItemChange({value, field}, row, column);
      }
    });
  }

  handleItemChange(change: any, element: IGridRow, column: IGridColumn): void {
    const field =
      change && typeof change === 'object' && 'field' in change && change.field
        ? change.field
        : column?.field;
    if (!field) return;

    element = this.dataSource.resolveRow(element);
    const value = normalizeGridCellValue(
      change && typeof change === 'object' && 'value' in change
        ? change.value
        : change, column);
    if (column.type === 'currency' && typeof value === 'number' && !Number.isFinite(value)) return;

    if (column?.type === 'switcher' && typeof value === 'boolean') {
      this.handleStatusChange(value, element, column);
      return;
    }

    const previousValue = element?.[field];
    if (gridCellValuesEqual(previousValue, value)) return;
    const rowSnapshot = {
      ...element,
      [field]: value,
    };
    const rowId = this.getRowId(element);
    const rowIdentity = this.resolveRowIdentity(element);
    this.dataSource.updateCell(element, field, value, rowId ?? rowIdentity);
    if (rowId == null) this.rowIdentityMap.set(this.dataSource.resolveRow(element), String(rowIdentity));
    this.details.record(element, column, previousValue, value);
    if (!['comment', 'details'].includes(column.type) || !this.details.ownsComments(element)) this.queuePersistChange({
      rowId,
      rowIdentity,
      field,
      value,
      column,
      rowSnapshot,
      rowRef: element,
      parentRow: this.element(),
      previousValue
    });
    const payload: IGridItemChangePayload = {
      element: {
        ...element,
        [field]: value,
      },
      newValue: value,
      column: column
    };
    this.itemChanged.emit(payload);
  }

  resolveStatusDisplay(value: any, column: IGridColumn): {guid?: string; text?: string; style?: string} | null {
    const resolved = resolveStatusDisplayCached(value, column, null);
    return resolved ?? null;
  }

  resolveStatusColor(status: any): string { return resolveStatusBackgroundColor(status); }

  resolveSelectDisplay(value: any, column: IGridColumn): any | null {
    const resolved = resolveSelectDisplayCached(value, column);
    if (resolved == null || resolved === '' || resolved === '-') return null;
    return resolved;
  }

  resolveSelectText(value: any, column: IGridColumn): string {
    if (value == null || value === '' || value === '-') return '-';
    if (typeof value === 'object') {
      const opts = column?.options ?? {};
      const labelField = (opts.labelField ?? opts.fieldText ?? opts.labelKey ?? 'text').toString();
      return (value as any)?.[labelField] ?? (value as any)?.text ?? (value as any)?.name ?? (value as any)?.label ?? '-';
    }
    return String(value);
  }
  // Renamed for clarity, emits event
  handleStatusChange(newStatus: boolean, element: IGridRow, column: IGridColumn): void {
    const field = column?.field;
    if (!field) return;
    element = this.dataSource.resolveRow(element);

    const resolvedStatus = typeof newStatus === 'boolean'
      ? newStatus
      : !!element?.[field];

    const previousValue = element?.[field];
    if (gridCellValuesEqual(previousValue, resolvedStatus)) return;
    const rowSnapshot = {
      ...element,
      [field]: resolvedStatus,
    };

    const rowId = this.getRowId(element);
    const rowIdentity = this.resolveRowIdentity(element);
    this.dataSource.updateCell(element, field, resolvedStatus, rowId ?? rowIdentity);
    if (rowId == null) this.rowIdentityMap.set(this.dataSource.resolveRow(element), String(rowIdentity));
    this.details.record(element, column, previousValue, resolvedStatus);
    this.queuePersistChange({
      rowId,
      rowIdentity,
      field,
      value: resolvedStatus,
      column,
      rowSnapshot,
      rowRef: element,
      parentRow: this.element(),
      previousValue,
    });

    const payload: IGridStatusChangePayload = {
      element: this.dataSource.resolveRow(element),
      newStatus: resolvedStatus,
      column,
    };
    this.statusChanged.emit(payload);
  }

  protected readonly getFormattedAmount = getCurrencyFormatted;
  protected readonly parseNumeric = parseNumeric;

  private getElementId(): string | number | null {
    const el = this.element();
    return el?.guid ?? el?.id ?? null;
  }

  getRowId(row: IGridRow): string | number | null {
    if (!row) return null;
    const primaryKey = this.primaryKey;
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
    const config = this.resolvePersistConfig(args.column);
    const adapter = this.activeRemoteAdapter();
    if (!config && !adapter?.update) return;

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
            buffer(group$.pipe(debounce(() => timer(Math.max(0, this.persistDebounceMs))))),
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
    const config = this.resolvePersistConfig(change.column);
    const useAdapter = !config && !!this.activeRemoteAdapter()?.update;
    const args = this.buildPersistArgs(change);
    const method = config ? this.resolvePersistMethod(config) : 'patch';
    const mode = config ? this.resolveBatchMode(config) : 'cell';
    const endpoint = config ? this.resolvePersistEndpoint(args, config) : null;
    const groupKey = this.buildPersistGroupKey(change, mode, method, endpoint, useAdapter);

    return {
      ...change,
      meta: {
        mode,
        method,
        endpoint,
        config,
        useAdapter,
        groupKey,
      },
    };
  }

  private persistBatch(changes: GridPersistChangeWithMeta[]): Observable<GridPersistResult> {
    const collapsed = this.collapseChanges(changes);
    if (!collapsed.length) return of({type: 'noop', changes: []} as const);

    const meta = collapsed[collapsed.length - 1].meta;
    const config = meta.config;
    if (meta.useAdapter) {
      const adapter = this.activeRemoteAdapter();
      const last = collapsed[collapsed.length - 1];
      if (!adapter?.update || last.rowId == null) return of({type: 'noop', changes: collapsed} as const);
      const payload = Object.fromEntries(collapsed.map(change => [change.field, change.value]));
      return adapter.update(last.rowId, payload, this.resolveLatestRowSnapshot(last)).pipe(
        map(() => ({type: 'success', changes: collapsed} as const)),
        catchError(error => of({type: 'error', changes: collapsed, error} as const)),
      );
    }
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
    useAdapter: boolean,
  ): string {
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
      console.warn('[GridSubTable] Persist endpoint missing for batch', {rowId: args.rowId});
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
    const base = this.persistConfig;
    const opts: any = column?.options ?? {};
    const columnPersist: GridPersistConfig | null = (opts.persist ?? null) as GridPersistConfig | null;

    const hasConfig =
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
      opts.persistBatchMode != null;

    // Se não há configuração explícita, mas a coluna é editável, usamos defaults
    if (!hasConfig) {
      if (this.activeRemoteAdapter()?.update) return null;
      if (column?.editable && this.subEndpoint()?.trim()) {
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
      console.warn('[GridSubTable] Persist endpoint missing for change', {field: change.field, column: change.column});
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
    const endpointInput = config.endpoint ?? this.subEndpoint();
    const rawEndpoint =      typeof endpointInput === 'function' ? endpointInput(args) : endpointInput;
    const endpoint = (rawEndpoint ?? '').toString().trim();
    if (!endpoint) return null;

    const parts = endpoint.split('?');
    const base = parts[0];
    const query = parts.length > 1 ? parts.slice(1).join('?') : '';
    const method = this.resolvePersistMethod(config);
    const tokens = this.replaceEndpointTokens(base, args);
    if (tokens.missing) return null;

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
  ): {resolved: string; hasTokens: boolean; hasIdToken: boolean; missing: boolean} {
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
  ): {resolved: string; hasTokens: boolean; hasIdToken: boolean; missing: boolean} {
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
    const primaryKey = this.primaryKey;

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
    const primaryKey = this.primaryKey;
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
    const cols = this.renderColumns() ?? [];
    if (!cols.length) return {};

    let payload: IGridRow = {};
    const seen = new Set<string>();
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

  isInlineSelectEditor(column: IGridColumn | null | undefined): boolean {
    return isInlineEditor(column, ['select']);
  }

  isInlinePersonEditor(column: IGridColumn | null | undefined): boolean {
    return isInlineEditor(column, ['person']);
  }

  resolveSelectItems(column: IGridColumn): any[] {
    if (Array.isArray(column?.list)) return column.list as any[];
    const opts = column?.options ?? {};
    const data = opts.data ?? opts.items ?? opts.options;
    return Array.isArray(data) ? data : [];
  }

  resolvePersonItems(column: IGridColumn): any[] {
    return this.resolveSelectItems(column);
  }

  selectValueField(column: IGridColumn): string {
    const opts = column?.options ?? {};
    return (opts.valueField ?? opts.fieldValue ?? opts.valueKey ?? 'id').toString();
  }

  selectLabelField(column: IGridColumn): string {
    const opts = column?.options ?? {};
    return (opts.labelField ?? opts.fieldText ?? opts.labelKey ?? 'text').toString();
  }

  selectPlaceholder(column: IGridColumn): string {
    const opts = column?.options ?? {};
    return (opts.placeholder ?? 'Selecione...').toString();
  }

  selectAllowClear(column: IGridColumn): boolean {
    const opts = column?.options ?? {};
    return opts.allowClear !== false;
  }

  selectNotFoundMessage(column: IGridColumn): string {
    const opts = column?.options ?? {};
    return (opts.notFoundMessage ?? 'Nenhum resultado encontrado').toString();
  }

  selectStoreObject(column: IGridColumn): boolean {
    const opts = column?.options ?? {};
    return !!opts.storeObject || !!opts.storeItem;
  }

  personEndpoint(column: IGridColumn): string | null {
    const endpoint = (column?.options?.endpoint ?? column?.endpoint ?? '').toString().trim();
    if (endpoint) return endpoint;
    return this.resolveUrl(column);
  }

  personValueField(column: IGridColumn): string {
    const opts = column?.options ?? {};
    return (opts.valueField ?? opts.fieldValue ?? opts.valueKey ?? 'name').toString();
  }

  personLabelField(column: IGridColumn): string {
    const opts = column?.options ?? {};
    return (opts.labelField ?? opts.fieldText ?? opts.labelKey ?? 'name').toString();
  }

  personPlaceholder(column: IGridColumn): string {
    return this.selectPlaceholder(column);
  }

  personAllowClear(column: IGridColumn): boolean {
    return this.selectAllowClear(column);
  }

  personNotFoundMessage(column: IGridColumn): string {
    return this.selectNotFoundMessage(column);
  }

  personStoreObject(column: IGridColumn): boolean {
    return this.selectStoreObject(column);
  }

  personAutoWidth(column: IGridColumn): boolean {
    const opts = column?.options ?? {};
    return opts.autoWidth ?? true;
  }

  personDropdownWidth(column: IGridColumn): string | number | null {
    return this.getPersonSizeOption(column, 'dropdownWidth');
  }

  personDropdownMinWidth(column: IGridColumn): string | number | null {
    return this.getPersonSizeOption(column, 'dropdownMinWidth');
  }

  personDropdownMaxWidth(column: IGridColumn): string | number | null {
    return this.getPersonSizeOption(column, 'dropdownMaxWidth');
  }

  alignment(col: IGridColumn): 'left' | 'center' | 'right' {
    if (!col) return 'left';
    const classes = col.class || '';
    if (classes.includes('ngt-text-center') || classes.includes('text-align-center')) return 'center';
    if (classes.includes('ngt-text-end') || classes.includes('text-right') || classes.includes('text-align-right')) return 'right';
    return 'left';
  }

  resolvePersonLabel(value: any, column: IGridColumn): string {
    if (value == null || value === '' || value === '-') return '-';
    const item = this.resolvePersonItem(value, column);
    if (item && typeof item === 'object') {
      const opts = column?.options ?? {};
      const labelField = (opts.labelField ?? opts.fieldText ?? opts.labelKey ?? 'name').toString();
      return (item as any)?.[labelField] ?? (item as any)?.text ?? (item as any)?.name ?? (item as any)?.label ?? '-';
    }
    return String(value);
  }

  private resolvePersonItem(value: any, column: IGridColumn): any | null {
    if (value && typeof value === 'object') return value;
    if (value == null || value === '' || value === '-') return null;

    const list = Array.isArray(column?.list) ? (column.list as any[]) : null;
    if (!list) return null;

    const valueField = this.personValueField(column);
    const token = String(value);

    for (const item of list) {
      if (item == null) continue;
      const key = typeof item === 'object' ? (item as any)?.[valueField] : item;
      if (key != null && String(key) === token) return item;
    }

    return null;
  }

  private getPersonSizeOption(
    column: IGridColumn,
    key: 'dropdownWidth' | 'dropdownMinWidth' | 'dropdownMaxWidth',
  ): string | number | null {
    const value = column?.options?.[key];
    if (value == null || value === '') return null;
    return value as string | number;
  }

  private preloadColumnLists(): void {
    const cols = this.renderColumns() ?? [];
    for (const column of cols) {
      this.preloadColumnList(column);
    }
  }

  private preloadColumnList(column: IGridColumn): void {
    const opts = column?.options ?? {};
    const inlineData = opts.data ?? opts.items ?? opts.options;
    if (Array.isArray(inlineData)) {
      column.list = inlineData;
      return;
    }

    // Selects: column.list is expected to be an array
    if (column.type === 'select' && Array.isArray(column.list)) {
      return;
    }

    // Status: column.list is expected to be an object containing `status: []`
    if (column.type === 'status' && column.list && Array.isArray((column.list as any)?.status)) {
      const existingUrl = this.resolveUrl(column);
      if (existingUrl) this.statusCatalog.set(existingUrl, column.list as any);
      return;
    }

    const catalog = this.resolveCatalogSource(column);
    const url = catalog?.endpoint ?? this.resolveUrl(column);
    if (!url) return;
    if (this.loadedUrls.has(url)) return;
    this.loadedUrls.add(url);

    if (catalog) {
      this.catalogService
        .get<any>(catalog, {fallback: column.type === 'status' ? null : []})
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe((data) => {
          if (data == null) return;
          column.list = data;
          const writeEndpoint = catalog.writeEndpoint ?? catalog.endpoint;
          column.options = {
            ...(column.options ?? {}),
            endpoint: writeEndpoint,
            catalogHeaders: catalog.headers,
            catalogEndpointResolved: true,
            catalogSourceResolved: catalog,
            catalogWriteMethod: catalog.writeMethod ?? 'patch',
          };
          if (column.type === 'status') this.statusCatalog.set(writeEndpoint, data);
          this.columnListVersion.update(value => value + 1);
          this.cdr.markForCheck();
        });
      return;
    }

    if (column.type === 'status') {
      this.statusCatalog
        .get(url)
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe((data) => {
          if (!data) return;
          column.list = data as any;
          this.columnListVersion.update((v) => v + 1);
          this.cdr.markForCheck();
        });
      return;
    }

    this.listCatalog
      .get<any>(url, {fallback: []})
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((data) => {
        column.list = data ?? [];
        this.columnListVersion.update((v) => v + 1);
        this.cdr.markForCheck();
      });
  }

  private resolveCatalogSource(column: IGridColumn): GridCatalogSource | null {
    const configured = column?.options?.catalog;
    const source = typeof configured === 'string'
      ? this.catalogs()?.[configured]
      : configured && typeof configured === 'object' ? configured as GridCatalogSource : null;
    if (!source?.endpoint) return null;
    const guid = String(column?.options?.guid ?? '');
    const replace = (value: string | undefined) => value
      ? String(value).replace(':guid', encodeURIComponent(guid)).replace(':listId', encodeURIComponent(String(source.listId ?? ''))).replace(':id', encodeURIComponent(String(source.listId ?? guid)))
      : undefined;
    return {...source, endpoint: replace(source.endpoint)!, writeEndpoint: replace(source.writeEndpoint)};
  }

  private resolveUrl(column: IGridColumn): string | null {
    const endpoint = (column?.options?.endpoint ?? column?.endpoint ?? '').toString().trim();
    if (!endpoint) return null;

    const guid = (column?.options?.guid ?? '').toString();

    if (/^https?:\/\//i.test(endpoint)) {
      return endpoint.includes(':guid') ? endpoint.replace(':guid', guid) : endpoint;
    }
    if (endpoint.startsWith('/')) {
      return endpoint.includes(':guid') ? endpoint.replace(':guid', guid) : endpoint;
    }
    if (endpoint.includes(':guid')) {
      return `${environment.api}/${endpoint.replace(':guid', guid)}`;
    }
    return `${environment.api}/${endpoint}`;
  }

  private updateScrollHints(el: HTMLElement): void {
    if (!el) return;
    const max = Math.max(0, el.scrollWidth - el.clientWidth);
    if (max <= 1) {
      this.canScrollRight.set(false);
      return;
    }

    const left = Math.max(0, el.scrollLeft);
    this.canScrollRight.set(left < max - 1);
  }
}
