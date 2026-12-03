import {DataSource} from '@angular/cdk/collections';
import {HttpClient} from '@angular/common/http';
import {Injector} from '@angular/core';
import {toObservable} from '@angular/core/rxjs-interop';
import {Observable, shareReplay, Subscription} from 'rxjs';
import {distinctUntilChanged, map} from 'rxjs/operators';
import {NiftyPaginationComponent, PageChangedEvent} from '../pagination/pagination.component';
import {NSort, NySort} from '../sort/sort';
import {IGridRow} from './interfaces/grid-interfaces';
import {GridTableStoreContract} from './state/grid.store';
import {GridDataAdapter, GridPage} from './remote/grid-remote.types';

export type GridDataSourceMode = 'client' | 'server';
export type GridServerArrayMode = 'auto' | 'paged' | 'full';

export type GridFilterPredicate = (row: IGridRow, filter: string) => boolean;
export type GridSortingDataAccessor = (row: IGridRow, sortHeaderId: string) => string | number | null;
export type GridSortData = (
  data: IGridRow[],
  sort: NSort,
  accessor: GridSortingDataAccessor,
) => IGridRow[];

export type GridServerQueryArgs = {
  endpoint: string;
  filterText: string;
  sortState: NSort | null;
  pageState: PageChangedEvent;
  page: number;
  itemsPerPage: number | null;
  sortField: string | null;
  additionalParams: Record<string, any>;
};

export type GridServerResponsePaths = {
  itemsPath?: string;
  totalPath?: string;
};

export type GridServerParamsBuilder = (args: GridServerQueryArgs) => Record<string, any>;
export type GridServerResponseMapper = unknown;

export interface GridDataSourceOptions {
  mode?: GridDataSourceMode;
  serverArrayMode?: GridServerArrayMode;
  resolveSortField?: (sortId: string) => string;
  serverDebounceMs?: number;
  reloadDebounceMs?: number;
  params?: Record<string, any> | (() => Record<string, any>) | null;
  filterPredicate?: GridFilterPredicate;
  sortingDataAccessor?: GridSortingDataAccessor;
  sortData?: GridSortData;
  serverParamsBuilder?: GridServerParamsBuilder;
  serverResponseMapper?: GridServerResponseMapper;
  serverResponsePaths?: GridServerResponsePaths | null;
  adapter?: GridDataAdapter<IGridRow> | null;
  store: GridTableStoreContract;
  injector: Injector;
}

export type GridDataSourceRuntimeOptions = Pick<
  GridDataSourceOptions,
  | 'params'
  | 'serverResponsePaths'
  | 'reloadDebounceMs'
  | 'serverDebounceMs'
  | 'resolveSortField'
  | 'adapter'
>;

export interface GridDataSourceBindings extends Partial<GridDataSourceRuntimeOptions> {
  initialPage?: GridPage<IGridRow> | null;
  paginator?: NiftyPaginationComponent;
  sort?: NySort;
  endpoint?: string;
  mode?: GridDataSourceMode;
  itemsPerPage?: number;
  page?: number;
}

export class GridDataSource extends DataSource<IGridRow> {
  readonly loading: Observable<boolean>;
  readonly error: Observable<string | null>;
  readonly store: GridTableStoreContract;

  private readonly injector: Injector;
  private controlsSubscription = new Subscription();
  private mode: GridDataSourceMode = 'client';
  private resolveSortField: (sortId: string) => string = (sortId) => sortId;

  private paginatorRef?: NiftyPaginationComponent;
  private sortRef?: NySort;
  private boundEndpoint = '';
  private boundParams: GridDataSourceOptions['params'] = null;
  private boundPaths: GridServerResponsePaths | null = null;
  private boundAdapter: GridDataAdapter<IGridRow> | null = null;
  private readonly updatedRows = new WeakMap<IGridRow, IGridRow>();

  constructor(
    initialData: IGridRow[] = [],
    paginator?: NiftyPaginationComponent,
    sort?: NySort,
    endpoint: string = '',
    _http?: HttpClient,
    options?: GridDataSourceOptions,
  ) {
    super();

    if (!options?.store || !options?.injector) {
      throw new Error('GridDataSource requires a GridTableStore and Injector.');
    }

    this.store = options.store;
    this.injector = options.injector;
    this.loading = toObservable(this.store.loading, {injector: this.injector});
    this.error = toObservable(this.store.error, {injector: this.injector});

    this.resolveSortField = options.resolveSortField ?? ((sortId) => sortId);
    this.mode = options.mode ?? (endpoint?.trim() ? 'server' : 'client');
    this.boundEndpoint = endpoint.trim();
    this.boundParams = options.params ?? null;
    this.boundPaths = options.serverResponsePaths ?? null;
    this.boundAdapter = options.adapter ?? null;
    this.paginatorRef = paginator;
    this.sortRef = sort;

    this.store.configure({
      mode: this.mode,
      endpoint,
      params: options.params ?? null,
      serverResponsePaths: options.serverResponsePaths ?? null,
      adapter: options.adapter ?? null,
      itemsPerPage: paginator?.itemsPerPage() ?? 5,
      page: paginator?.page() ?? 1,
    });

    if (this.mode === 'client') {
      this.store.replaceData(initialData);
    }

    this.rebindControls();
  }

  get endpoint(): string {
    return this.store.endpoint();
  }

  set endpoint(value: string) {
    const next = (value ?? '').trim();
    this.boundEndpoint = next;
    this.store.setEndpoint(next);
    const nextMode: GridDataSourceMode = next ? 'server' : 'client';
    if (nextMode !== this.mode) {
      this.mode = nextMode;
      this.store.configure({mode: nextMode});
    }
    if (this.mode === 'server' && next) {
      this.store.loadData({endpoint: next});
    }
  }

  get data(): IGridRow[] {
    return this.store.data();
  }

  set data(value: IGridRow[]) {
    this.store.replaceData(Array.isArray(value) ? value : []);
  }

  get filter(): string {
    return this.store.filter();
  }

  set filter(value: string) {
    const normalized = (value ?? '').trim().toLowerCase();
    if (normalized === this.store.filter()) return;
    this.store.setFilter(normalized);
    if (this.mode === 'server') {
      this.store.loadData();
    }
  }

  get paginator(): NiftyPaginationComponent | undefined {
    return this.paginatorRef;
  }

  set paginator(value: NiftyPaginationComponent | undefined) {
    this.paginatorRef = value;
    this.rebindControls();
  }

  get sort(): NySort | undefined {
    return this.sortRef;
  }

  set sort(value: NySort | undefined) {
    this.sortRef = value;
    this.rebindControls();
  }

  reload(): void {
    this.store.reload();
  }

  syncBindings(bindings: GridDataSourceBindings): void {
    const nextEndpoint = (bindings.endpoint ?? this.endpoint ?? '').trim();
    const nextMode = bindings.mode ?? (nextEndpoint ? 'server' : 'client');
    const nextPaginator = bindings.paginator ?? this.paginatorRef;
    const nextSort = bindings.sort ?? this.sortRef;

    const endpointChanged = nextEndpoint !== this.boundEndpoint;
    const modeChanged = nextMode !== this.mode;
    const paginatorChanged = nextPaginator !== this.paginatorRef;
    const sortChanged = nextSort !== this.sortRef;
    const paramsChanged = bindings.params !== undefined && bindings.params !== this.boundParams;
    const pathsChanged =
      bindings.serverResponsePaths !== undefined &&
      bindings.serverResponsePaths !== this.boundPaths;
    const adapterChanged = bindings.adapter !== undefined && bindings.adapter !== this.boundAdapter;

    if (bindings.resolveSortField) {
      this.resolveSortField = bindings.resolveSortField;
    }

    this.mode = nextMode;
    this.paginatorRef = nextPaginator;
    this.sortRef = nextSort;
    this.boundEndpoint = nextEndpoint;
    if (bindings.params !== undefined) this.boundParams = bindings.params;
    if (bindings.serverResponsePaths !== undefined) this.boundPaths = bindings.serverResponsePaths;
    if (bindings.adapter !== undefined) this.boundAdapter = bindings.adapter;

    this.store.configure({
      mode: nextMode,
      endpoint: nextEndpoint,
      params: bindings.params ?? this.store.params(),
      serverResponsePaths: bindings.serverResponsePaths ?? this.store.serverResponsePaths(),
      itemsPerPage: bindings.itemsPerPage ?? nextPaginator?.itemsPerPage() ?? this.store.pagination().itemsPerPage,
      page: bindings.page ?? nextPaginator?.page() ?? this.store.pagination().page,
      adapter: bindings.adapter !== undefined ? bindings.adapter : this.store.adapter(),
    });

    if (paginatorChanged || sortChanged) this.rebindControls(false);

    if (bindings.initialPage) {
      this.store.replaceData(bindings.initialPage.items, bindings.initialPage.totalItems);
    } else if (nextMode === 'server' && nextEndpoint && (endpointChanged || modeChanged || paginatorChanged || sortChanged || paramsChanged || pathsChanged || adapterChanged)) {
      this.store.loadData({endpoint: nextEndpoint});
    }
  }

  updateOptions(options: Partial<GridDataSourceRuntimeOptions>): void {
    if (!options) return;

    if (options.resolveSortField) {
      this.resolveSortField = options.resolveSortField;
    }

    this.store.configure({
      mode: this.mode,
      params: options.params ?? this.store.params(),
      serverResponsePaths: options.serverResponsePaths ?? this.store.serverResponsePaths(),
    });

    if (this.mode === 'server' && (options.params !== undefined || options.serverResponsePaths !== undefined)) {
      this.store.loadData();
    }
  }

  connect(): Observable<IGridRow[]> {
    return toObservable(this.store.renderedData, {injector: this.injector}).pipe(
      shareReplay({bufferSize: 1, refCount: true}),
    );
  }

  disconnect(): void {
    this.controlsSubscription.unsubscribe();
  }

  patchCell(
    rowId: string | number,
    field: string,
    value: any,
    _opts: {primaryKey?: string} = {},
  ): boolean {
    return this.store.patchCell(rowId, field, value);
  }

  patchRow(
    rowId: string | number,
    patch: Partial<IGridRow>,
    _opts: {primaryKey?: string} = {},
  ): boolean {
    return this.store.patchRow(rowId, patch);
  }

  updateCell(row: IGridRow, field: string, value: any, rowIdentity?: string | number): boolean {
    row = this.resolveRow(row);
    const index = this.store.data().indexOf(row);
    const key = this.store.primaryKey();
    const id = row?.[key] ?? key.split('.').reduce<any>((item, part) => item?.[part], row) ?? row?.guid ?? row?.id;
    const changed = id != null
      ? this.store.patchCell(id, field, value)
      : this.store.patchRowByReference(row, {[field]: value}, rowIdentity);
    if (changed && index >= 0) this.updatedRows.set(row, this.store.data()[index]);
    return changed;
  }

  resolveRow(row: IGridRow): IGridRow {
    const original = row;
    let replacement: IGridRow | undefined;
    while ((replacement = this.updatedRows.get(row))) row = replacement;
    if (original !== row) this.updatedRows.set(original, row);
    const key = this.store.primaryKey();
    const readId = (item: IGridRow) => item?.[key] ?? key.split('.').reduce<any>((value, part) => value?.[part], item) ?? item?.guid ?? item?.id;
    const id = readId(row);
    return id == null ? row : this.store.data().find(item => String(readId(item)) === String(id)) ?? row;
  }

  private rebindControls(triggerLoad = true): void {
    this.controlsSubscription.unsubscribe();
    this.controlsSubscription = new Subscription();

    const paginator = this.paginatorRef;
    const sort = this.sortRef;

    if (paginator) {
      const initialPage = {
        page: paginator.page(),
        itemsPerPage: paginator.itemsPerPage(),
      };
      this.store.setPagination(initialPage.page, initialPage.itemsPerPage);

      this.controlsSubscription.add(
        paginator.pageChanged
          .pipe(
            map((event) => ({
              page: Math.max(1, event.page || paginator.page() || 1),
              itemsPerPage: Math.max(1, event.itemsPerPage || paginator.itemsPerPage() || 1),
            })),
            distinctUntilChanged((a, b) => a.page === b.page && a.itemsPerPage === b.itemsPerPage),
          )
          .subscribe((event) => {
            const current = this.store.pagination();
            if (current.page === event.page && current.itemsPerPage === event.itemsPerPage) return;
            this.store.setPagination(event.page, event.itemsPerPage);
            if (this.mode === 'server') {
              this.store.loadData();
            }
          }),
      );
    }

    if (sort) {
      const initialSort: NSort = {active: sort.active ?? '', direction: sort.direction ?? ''};
      this.store.setSort(this.resolveSortField(initialSort.active), initialSort.direction);

      this.controlsSubscription.add(
        sort.sortChange
          .pipe(
            map((event) => ({
              active: event?.active ?? sort.active ?? '',
              direction: event?.direction ?? sort.direction ?? '',
            })),
            distinctUntilChanged((a, b) => a.active === b.active && a.direction === b.direction),
          )
          .subscribe((event) => {
            const current = this.store.sort();
            if (current.column === this.resolveSortField(event.active) && current.direction === event.direction) return;
            this.store.setSort(this.resolveSortField(event.active), event.direction);
            if (this.mode === 'server') {
              this.store.loadData();
            }
          }),
      );
    }

    if (triggerLoad && this.mode === 'server' && this.endpoint) {
      this.store.loadData();
    }
  }
}

