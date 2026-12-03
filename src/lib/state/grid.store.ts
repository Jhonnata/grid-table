import {computed, inject, DestroyRef, Signal} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {patchState, signalStore, withComputed, withMethods, withState} from '@ngrx/signals';
import {map, Subscription, take} from 'rxjs';
import {SortDirection} from '../../sort/sort';
import {IGridColumn, IGridRow} from '../interfaces/grid-interfaces';
import {errorToText, normalizeApiError} from '../../shared-core/utilities/api-error';
import {GridQueryParams} from './grid.events';
import {GridDataSourceMode, GridServerResponsePaths} from '../grid-table.datasource';

import {gridCellValuesEqual} from '../utils/grid-cell-value';
import {resolveGridColumnValue} from '../utils/grid-column-value';
import {GridDataAdapter, GridPage, GridQuery} from '../remote/grid-remote.types';

export interface GridTablePaginationState {
  page: number;
  itemsPerPage: number;
  totalItems: number;
}

export interface GridTableState {
  mode: GridDataSourceMode;
  data: IGridRow[];
  filteredData: IGridRow[];
  renderedData: IGridRow[];
  loading: boolean;
  error: string | null;
  filter: string;
  sort: {column: string; direction: SortDirection};
  endpoint: string;
  params: GridQueryParams | (() => GridQueryParams) | null;
  pagination: GridTablePaginationState;
  columns: IGridColumn[];
  visibleColumnDefs: string[];
  primaryKey: string;
  serverResponsePaths: GridServerResponsePaths;
  adapter: GridDataAdapter<IGridRow> | null;
  editedRowIds: string[];
}

export interface GridTableStoreConfig {
  mode?: GridDataSourceMode;
  endpoint?: string;
  params?: GridQueryParams | (() => GridQueryParams) | null;
  columns?: IGridColumn[];
  visibleColumnDefs?: string[];
  primaryKey?: string;
  serverResponsePaths?: GridServerResponsePaths | null;
  adapter?: GridDataAdapter<IGridRow> | null;
  itemsPerPage?: number;
  page?: number;
}

export interface GridTableStoreContract {
  mode: Signal<GridDataSourceMode>;
  data: Signal<IGridRow[]>;
  filteredData: Signal<IGridRow[]>;
  renderedData: Signal<IGridRow[]>;
  loading: Signal<boolean>;
  error: Signal<string | null>;
  filter: Signal<string>;
  sort: Signal<{column: string; direction: SortDirection}>;
  endpoint: Signal<string>;
  params: Signal<GridQueryParams | (() => GridQueryParams) | null>;
  pagination: Signal<GridTablePaginationState>;
  columns: Signal<IGridColumn[]>;
  visibleColumnDefs: Signal<string[]>;
  visibleColumns: Signal<IGridColumn[]>;
  isServerMode: Signal<boolean>;
  primaryKey: Signal<string>;
  serverResponsePaths: Signal<GridServerResponsePaths>;
  adapter: Signal<GridDataAdapter<IGridRow> | null>;
  editedRowIds: Signal<string[]>;
  configure(config: GridTableStoreConfig): void;
  setColumns(columns: IGridColumn[]): void;
  setVisibleColumns(columnDefs: string[]): void;
  toggleColumn(columnDef: string): void;
  replaceData(data: IGridRow[], totalItems?: number): void;
  setFilter(filter: string): void;
  setSort(column: string, direction: SortDirection): void;
  setPagination(page: number, itemsPerPage: number): void;
  setEndpoint(endpoint: string): void;
  setParams(params: GridQueryParams | (() => GridQueryParams) | null): void;
  setServerResponsePaths(paths: GridServerResponsePaths | null): void;
  reload(): void;
  loadData(payload?: {endpoint?: string; params?: GridQueryParams | (() => GridQueryParams) | null}): void;
  patchRow(rowId: string | number, patch: Partial<IGridRow>): boolean;
  patchCell(rowId: string | number, field: string, value: any): boolean;
  patchRowByReference(row: IGridRow, patch: Partial<IGridRow>, rowIdentity?: string | number): boolean;
  isRowEdited(rowId: string | number): boolean;
  clearEditedRows(rowIds?: Array<string | number>): void;
}

const initialState: GridTableState = {
  mode: 'client',
  data: [],
  filteredData: [],
  renderedData: [],
  loading: false,
  error: null,
  filter: '',
  sort: {column: '', direction: ''},
  endpoint: '',
  params: null,
  pagination: {page: 1, itemsPerPage: 5, totalItems: 0},
  columns: [],
  visibleColumnDefs: [],
  primaryKey: 'id',
  serverResponsePaths: {itemsPath: 'items', totalPath: 'totalItems'},
  adapter: null,
  editedRowIds: [],
};

export const GridTableStore = signalStore(
  withState(initialState),
  withComputed((store) => ({
    isServerMode: computed(() => store.mode() === 'server'),
    visibleColumns: computed(() => {
      const columns = store.columns();
      const visibleDefs = new Set(store.visibleColumnDefs());
      return columns.filter((column) => visibleDefs.has(column.columnDef));
    }),
  })),
  withMethods((store, http = inject(HttpClient), destroyRef = inject(DestroyRef)) => {
    let activeLoad = Subscription.EMPTY;
    destroyRef.onDestroy(() => activeLoad.unsubscribe());

    const syncClientData = (data: IGridRow[]): void => {
      data = normalizeRows(data, store.data(), store.primaryKey());
      const next = rebuildClientCollections({
        ...readState(store as unknown as GridTableStoreContract),
        data,
        pagination: {
          ...store.pagination(),
          totalItems: data.length,
        },
      });
      patchState(store, next);
    };

    const syncServerData = (data: IGridRow[], totalItems: number): void => {
      data = normalizeRows(data, store.data(), store.primaryKey());
      const p = store.pagination();
      let renderedData = data;
      if (data.length > p.itemsPerPage) {
        renderedData = paginate(data, p.page, p.itemsPerPage);
      }

      patchState(store, {
        data,
        filteredData: data,
        renderedData,
        loading: false,
        error: null,
        pagination: {
          ...p,
          totalItems,
        },
      });
    };

    const loadServerData = (endpointOverride?: string, paramsOverride?: GridQueryParams | (() => GridQueryParams) | null): void => {
      const endpoint = (endpointOverride ?? store.endpoint()).trim();
      if (!endpoint) {
        patchState(store, {loading: false, error: 'No endpoint provided'});
        return;
      }

      if (paramsOverride !== undefined) {
        patchState(store, {params: paramsOverride});
      }
      if (endpoint !== store.endpoint()) {
        patchState(store, {endpoint});
      }

      activeLoad.unsubscribe();
      patchState(store, {loading: true, error: null});

      const state = readState(store as unknown as GridTableStoreContract);
      const resolvedParams = resolveParams(state.params);
      const requestParams = buildRequestParams(state, resolvedParams);

      const query: GridQuery = {
        page: state.pagination.page,
        pageSize: state.pagination.itemsPerPage,
        filter: state.filter,
        sort: state.sort.column && state.sort.direction
          ? {field: state.sort.column, direction: state.sort.direction as 'asc' | 'desc'}
          : null,
        params: resolvedParams as Record<string, string | number | boolean>,
      };
      const request$ = state.adapter
        ? state.adapter.load(query)
        : http.get<any>(endpoint, {params: requestParams}).pipe(
          map(response => {
            const normalized = normalizeGridResponse(response, state.serverResponsePaths);
            return {items: normalized.data, totalItems: normalized.totalItems} as GridPage<IGridRow>;
          }),
        );

      activeLoad = request$
        .pipe(take(1))
        .subscribe({
          next: (page) => {
            syncServerData(page.items, page.totalItems);
          },
          error: (error: unknown) => {
            patchState(store, {
              loading: false,
              error: errorToText(normalizeApiError(error, 'Erro ao carregar dados')),
            });
          },
        });
    };

    return {
      configure(config: GridTableStoreConfig): void {
        const nextMode = config.mode ?? store.mode();
        if (nextMode === 'client' && store.isServerMode()) {
          activeLoad.unsubscribe();
          patchState(store, {loading: false, error: null});
        }
        const nextColumns = config.columns ? normalizeColumns(config.columns) : store.columns();
        const nextVisible = normalizeVisibleColumnDefs(nextColumns,
          config.visibleColumnDefs ?? withAddedColumns(store.columns(), nextColumns, store.visibleColumnDefs()));
        const nextPage = Math.max(1, config.page ?? store.pagination().page);
        const nextItemsPerPage = Math.max(1, config.itemsPerPage ?? store.pagination().itemsPerPage);

        patchState(store, {
          mode: nextMode,
          endpoint: config.endpoint?.trim() ?? store.endpoint(),
          params: config.params !== undefined ? config.params : store.params(),
          columns: nextColumns,
          visibleColumnDefs: nextVisible,
          primaryKey: (config.primaryKey ?? store.primaryKey()).trim() || 'id',
          serverResponsePaths: {
            itemsPath: 'items',
            totalPath: 'totalItems',
            ...(config.serverResponsePaths ?? store.serverResponsePaths()),
          },
          adapter: config.adapter !== undefined ? config.adapter : store.adapter(),
          pagination: {
            ...store.pagination(),
            page: nextPage,
            itemsPerPage: nextItemsPerPage,
          },
        });

        if (nextMode === 'client') {
          patchState(store, rebuildClientCollections(readState(store as unknown as GridTableStoreContract)));
        }
      },

      setColumns(columns: IGridColumn[]): void {
        const normalized = normalizeColumns(columns);
        patchState(store, {
          columns: normalized,
          visibleColumnDefs: normalizeVisibleColumnDefs(normalized, withAddedColumns(store.columns(), normalized, store.visibleColumnDefs())),
        });
      },

      setVisibleColumns(columnDefs: string[]): void {
        patchState(store, {
          visibleColumnDefs: normalizeVisibleColumnDefs(store.columns(), columnDefs),
        });
      },

      toggleColumn(columnDef: string): void {
        const current = new Set(store.visibleColumnDefs());
        if (current.has(columnDef)) {
          current.delete(columnDef);
        } else {
          current.add(columnDef);
        }
        patchState(store, {
          visibleColumnDefs: normalizeVisibleColumnDefs(store.columns(), Array.from(current)),
        });
      },

      replaceData(data: IGridRow[], totalItems?: number): void {
        const safe = normalizeRows(data);
        if (store.isServerMode()) {
          syncServerData(safe, totalItems ?? safe.length);
          return;
        }
        syncClientData(safe);
      },

      setFilter(filter: string): void {
        patchState(store, {
          filter: (filter ?? '').trim().toLowerCase(),
          pagination: {
            ...store.pagination(),
            page: 1,
          },
        });
        if (!store.isServerMode()) {
          patchState(store, rebuildClientCollections(readState(store as unknown as GridTableStoreContract)));
        }
      },

      setSort(column: string, direction: SortDirection): void {
        patchState(store, {
          sort: {
            column: column ?? '',
            direction: direction ?? '',
          },
        });
        if (!store.isServerMode()) {
          patchState(store, rebuildClientCollections(readState(store as unknown as GridTableStoreContract)));
        }
      },

      setPagination(page: number, itemsPerPage: number): void {
        const size = Math.max(1, itemsPerPage);
        const nextPage = store.isServerMode() ? Math.max(1, page) : normalizePage(page, size, store.filteredData().length);
        patchState(store, {
          pagination: {
            ...store.pagination(),
            page: nextPage,
            itemsPerPage: size,
          },
        });
        if (!store.isServerMode()) {
          patchState(store, {renderedData: paginate(store.filteredData(), nextPage, size)});
        }
      },

      setEndpoint(endpoint: string): void {
        patchState(store, {endpoint: (endpoint ?? '').trim()});
      },

      setParams(params: GridQueryParams | (() => GridQueryParams) | null): void {
        patchState(store, {params});
      },

      setServerResponsePaths(paths: GridServerResponsePaths | null): void {
        patchState(store, {
          serverResponsePaths: {
            itemsPath: 'items',
            totalPath: 'totalItems',
            ...(paths ?? {}),
          },
        });
      },

      reload(): void {
        if (store.isServerMode()) {
          loadServerData();
          return;
        }
        patchState(store, rebuildClientCollections(readState(store as unknown as GridTableStoreContract)));
      },

      patchRow(rowId: string | number, patch: Partial<IGridRow>): boolean {
        const nextData = applyPatchToRows(store.data(), rowId, patch, store.primaryKey());
        if (!nextData.changed) return false;

        const editedRowIds = addEditedRowId(store.editedRowIds(), rowId);

        if (store.isServerMode()) {
          patchState(store, {
            data: nextData.rows,
            filteredData: applyPatchToRows(store.filteredData(), rowId, patch, store.primaryKey()).rows,
            renderedData: applyPatchToRows(store.renderedData(), rowId, patch, store.primaryKey()).rows,
            editedRowIds,
          });
          return true;
        }

        syncClientData(nextData.rows);
        patchState(store, {editedRowIds});
        return true;
      },

      patchCell(rowId: string | number, field: string, value: any): boolean {
        return this.patchRow(rowId, {[field]: value} as Partial<IGridRow>);
      },

      patchRowByReference(row: IGridRow, patch: Partial<IGridRow>, rowIdentity?: string | number): boolean {
        if (!store.data().includes(row) || Object.keys(patch).every(key => gridCellValuesEqual(row[key], patch[key]))) return false;
        const updated = {...row, ...patch};
        const replace = (rows: IGridRow[]) => rows.map(item => item === row ? updated : item);
        if (store.isServerMode()) {
          patchState(store, {data: replace(store.data()), filteredData: replace(store.filteredData()), renderedData: replace(store.renderedData())});
        } else {
          syncClientData(replace(store.data()));
        }
        const rowId = readRowId(updated, store.primaryKey()) ?? rowIdentity;
        if (rowId != null) patchState(store, {editedRowIds: addEditedRowId(store.editedRowIds(), rowId)});
        return true;
      },

      isRowEdited(rowId: string | number): boolean {
        return store.editedRowIds().includes(String(rowId));
      },

      clearEditedRows(rowIds?: Array<string | number>): void {
        if (!rowIds?.length) {
          patchState(store, {editedRowIds: []});
          return;
        }
        const removed = new Set(rowIds.map(String));
        patchState(store, {editedRowIds: store.editedRowIds().filter(id => !removed.has(id))});
      },

      loadData(payload: {endpoint?: string; params?: GridQueryParams | (() => GridQueryParams) | null} = {}): void {
        patchState(store, {mode: 'server'});
        loadServerData(payload.endpoint, payload.params);
      },
    };
  }),
);

function readState(store: GridTableStoreContract): GridTableState {
  return {
    mode: store.mode(),
    data: store.data(),
    filteredData: store.filteredData(),
    renderedData: store.renderedData(),
    loading: store.loading(),
    error: store.error(),
    filter: store.filter(),
    sort: store.sort(),
    endpoint: store.endpoint(),
    params: store.params(),
    pagination: store.pagination(),
    columns: store.columns(),
    visibleColumnDefs: store.visibleColumnDefs(),
    primaryKey: store.primaryKey(),
    serverResponsePaths: store.serverResponsePaths(),
    adapter: store.adapter(),
    editedRowIds: store.editedRowIds(),
  };
}

function normalizeColumns(columns: IGridColumn[]): IGridColumn[] {
  const seen = new Set<string>();
  const result: IGridColumn[] = [];
  for (const column of columns ?? []) {
    if (!column?.columnDef || seen.has(column.columnDef)) continue;
    seen.add(column.columnDef);
    result.push(column);
  }
  return result;
}

function normalizeVisibleColumnDefs(columns: IGridColumn[], columnDefs: string[]): string[] {
  const available = new Set((columns ?? []).map((column) => column.columnDef));
  const requested = (columnDefs ?? []).filter((columnDef) => available.has(columnDef));
  return requested.length ? requested : (columns ?? []).map((column) => column.columnDef);
}

/**
 * Columns that did not exist before (e.g. dynamic columns added after the first render) start visible,
 * placed after the nearest visible column declared before them. Columns the user hid stay hidden.
 */
function withAddedColumns(previous: IGridColumn[], next: IGridColumn[], visible: string[]): string[] {
  if (!previous?.length || !visible?.length) return visible;
  const known = new Set(previous.map((column) => column.columnDef));
  const result = [...visible];
  next.forEach((column, index) => {
    if (known.has(column.columnDef) || result.includes(column.columnDef)) return;
    const before = next.slice(0, index).reverse().find((candidate) => result.includes(candidate.columnDef));
    result.splice(before ? result.indexOf(before.columnDef) + 1 : 0, 0, column.columnDef);
  });
  return result;
}

function normalizeRows(rows: IGridRow[], previousRows?: IGridRow[], primaryKey = 'id'): IGridRow[] {
  if (previousRows === undefined) return rows ?? [];
  const previousById = new Map<string, IGridRow>();
  for (const row of previousRows ?? []) {
    const id = readRowId(row, primaryKey);
    if (id != null) previousById.set(String(id), row);
  }

  // Expansion is UI state. Preserve it when consumers rebuild their row objects
  // after an edit, while still respecting an explicit `open` value.
  return (rows ?? []).map(row => {
    if (row?.open != null) return row;
    const id = readRowId(row, primaryKey);
    const previous = id == null ? null : previousById.get(String(id));
    return {...row, open: previous?.open ?? false};
  });
}

function readRowId(row: IGridRow, primaryKey: string): string | number | null {
  if (!row) return null;
  const configured = primaryKey
    ? (Object.prototype.hasOwnProperty.call(row, primaryKey) ? row[primaryKey] : resolveValue(row, primaryKey))
    : null;
  return configured ?? row.guid ?? row.id ?? null;
}

function addEditedRowId(current: string[], rowId: string | number): string[] {
  const id = String(rowId);
  return current.includes(id) ? current : [...current, id];
}

function rebuildClientCollections(state: GridTableState): Partial<GridTableState> {
  const data = normalizeRows(state.data);
  const filtered = applyFilter(data, state.filter, state.columns);
  const sorted = applySort(filtered, state.sort.column, state.sort.direction, state.columns);
  const page = normalizePage(state.pagination.page, state.pagination.itemsPerPage, sorted.length);
  const rendered = paginate(sorted, page, state.pagination.itemsPerPage);

  return {
    data,
    filteredData: sorted,
    renderedData: rendered,
    loading: false,
    error: state.error,
    pagination: {
      ...state.pagination,
      page,
      totalItems: sorted.length,
    },
  };
}

function applyFilter(data: IGridRow[], filter: string, columns: IGridColumn[]): IGridRow[] {
  const normalized = (filter ?? '').trim().toLowerCase();
  if (!normalized) return data;
  const calculated = (columns ?? []).filter(column => typeof column.valueGetter === 'function');
  const activityFields = new Set(['activities', ...(columns ?? []).filter(column => column.type === 'comment').map(column => column.options?.activityField).filter(Boolean)]);
  for (const column of columns ?? []) activityFields.delete(column.field);
  return data.filter((item) => {
    if (JSON.stringify(item, (key, value) => activityFields.has(key) ? undefined : value).toLowerCase().includes(normalized)) return true;
    return calculated.some(column => String(resolveGridColumnValue(item, column) ?? '').toLowerCase().includes(normalized));
  });
}

function applySort(data: IGridRow[], column: string, direction: SortDirection, columns: IGridColumn[]): IGridRow[] {
  if (!column || !direction) return data;
  const definition = (columns ?? []).find(item => item.field === column || item.columnDef === column || item.sortField === column);

  return [...data].sort((a, b) => {
    const valueA = definition ? resolveGridColumnValue(a, definition) : resolveValue(a, column);
    const valueB = definition ? resolveGridColumnValue(b, definition) : resolveValue(b, column);
    const result = compareValues(valueA, valueB);
    return direction === 'desc' ? -result : result;
  });
}

function resolveValue(source: IGridRow, path: string): unknown {
  if (!path.includes('.')) return source?.[path];
  return path.split('.').reduce<any>((acc, part) => acc == null ? null : acc[part], source);
}

function compareValues(a: unknown, b: unknown): number {
  if (a == null && b == null) return 0;
  if (a == null) return -1;
  if (b == null) return 1;
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b), 'pt-BR', {numeric: true, sensitivity: 'base'});
}

function paginate(data: IGridRow[], page: number, itemsPerPage: number): IGridRow[] {
  const start = (page - 1) * itemsPerPage;
  return data.slice(start, start + itemsPerPage);
}

function normalizePage(page: number, itemsPerPage: number, totalItems: number): number {
  const safeItemsPerPage = Math.max(1, itemsPerPage);
  const totalPages = Math.max(1, Math.ceil(totalItems / safeItemsPerPage));
  return Math.min(Math.max(1, page), totalPages);
}

function resolveParams(params: GridQueryParams | (() => GridQueryParams) | null): GridQueryParams {
  if (typeof params === 'function') return params() ?? {};
  return params ?? {};
}

function buildRequestParams(state: GridTableState, extraParams: GridQueryParams): Record<string, string | number | boolean> {
  const params: Record<string, string | number | boolean> = {
    page: state.pagination.page,
    limit: state.pagination.itemsPerPage,
    ps: state.pagination.itemsPerPage,
    p: true,
  };

  if (state.filter) {
    params['filter'] = state.filter;
    params['search'] = state.filter;
  }

  if (state.sort.column && state.sort.direction) {
    const dirPrefix = state.sort.direction === 'desc' ? '-' : '';
    params['_sort'] = `${dirPrefix}${state.sort.column}`;
  }

  for (const [key, value] of Object.entries(extraParams ?? {})) {
    if (value == null || value === '') continue;
    params[key] = value;
  }

  return params;
}

function normalizeGridResponse(
  response: any,
  responsePaths: GridServerResponsePaths,
): {data: IGridRow[]; totalItems: number} {
  if (Array.isArray(response)) {
    return {
      data: normalizeRows(response),
      totalItems: response.length,
    };
  }

  const items = resolvePath(response, responsePaths.itemsPath ?? 'items');
  const data = Array.isArray(items)
    ? normalizeRows(items)
    : Array.isArray(response?.items)
      ? normalizeRows(response.items)
      : Array.isArray(response?.data)
        ? normalizeRows(response.data)
        : [];

  const total = Number(
    resolvePath(response, responsePaths.totalPath ?? 'totalItems') ??
    response?.totalItems ??
    response?.totalCount ??
    response?.total ??
    data.length,
  );

  return {
    data,
    totalItems: Number.isFinite(total) ? total : data.length,
  };
}

function resolvePath(source: any, path: string): any {
  if (!source || !path) return null;
  return path.split('.').reduce((acc, part) => acc == null ? null : acc[part], source);
}

function matchesRowId(row: IGridRow, rowId: string | number, primaryKey: string): boolean {
  if (!row || rowId == null) return false;
  const candidates: any[] = [];

  if (primaryKey) {
    if (Object.prototype.hasOwnProperty.call(row, primaryKey)) {
      candidates.push((row as any)[primaryKey]);
    } else if (primaryKey.includes('.')) {
      candidates.push(resolveValue(row, primaryKey));
    }
  }

  candidates.push(row.guid, row.id);
  return candidates.some((candidate) => candidate != null && `${candidate}` === `${rowId}`);
}

function applyPatchToRows(
  rows: IGridRow[],
  rowId: string | number,
  patch: Partial<IGridRow>,
  primaryKey: string,
): {rows: IGridRow[]; changed: boolean} {
  let changed = false;
  const nextRows = (rows ?? []).map((row) => {
    if (!matchesRowId(row, rowId, primaryKey)) return row;
    if (Object.keys(patch).every(key => gridCellValuesEqual(row[key], patch[key]))) return row;
    changed = true;
    return {
      ...row,
      ...patch,
    };
  });

  return {
    rows: nextRows,
    changed,
  };
}
