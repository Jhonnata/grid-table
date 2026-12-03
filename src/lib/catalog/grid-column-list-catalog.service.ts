import {HttpClient} from '@angular/common/http';
import {inject, Injectable} from '@angular/core';
import {BehaviorSubject, Observable, of, Subscription} from 'rxjs';
import {catchError, finalize, map, take} from 'rxjs/operators';

type CacheEntry<T> = {
  subject: BehaviorSubject<T | null>;
  loading: boolean;
  lastUpdatedAt: number | null;
  request?: Subscription;
};

@Injectable({providedIn: 'root'})
export class GridColumnListCatalogService {
  private readonly http = inject(HttpClient);
  private readonly cache = new Map<string, CacheEntry<any>>();

  get<T = any>(url: string, opts?: {refresh?: boolean; fallback?: T}): Observable<T | null> {
    const key = (url ?? '').toString().trim();
    if (!key) return of(opts?.fallback ?? null);

    const entry = this.ensureEntry<T>(key);
    if (opts?.refresh || entry.subject.value == null) {
      this.load<T>(key, entry, {force: !!opts?.refresh});
    }

    return entry.subject.asObservable().pipe(map((value) => (value == null ? opts?.fallback ?? null : value)));
  }

  refresh(url: string): void {
    const key = (url ?? '').toString().trim();
    if (!key) return;
    const entry = this.ensureEntry<any>(key);
    this.load<any>(key, entry, {force: true});
  }

  clear(): void {
    for (const entry of this.cache.values()) {
      entry.request?.unsubscribe();
      entry.subject.next(null);
      entry.subject.complete();
    }
    this.cache.clear();
  }

  set<T = any>(url: string, value: T): void {
    const key = (url ?? '').toString().trim();
    if (!key) return;
    const entry = this.ensureEntry<T>(key);
    entry.lastUpdatedAt = Date.now();
    entry.subject.next(value);
  }

  private ensureEntry<T>(key: string): CacheEntry<T> {
    const existing = this.cache.get(key);
    if (existing) return existing as CacheEntry<T>;
    const created: CacheEntry<T> = {
      subject: new BehaviorSubject<T | null>(null),
      loading: false,
      lastUpdatedAt: null,
    };
    this.cache.set(key, created);
    return created;
  }

  private load<T>(key: string, entry: CacheEntry<T>, opts?: {force?: boolean}): void {
    if (entry.loading) return;
    if (!opts?.force && entry.subject.value != null) return;

    entry.loading = true;
    entry.request = this.http
      .get<T>(key)
      .pipe(
        take(1),
        catchError((err) => {
          console.error('[GridColumnListCatalog] Failed to load list', {url: key, err});
          entry.subject.next(null);
          return of(null);
        }),
        finalize(() => {
          entry.loading = false;
        }),
      )
      .subscribe((data) => {
        if (data == null) return;
        entry.lastUpdatedAt = Date.now();
        entry.subject.next(data);
      });
  }
}

