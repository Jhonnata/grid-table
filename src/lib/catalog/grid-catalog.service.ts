import {HttpClient, HttpHeaders, HttpParams} from '@angular/common/http';
import {inject, Injectable} from '@angular/core';
import {BehaviorSubject, catchError, finalize, map, Observable, of, Subscription, take} from 'rxjs';
import {GridCatalogSource, GridRemoteHeaders} from '../remote/grid-remote.types';

type CatalogCacheEntry<T> = {
  subject: BehaviorSubject<T | null>;
  loading: boolean;
  loadedAt: number;
  request?: Subscription;
};

@Injectable({providedIn: 'root'})
export class GridCatalogService {
  private readonly http = inject(HttpClient);
  private readonly cache = new Map<string, CatalogCacheEntry<any>>();

  get<T>(source: GridCatalogSource<T>, options?: {refresh?: boolean; fallback?: T}): Observable<T | null> {
    if (!source?.endpoint) return of(options?.fallback ?? null);
    const headers = this.headers(source);
    const key = this.key(source, headers);
    const entry = this.ensure<T>(key);
    const ttl = Math.max(0, source.ttl ?? 0);
    const expired = ttl > 0 && Date.now() - entry.loadedAt >= ttl;
    if (options?.refresh || entry.subject.value == null || expired) this.load(source, entry, headers);
    return entry.subject.pipe(map(value => value ?? options?.fallback ?? null));
  }

  set<T>(source: GridCatalogSource<T>, value: T): void {
    const entry = this.ensure<T>(this.key(source, this.headers(source)));
    entry.loadedAt = Date.now();
    entry.subject.next(value);
  }

  refresh<T>(source: GridCatalogSource<T>): void {
    const headers = this.headers(source);
    this.load(source, this.ensure<T>(this.key(source, headers)), headers);
  }

  /** Call when the host changes authentication managed by an HTTP interceptor. */
  clear(): void {
    for (const entry of this.cache.values()) {
      entry.request?.unsubscribe();
      entry.subject.next(null);
      entry.subject.complete();
    }
    this.cache.clear();
  }

  private load<T>(source: GridCatalogSource<T>, entry: CatalogCacheEntry<T>, headers: HttpHeaders): void {
    if (entry.loading) return;
    entry.loading = true;
    entry.request = this.http.get<unknown>(source.endpoint, {headers, params: this.params(source)})
      .pipe(
        take(1),
        map(response => this.mapResponse(source, response)),
        catchError(error => {
          console.error('[GridCatalog] Failed to load catalog', {endpoint: source.endpoint, error});
          return of(null);
        }),
        finalize(() => entry.loading = false),
      )
      .subscribe(value => {
        if (value == null) return;
        entry.loadedAt = Date.now();
        entry.subject.next(value);
      });
  }

  private mapResponse<T>(source: GridCatalogSource<T>, response: unknown): T | null {
    if (source.mapResponse) return source.mapResponse(response);
    let value: any = source.itemsPath ? this.path(response, source.itemsPath) : response;
    if (source.listId != null) {
      const list = Array.isArray(value) ? value : Array.isArray(value?.items) ? value.items : [];
      const idField = source.idField ?? 'id';
      value = list.find((item: any) => String(item?.[idField] ?? item?.guid) === String(source.listId)) ?? null;
    }
    return value as T | null;
  }

  private headers(source: GridCatalogSource): HttpHeaders {
    const context: any = {operation: 'load', endpoint: source.endpoint};
    const raw = typeof source.headers === 'function' ? source.headers(context) : source.headers;
    if (raw instanceof HttpHeaders) return raw;
    let result = new HttpHeaders();
    for (const [key, value] of Object.entries(raw ?? {} as GridRemoteHeaders)) result = result.set(key, value as string | string[]);
    return result;
  }

  private params(source: GridCatalogSource): HttpParams {
    let result = new HttpParams();
    for (const [key, value] of Object.entries(source.params ?? {})) result = result.set(key, String(value));
    return result;
  }

  private key(source: GridCatalogSource, headers: HttpHeaders): string {
    // Explicit cache keys may share a resource, but must never cross credentials/tenants.
    const credentials = headers.keys().map(key => key.toLowerCase()).sort().map(key => [key, headers.getAll(key)]);
    return JSON.stringify([source.cacheKey ?? [source.endpoint, source.params ?? {}, source.itemsPath ?? '', source.listId ?? '', source.idField ?? ''], credentials]);
  }

  private ensure<T>(key: string): CatalogCacheEntry<T> {
    const existing = this.cache.get(key);
    if (existing) return existing as CatalogCacheEntry<T>;
    const created = {subject: new BehaviorSubject<T | null>(null), loading: false, loadedAt: 0};
    this.cache.set(key, created);
    return created;
  }

  private path(source: any, path: string): any {
    return path.split('.').reduce((value, part) => value == null ? null : value[part], source);
  }
}
