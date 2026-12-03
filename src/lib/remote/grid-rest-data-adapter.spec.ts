import {TestBed} from '@angular/core/testing';
import {HttpClient, provideHttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {GridRestDataAdapter} from './grid-rest-data-adapter';

describe('GridRestDataAdapter', () => {
  let http: HttpClient;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({providers: [provideHttpClient(), provideHttpClientTesting()]});
    http = TestBed.inject(HttpClient);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpMock.verify());

  it('loads JSON Server pages with headers and X-Total-Count', () => {
    const adapter = new GridRestDataAdapter(http, {
      endpoint: '/courses', dialect: 'json-server', headers: () => ({'X-Tenant': 'academic'}),
    });
    let result: any;
    adapter.load({page: 2, pageSize: 10, filter: 'ads', sort: {field: 'name', direction: 'desc'}}).subscribe(value => result = value);
    const request = httpMock.expectOne(req => req.url === '/courses');
    expect(request.request.params.get('_page')).toBe('2');
    expect(request.request.params.get('_limit')).toBe('10');
    expect(request.request.params.get('_sort')).toBe('name');
    expect(request.request.params.get('_order')).toBe('desc');
    expect(request.request.params.get('q')).toBe('ads');
    expect(request.request.headers.get('X-Tenant')).toBe('academic');
    request.flush([{id: '1', name: 'ADS'}], {headers: {'X-Total-Count': '100'}});
    expect(result).toEqual({items: [{id: '1', name: 'ADS'}], totalItems: 100});
  });

  it('uses REST PATCH, POST and DELETE conventions', () => {
    const adapter = new GridRestDataAdapter(http, {endpoint: '/courses'});
    adapter.update('10', {status: 'active'}).subscribe();
    const patch = httpMock.expectOne('/courses/10');
    expect(patch.request.method).toBe('PATCH');
    expect(patch.request.body).toEqual({status: 'active'});
    patch.flush({id: '10', status: 'active'});
    adapter.create({name: 'Novo'}).subscribe();
    const post = httpMock.expectOne('/courses');
    expect(post.request.method).toBe('POST');
    post.flush({id: '11', name: 'Novo'});
    adapter.delete('11').subscribe();
    const remove = httpMock.expectOne('/courses/11');
    expect(remove.request.method).toBe('DELETE');
    remove.flush(null);
  });

  it('maps JSON Server v1 pagination envelopes', () => {
    const adapter = new GridRestDataAdapter(http, {endpoint: '/courses', dialect: 'json-server-v1'});
    let result: any;
    adapter.load({page: 1, pageSize: 20, filter: '', sort: null}).subscribe(value => result = value);
    const request = httpMock.expectOne(req => req.url === '/courses');
    expect(request.request.params.get('_per_page')).toBe('20');
    request.flush({first: 1, prev: null, next: 2, last: 5, pages: 5, items: 100, data: [{id: '1'}]});
    expect(result).toEqual({items: [{id: '1'}], totalItems: 100});
  });
});
