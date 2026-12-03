import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {GridCatalogService} from './grid-catalog.service';

describe('GridCatalogService', () => {
  let service: GridCatalogService;
  let httpMock: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({providers: [provideHttpClient(), provideHttpClientTesting()]});
    service = TestBed.inject(GridCatalogService);
    httpMock = TestBed.inject(HttpTestingController);
  });
  afterEach(() => httpMock.verify());

  it('maps named lists, sends headers and shares the cached request', () => {
    const source = {endpoint: '/catalogs/status', itemsPath: 'data', listId: 'course', headers: {'X-Tenant': 'academic'}};
    const values: any[] = [];
    service.get<any>(source).subscribe(value => values.push(value));
    service.get<any>(source).subscribe(value => values.push(value));
    const request = httpMock.expectOne('/catalogs/status');
    expect(request.request.headers.get('X-Tenant')).toBe('academic');
    request.flush({data: [{id: 'course', status: [{value: 'ACTIVE'}]}, {id: 'class', status: []}]});
    expect(values.at(-1)?.id).toBe('course');
    httpMock.expectNone('/catalogs/status');
  });

  it('isolates cached catalogs across credentials even with the same explicit cache key', () => {
    const valuesA: any[] = [], valuesB: any[] = [];
    let token = 'Bearer user-a';
    const source = {endpoint: '/catalogs/private', cacheKey: 'people', headers: () => ({Authorization: token})};
    service.get(source).subscribe(value => valuesA.push(value));
    const first = httpMock.expectOne('/catalogs/private');
    expect(first.request.headers.get('Authorization')).toBe('Bearer user-a');
    first.flush([{id: 'private-a'}]);
    token = 'Bearer user-b';
    service.get(source).subscribe(value => valuesB.push(value));
    const second = httpMock.expectOne('/catalogs/private');
    expect(second.request.headers.get('Authorization')).toBe('Bearer user-b');
    expect(valuesB).not.toContainEqual([{id: 'private-a'}]);
    second.flush([{id: 'private-b'}]);
    expect(valuesA.at(-1)).toEqual([{id: 'private-a'}]);
    expect(valuesB.at(-1)).toEqual([{id: 'private-b'}]);
  });

  it('cancels pending requests and invalidates old values when the cache is cleared', () => {
    const values: any[] = [];
    service.get({endpoint: '/private'}).subscribe(value => values.push(value));
    const pending = httpMock.expectOne('/private');
    service.clear();
    expect(pending.cancelled).toBe(true);
    expect(values.at(-1)).toBeNull();
    service.get({endpoint: '/private'}).subscribe();
    httpMock.expectOne('/private').flush([]);
  });
});
