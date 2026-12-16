import {HttpHeaders, HttpParams} from '@angular/common/http';
import {Observable} from 'rxjs';
import {IGridColumn, IGridRow} from '../interfaces/grid-interfaces';

export type GridRemoteOperation = 'load' | 'create' | 'update' | 'delete';
export type GridTableAppearance = 'grid' | 'clean' | 'basic' | 'striped' | 'hover' | 'small' | 'borderless' | 'bordered' | 'soft' | 'card';
export type GridRemoteHeaders = Record<string, string | string[]> | HttpHeaders;

export interface GridQuery {
  page: number;
  pageSize: number;
  filter: string;
  sort?: {field: string; direction: 'asc' | 'desc'} | null;
  params?: Record<string, string | number | boolean>;
}

export interface GridPage<T extends IGridRow = IGridRow> {
  items: T[];
  totalItems: number;
}

export interface GridRemoteRequestContext<T extends IGridRow = IGridRow> {
  operation: GridRemoteOperation;
  endpoint: string;
  id?: string | number | null;
  query?: GridQuery;
  row?: T | Partial<T>;
  changes?: Partial<T>;
}

export type GridRemoteHeadersSource<T extends IGridRow = IGridRow> =
  | GridRemoteHeaders
  | ((context: GridRemoteRequestContext<T>) => GridRemoteHeaders);

export interface GridDataAdapter<T extends IGridRow = IGridRow> {
  load(query: GridQuery): Observable<GridPage<T>>;
  create?(row: Partial<T>): Observable<T>;
  update?(id: string | number, changes: Partial<T>, row?: T): Observable<T>;
  delete?(id: string | number, row?: T): Observable<void>;
}

export type GridRestDialect = 'rest' | 'json-server' | 'json-server-v1';

export interface GridRestResponseConfig<T extends IGridRow = IGridRow> {
  itemsPath?: string;
  totalPath?: string;
  totalHeader?: string;
  map?: (body: unknown, headers: HttpHeaders) => GridPage<T>;
}

export interface GridRemoteConfig<T extends IGridRow = IGridRow> {
  endpoint: string;
  idField?: string;
  headers?: GridRemoteHeadersSource<T>;
  dialect?: GridRestDialect;
  params?: Record<string, string | number | boolean> | (() => Record<string, string | number | boolean>);
  queryBuilder?: (query: GridQuery) => HttpParams | Record<string, string | number | boolean>;
  response?: GridRestResponseConfig<T>;
  updateMethod?: 'patch' | 'put';
  createEndpoint?: string;
  updateEndpoint?: string | ((id: string | number, row?: T) => string);
  deleteEndpoint?: string | ((id: string | number, row?: T) => string);
}

export interface GridCatalogSource<T = unknown> {
  endpoint: string;
  /** Endpoint usado para persistir o catálogo. Aceita :id e :listId. */
  writeEndpoint?: string;
  writeMethod?: 'patch' | 'put';
  headers?: GridRemoteHeadersSource;
  params?: Record<string, string | number | boolean>;
  itemsPath?: string;
  listId?: string | number;
  idField?: string;
  cacheKey?: string;
  ttl?: number;
  mapResponse?: (response: unknown) => T;
}

export interface GridRemoteTableSettings {
  theme?: string;
  appearance?: GridTableAppearance;
  density?: 'compact' | 'default' | 'comfortable';
  headerStyle?: 'default' | 'muted' | 'board';
  stripedRows?: boolean;
  hoverRows?: boolean;
  subtableConnectors?: boolean;
  pageSize?: number;
}

export interface GridTableDefinition {
  key: string;
  version?: number;
  table?: GridRemoteTableSettings;
  columns: IGridColumn[];
  subtable?: {
    field: string;
    columns: IGridColumn[];
    rowSelection?: boolean;
    comments?: boolean;
  };
  catalogs?: Record<string, GridCatalogSource>;
}

export interface GridTablePreferences {
  version?: number;
  columnOrder?: string[];
  visibleColumns?: string[];
  /** Columns that existed when the preferences were saved; columns added later start visible. */
  knownColumns?: string[];
  columnWidths?: Record<string, number>;
  sort?: {column: string; direction: 'asc' | 'desc' | ''};
  pageSize?: number;
  density?: 'compact' | 'default' | 'comfortable';
  theme?: string;
  appearance?: GridTableAppearance;
}

export interface GridBootstrapResponse<T extends IGridRow = IGridRow> {
  definition?: GridTableDefinition;
  settings?: GridRemoteTableSettings;
  preferences?: GridTablePreferences;
  catalogs?: Record<string, unknown>;
  page?: GridPage<T>;
}
