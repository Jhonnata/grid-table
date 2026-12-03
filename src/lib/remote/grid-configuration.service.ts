import {HttpClient, HttpHeaders} from '@angular/common/http';
import {inject, Injectable} from '@angular/core';
import {catchError, map, Observable, of, tap} from 'rxjs';
import {
  GridBootstrapResponse,
  GridRemoteHeaders,
  GridRemoteHeadersSource,
  GridTableDefinition,
  GridTablePreferences,
} from './grid-remote.types';

@Injectable({providedIn: 'root'})
export class GridConfigurationService {
  private readonly http = inject(HttpClient);

  loadDefinition(endpoint: string, headers?: GridRemoteHeadersSource): Observable<GridTableDefinition> {
    return this.http.get<GridTableDefinition>(endpoint, {headers: this.headers(endpoint, headers)});
  }

  loadBootstrap(endpoint: string, headers?: GridRemoteHeadersSource): Observable<GridBootstrapResponse> {
    return this.http.get<GridBootstrapResponse>(endpoint, {headers: this.headers(endpoint, headers)});
  }

  private headers(endpoint: string, source?: GridRemoteHeadersSource): HttpHeaders {
    const raw = typeof source === 'function' ? source({operation: 'load', endpoint}) : source;
    if (raw instanceof HttpHeaders) return raw;
    let result = new HttpHeaders();
    for (const [key, value] of Object.entries(raw ?? {} as GridRemoteHeaders)) result = result.set(key, value as string | string[]);
    return result;
  }
}

@Injectable({providedIn: 'root'})
export class GridPreferencesService {
  private readonly http = inject(HttpClient);

  load(args: {
    endpoint?: string;
    headers?: GridRemoteHeadersSource;
    tableKey: string;
    userKey?: string;
    localFallback?: boolean;
  }): Observable<GridTablePreferences | null> {
    const fallback = () => args.localFallback === false ? null : this.readLocal(args.tableKey, args.userKey);
    if (!args.endpoint) return of(fallback());
    return this.http.get<GridTablePreferences>(args.endpoint, {headers: this.headers(args.endpoint, args.headers)}).pipe(
      catchError(() => of(fallback())),
    );
  }

  save(args: {
    endpoint?: string;
    headers?: GridRemoteHeadersSource;
    tableKey: string;
    userKey?: string;
    localFallback?: boolean;
    preferences: GridTablePreferences;
  }): Observable<GridTablePreferences> {
    const persistLocal = () => {
      if (args.localFallback !== false) this.writeLocal(args.tableKey, args.userKey, args.preferences);
      return args.preferences;
    };
    if (!args.endpoint) return of(persistLocal());
    return this.http.patch<GridTablePreferences>(args.endpoint, args.preferences, {headers: this.headers(args.endpoint, args.headers)}).pipe(
      tap(value => {
        if (args.localFallback !== false) this.writeLocal(args.tableKey, args.userKey, value ?? args.preferences);
      }),
      map(value => value ?? args.preferences),
      catchError(() => of(persistLocal())),
    );
  }

  private key(tableKey: string, userKey = 'anonymous'): string { return `ngt:preferences:${encodeURIComponent(userKey)}:${encodeURIComponent(tableKey)}`; }
  private readLocal(tableKey: string, userKey?: string): GridTablePreferences | null {
    try {
      const value = globalThis.localStorage?.getItem(this.key(tableKey, userKey));
      return value ? JSON.parse(value) : null;
    } catch { return null; }
  }
  private writeLocal(tableKey: string, userKey: string | undefined, value: GridTablePreferences): void {
    try { globalThis.localStorage?.setItem(this.key(tableKey, userKey), JSON.stringify(value)); } catch { /* optional fallback */ }
  }
  private headers(endpoint: string, source?: GridRemoteHeadersSource): HttpHeaders {
    const raw = typeof source === 'function' ? source({operation: 'load', endpoint}) : source;
    if (raw instanceof HttpHeaders) return raw;
    let result = new HttpHeaders();
    for (const [key, value] of Object.entries(raw ?? {} as GridRemoteHeaders)) result = result.set(key, value as string | string[]);
    return result;
  }
}
