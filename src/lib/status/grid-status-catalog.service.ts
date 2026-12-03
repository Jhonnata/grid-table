import {HttpClient} from '@angular/common/http';
import {inject, Injectable} from '@angular/core';
import {BehaviorSubject, Observable, of, Subscription} from 'rxjs';
import {catchError, finalize, take} from 'rxjs/operators';
import {IStatus} from '../interfaces/grid-interfaces';

type StatusCacheEntry = {
  subject: BehaviorSubject<IStatus | null>;
  loading: boolean;
  lastUpdatedAt: number | null;
  request?: Subscription;
};

@Injectable({providedIn: 'root'})
export class GridStatusCatalogService {
  private readonly http = inject(HttpClient);
  private readonly cache = new Map<string, StatusCacheEntry>();

  get(url: string, opts?: {refresh?: boolean}): Observable<IStatus | null> {
    const key = (url ?? '').toString().trim();
    if (!key) return of(null);

    const entry = this.ensureEntry(key);
    if (opts?.refresh || entry.subject.value == null) {
      this.load(key, entry);
    }
    return entry.subject.asObservable();
  }

  refresh(url: string): void {
    const key = (url ?? '').toString().trim();
    if (!key) return;
    const entry = this.ensureEntry(key);
    this.load(key, entry, {force: true});
  }

  clear(): void {
    for (const entry of this.cache.values()) {
      entry.request?.unsubscribe();
      entry.subject.next(null);
      entry.subject.complete();
    }
    this.cache.clear();
  }

  set(url: string, value: IStatus): void {
    const key = (url ?? '').toString().trim();
    if (!key) return;
    const entry = this.ensureEntry(key);
    entry.lastUpdatedAt = Date.now();
    entry.subject.next(value);
  }

  private ensureEntry(key: string): StatusCacheEntry {
    const existing = this.cache.get(key);
    if (existing) return existing;
    const created: StatusCacheEntry = {
      subject: new BehaviorSubject<IStatus | null>(null),
      loading: false,
      lastUpdatedAt: null,
    };
    this.cache.set(key, created);
    return created;
  }

  private load(key: string, entry: StatusCacheEntry, opts?: {force?: boolean}): void {
    if (entry.loading) return;
    if (!opts?.force && entry.subject.value != null) return;

    entry.loading = true;
    entry.request = this.http
      .get<IStatus>(key)
      .pipe(
        take(1),
        catchError((err) => {
          console.error('[GridStatusCatalog] Failed to load status list', err);
          entry.subject.next({id: '', name: 'Erro ao carregar', status: []});
          return of(null);
        }),
        finalize(() => {
          entry.loading = false;
        }),
      )
      .subscribe((data) => {
        if (!data) return;
        entry.lastUpdatedAt = Date.now();
        entry.subject.next(data);
      });
  }
}


