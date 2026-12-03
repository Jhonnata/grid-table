import {HttpClient, HttpHeaders, HttpParams, HttpResponse} from '@angular/common/http';
import {map, Observable} from 'rxjs';
import {IGridRow} from '../interfaces/grid-interfaces';
import {
  GridDataAdapter,
  GridPage,
  GridQuery,
  GridRemoteConfig,
  GridRemoteHeaders,
  GridRemoteOperation,
  GridRemoteRequestContext,
} from './grid-remote.types';

export class GridRestDataAdapter<T extends IGridRow = IGridRow> implements GridDataAdapter<T> {
  constructor(private readonly http: HttpClient, readonly config: GridRemoteConfig<T>) {}

  load(query: GridQuery): Observable<GridPage<T>> {
    const context: GridRemoteRequestContext<T> = {operation: 'load', endpoint: this.config.endpoint, query};
    return this.http.get<unknown>(this.config.endpoint, {
      observe: 'response',
      headers: this.resolveHeaders(context),
      params: this.buildQuery(query),
    }).pipe(map(response => this.mapPage(response)));
  }

  create(row: Partial<T>): Observable<T> {
    const endpoint = this.config.createEndpoint ?? this.config.endpoint;
    const context: GridRemoteRequestContext<T> = {operation: 'create', endpoint, row};
    return this.http.post<T>(endpoint, row, {headers: this.resolveHeaders(context)});
  }

  update(id: string | number, changes: Partial<T>, row?: T): Observable<T> {
    const endpoint = this.resolveItemEndpoint(this.config.updateEndpoint, id, row);
    const context: GridRemoteRequestContext<T> = {operation: 'update', endpoint, id, row, changes};
    const body = this.config.updateMethod === 'put' ? {...(row ?? {} as T), ...changes} : changes;
    return this.config.updateMethod === 'put'
      ? this.http.put<T>(endpoint, body, {headers: this.resolveHeaders(context)})
      : this.http.patch<T>(endpoint, body, {headers: this.resolveHeaders(context)});
  }

  delete(id: string | number, row?: T): Observable<void> {
    const endpoint = this.resolveItemEndpoint(this.config.deleteEndpoint, id, row);
    const context: GridRemoteRequestContext<T> = {operation: 'delete', endpoint, id, row};
    return this.http.delete<void>(endpoint, {headers: this.resolveHeaders(context)});
  }

  private buildQuery(query: GridQuery): HttpParams {
    const custom = this.config.queryBuilder?.(query);
    if (custom instanceof HttpParams) return custom;
    const params: Record<string, string | number | boolean> = custom ? {...custom} : {};
    if (!custom) {
      if (this.config.dialect === 'json-server') {
        params['_page'] = query.page;
        params['_limit'] = query.pageSize;
        if (query.filter) params['q'] = query.filter;
        if (query.sort) {
          params['_sort'] = query.sort.field;
          params['_order'] = query.sort.direction;
        }
      } else if (this.config.dialect === 'json-server-v1') {
        params['_page'] = query.page;
        params['_per_page'] = query.pageSize;
        if (query.filter) params['q'] = query.filter;
        if (query.sort) params['_sort'] = `${query.sort.direction === 'desc' ? '-' : ''}${query.sort.field}`;
      } else {
        params['page'] = query.page;
        params['limit'] = query.pageSize;
        if (query.filter) params['search'] = query.filter;
        if (query.sort) params['sort'] = `${query.sort.direction === 'desc' ? '-' : ''}${query.sort.field}`;
      }
    }
    Object.assign(params, typeof this.config.params === 'function' ? this.config.params() : this.config.params ?? {}, query.params ?? {});
    let result = new HttpParams();
    for (const [key, value] of Object.entries(params)) {
      if (value != null && value !== '') result = result.set(key, String(value));
    }
    return result;
  }

  private mapPage(response: HttpResponse<unknown>): GridPage<T> {
    if (this.config.response?.map) return this.config.response.map(response.body, response.headers);
    const body: any = response.body;
    const itemsPath = this.config.response?.itemsPath;
    const items = Array.isArray(body)
      ? body
      : this.readPath(body, itemsPath ?? 'items') ?? body?.data ?? [];
    const data = Array.isArray(items) ? items as T[] : Array.isArray(body?.data) ? body.data as T[] : [];
    const headerName = this.config.response?.totalHeader ?? 'X-Total-Count';
    const total = Number(
      response.headers.get(headerName) ??
      this.readPath(body, this.config.response?.totalPath ?? 'totalItems') ??
      body?.total ?? body?.totalCount ?? (typeof body?.items === 'number' ? body.items : null) ?? data.length,
    );
    return {items: data, totalItems: Number.isFinite(total) ? total : data.length};
  }

  private resolveHeaders(context: GridRemoteRequestContext<T>): HttpHeaders {
    const source = this.config.headers;
    const value = typeof source === 'function' ? source(context) : source;
    if (value instanceof HttpHeaders) return value;
    let headers = new HttpHeaders();
    for (const [key, item] of Object.entries(value ?? {} as GridRemoteHeaders)) {
      headers = headers.set(key, item as string | string[]);
    }
    return headers;
  }

  private resolveItemEndpoint(
    configured: GridRemoteConfig<T>['updateEndpoint'] | GridRemoteConfig<T>['deleteEndpoint'],
    id: string | number,
    row?: T,
  ): string {
    if (typeof configured === 'function') return configured(id, row);
    const base = configured ?? this.config.endpoint;
    if (base.includes(':id')) return base.replace(':id', encodeURIComponent(String(id)));
    return `${base.replace(/\/$/, '')}/${encodeURIComponent(String(id))}`;
  }

  private readPath(source: any, path: string): any {
    if (!source || !path) return null;
    return path.split('.').reduce((value, part) => value == null ? null : value[part], source);
  }
}
