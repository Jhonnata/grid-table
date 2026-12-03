import {EventEmitter, Injector} from '@angular/core';
import {TestBed} from '@angular/core/testing';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {provideHttpClient} from '@angular/common/http';
import {of} from 'rxjs';
import {GridDataSource} from './grid-table.datasource';
import {GridTableStore} from './state/grid.store';
import {PageChangedEvent} from '../pagination/pagination.component';
import {NSort} from '../sort/sort';

describe('GridDataSource', () => {
  let store: InstanceType<typeof GridTableStore>;
  let injector: Injector;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        GridTableStore,
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });

    store = TestBed.inject(GridTableStore);
    injector = TestBed.inject(Injector);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  function createPaginator(page = 1, itemsPerPage = 2) {
    const pageChanged = new EventEmitter<PageChangedEvent>();
    return {
      pageChanged,
      initialized: of(void 0),
      page: () => page,
      itemsPerPage: () => itemsPerPage,
    } as any;
  }

  function createSort(active = '', direction: NSort['direction'] = '') {
    const sortChange = new EventEmitter<NSort>();
    return {
      sortChange,
      initialized: of(void 0),
      active,
      direction,
    } as any;
  }

  it('updates rows without ids immutably, including repeated changes from an open editor', () => {
    const source = new GridDataSource([{name: 'Sem ID', amount: 10}], undefined, undefined, '', undefined, {store, injector});
    const row = source.data[0];
    source.updateCell(row, 'amount', 20);
    source.updateCell(row, 'amount', 30);
    expect(source.data[0]['amount']).toBe(30);
    expect(row['amount']).toBe(10);
    expect(source.resolveRow(row)).toBe(source.data[0]);
    source.disconnect();
  });

  it('tracks the supplied stable identity when an edited row has no id field', () => {
    const source = new GridDataSource([{name: 'Sem ID', amount: 10}], undefined, undefined, '', undefined, {store, injector});
    const row = source.data[0];

    source.updateCell(row, 'amount', 20, 'group:course:class');

    expect(store.editedRowIds()).toEqual(['group:course:class']);
    expect(store.isRowEdited('group:course:class')).toBe(true);
    source.disconnect();
  });

  it('propagates client-side sort and pagination changes to the store', () => {
    const paginator = createPaginator(1, 2);
    const sort = createSort();
    const dataSource = new GridDataSource(
      [
        {id: '1', name: 'Bruno'},
        {id: '2', name: 'Ana'},
        {id: '3', name: 'Carlos'},
      ],
      paginator,
      sort,
      '',
      undefined,
      {
        store,
        injector,
        resolveSortField: (sortId) => sortId === 'col_name' ? 'name' : sortId,
      },
    );

    sort.sortChange.emit({active: 'col_name', direction: 'asc'});
    paginator.pageChanged.emit({page: 2, itemsPerPage: 1});

    expect(store.sort()).toEqual({column: 'name', direction: 'asc'});
    expect(store.pagination().page).toBe(2);
    expect(store.renderedData().map((row) => row['name'])).toEqual(['Bruno']);

    dataSource.disconnect();
  });

  it('requests server reloads when filter changes in server mode', () => {
    const paginator = createPaginator(1, 10);
    const sort = createSort('name', 'asc');
    const dataSource = new GridDataSource(
      [],
      paginator,
      sort,
      '/api/grid',
      undefined,
      {
        mode: 'server',
        store,
        injector,
      },
    );

    httpMock.expectOne((request) => request.url === '/api/grid').flush({items: [], totalItems: 0});

    dataSource.filter = 'ana';

    const req = httpMock.expectOne((request) => request.url === '/api/grid');
    expect(req.request.params.get('filter')).toBe('ana');
    expect(req.request.params.get('_sort')).toBe('name');
    req.flush({items: [{id: '1', name: 'Ana'}], totalItems: 1});

    expect(store.renderedData().map((row) => row['name'])).toEqual(['Ana']);

    dataSource.disconnect();
  });

  it('does not duplicate bootstrap requests when bindings are synchronized repeatedly with the same inputs', () => {
    const paginator = createPaginator(1, 10);
    const sort = createSort('name', 'asc');
    const params = {realm: 'main'};
    const dataSource = new GridDataSource(
      [],
      undefined,
      undefined,
      '',
      undefined,
      {
        store,
        injector,
      },
    );

    dataSource.syncBindings({
      paginator,
      sort,
      endpoint: '/api/grid',
      mode: 'server',
      params,
    });
    dataSource.syncBindings({
      paginator,
      sort,
      endpoint: '/api/grid',
      mode: 'server',
      params,
    });

    const requests = httpMock.match((request) => request.url === '/api/grid');
    expect(requests.length).toBe(1);
    requests[0].flush({items: [], totalItems: 0});

    dataSource.disconnect();
  });

  it('stops reacting to paginator and sort events after disconnect', () => {
    const paginator = createPaginator(1, 10);
    const sort = createSort('name', 'asc');
    const dataSource = new GridDataSource(
      [],
      paginator,
      sort,
      '/api/grid',
      undefined,
      {
        mode: 'server',
        store,
        injector,
      },
    );

    httpMock.expectOne((request) => request.url === '/api/grid').flush({items: [], totalItems: 0});

    dataSource.disconnect();

    paginator.pageChanged.emit({page: 2, itemsPerPage: 10});
    sort.sortChange.emit({active: 'name', direction: 'desc'});

    expect(store.pagination().page).toBe(1);
    expect(store.sort()).toEqual({column: 'name', direction: 'asc'});
    httpMock.expectNone((request) => request.url === '/api/grid');
  });

  it('does not create extra requests when connect has multiple subscribers', () => {
    const paginator = createPaginator(1, 10);
    const sort = createSort('name', 'asc');
    const dataSource = new GridDataSource(
      [],
      paginator,
      sort,
      '/api/grid',
      undefined,
      {
        mode: 'server',
        store,
        injector,
      },
    );

    httpMock.expectOne((request) => request.url === '/api/grid').flush({items: [], totalItems: 0});

    const subA = dataSource.connect().subscribe();
    const subB = dataSource.connect().subscribe();

    httpMock.expectNone((request) => request.url === '/api/grid');

    dataSource.reload();

    const reloadRequests = httpMock.match((request) => request.url === '/api/grid');
    expect(reloadRequests.length).toBe(1);
    reloadRequests[0].flush({items: [{id: '1', name: 'Ana'}], totalItems: 1});

    subA.unsubscribe();
    subB.unsubscribe();
    dataSource.disconnect();
  });

  it('reloads exactly once when runtime params change once', () => {
    const paginator = createPaginator(1, 10);
    const sort = createSort('name', 'asc');
    const dataSource = new GridDataSource(
      [],
      paginator,
      sort,
      '/api/grid',
      undefined,
      {
        mode: 'server',
        store,
        injector,
        params: {realm: 'main'},
      },
    );

    httpMock.expectOne((request) => request.url === '/api/grid').flush({items: [], totalItems: 0});

    dataSource.updateOptions({
      params: {realm: 'secondary'},
    });

    const reloadRequests = httpMock.match((request) => request.url === '/api/grid');
    expect(reloadRequests.length).toBe(1);
    expect(reloadRequests[0].request.params.get('realm')).toBe('secondary');
    reloadRequests[0].flush({items: [], totalItems: 0});

    dataSource.disconnect();
  });
});

