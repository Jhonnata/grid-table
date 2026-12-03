import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {provideHttpClientTesting, HttpTestingController} from '@angular/common/http/testing';
import {GridTableStore} from './grid.store';
import {IGridColumn, IGridRow} from '../interfaces/grid-interfaces';

describe('GridTableStore', () => {
  let store: InstanceType<typeof GridTableStore>;
  let httpMock: HttpTestingController;

  const columns: IGridColumn[] = [
    {columnDef: 'name', field: 'name', text: 'Name', type: 'text', sort: true},
    {columnDef: 'status', field: 'status', text: 'Status', type: 'text'},
  ];

  const rows: IGridRow[] = [
    {id: '1', name: 'Bruno', status: 'inactive'},
    {id: '2', name: 'Ana', status: 'active'},
    {id: '3', name: 'Carlos', status: 'active'},
  ];

  beforeEach(() => {

    TestBed.configureTestingModule({
      providers: [
        GridTableStore,
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });

    store = TestBed.inject(GridTableStore);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('rebuilds client collections with filter, sort and pagination', () => {
    store.configure({
      mode: 'client',
      columns,
      itemsPerPage: 2,
    });

    store.replaceData(rows);
    store.setSort('name', 'asc');
    store.setFilter('"status":"active"');
    store.setPagination(1, 1);

    expect(store.filteredData().map((row) => row['name'])).toEqual(['Ana', 'Carlos']);
    expect(store.renderedData().map((row) => row['name'])).toEqual(['Ana']);
    expect(store.pagination().totalItems).toBe(2);
  });

  it('tracks visible columns in the store', () => {
    store.configure({columns});

    expect(store.visibleColumnDefs()).toEqual(['name', 'status']);

    store.setVisibleColumns(['name']);
    expect(store.visibleColumns().map((column) => column.columnDef)).toEqual(['name']);

    store.toggleColumn('status');
    expect(store.visibleColumns().map((column) => column.columnDef)).toEqual(['name', 'status']);
  });

  it('shows columns added after the first render without unhiding hidden ones', () => {
    store.configure({columns});
    store.setVisibleColumns(['name']);

    const extra = {columnDef: 'extra', field: 'extra', text: 'Extra', type: 'text'} as typeof columns[number];
    store.setColumns([columns[0], extra, columns[1]]);
    expect(store.visibleColumnDefs()).toEqual(['name', 'extra']);

    store.configure({columns: [extra, columns[0]]});
    expect(store.visibleColumnDefs()).toEqual(['name', 'extra']);
  });

  it('loads server data using configured response paths', () => {
    store.configure({
      mode: 'server',
      endpoint: '/api/grid',
      columns,
      serverResponsePaths: {
        itemsPath: 'payload.rows',
        totalPath: 'payload.total',
      },
      itemsPerPage: 10,
      page: 2,
    });

    store.setFilter('ana');
    store.setSort('name', 'desc');
    store.loadData();

    expect(store.loading()).toBe(true);

    const req = httpMock.expectOne((request) => request.url === '/api/grid');
    expect(req.request.params.get('page')).toBe('1');
    expect(req.request.params.get('limit')).toBe('10');
    expect(req.request.params.get('filter')).toBe('ana');
    expect(req.request.params.get('_sort')).toBe('-name');

    req.flush({
      payload: {
        rows: [{id: '10', name: 'Ana', status: 'active'}],
        total: 55,
      },
    });

    expect(store.loading()).toBe(false);
    expect(store.renderedData().map((row) => row['name'])).toEqual(['Ana']);
    expect(store.pagination().totalItems).toBe(55);
  });

  it('does not match old cell values stored only in the activity history', () => {
    store.configure({columns});
    store.replaceData([{id: '1', name: 'Atual', activities: [{oldValue: 'Antigo'}]}]);
    store.setFilter('antigo');
    expect(store.renderedData()).toEqual([]);
    store.setFilter('atual');
    expect(store.renderedData()).toHaveLength(1);
  });

  it('preserves unaffected row identities and does not touch browser storage on edits', () => {
    const setItem = vi.fn();
    vi.stubGlobal('localStorage', {setItem});
    store.replaceData(rows);
    const before = store.data();
    expect(store.patchCell('1', 'name', 'Beatriz')).toBe(true);
    expect(store.data()[0]).not.toBe(before[0]);
    expect(store.data()[1]).toBe(before[1]);
    expect(before[0]['name']).toBe('Bruno');
    expect(setItem).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
    const unchanged = store.data();
    expect(store.patchCell('1', 'name', 'Beatriz')).toBe(false);
    expect(store.data()).toBe(unchanged);
  });

  it('preserves expansion when input rows are recreated without an open value', () => {
    store.replaceData([{id: '1', name: 'Curso', open: true}]);
    store.replaceData([{id: '1', name: 'Curso atualizado'}]);

    expect(store.data()[0]['open']).toBe(true);
    expect(store.data()[0]['name']).toBe('Curso atualizado');

    store.replaceData([{id: '1', name: 'Curso atualizado', open: false}]);
    expect(store.data()[0]['open']).toBe(false);
  });

  it('tracks edited rows across data replacement until explicitly cleared', () => {
    store.replaceData([{id: '1', name: 'Curso'}, {id: '2', name: 'Turma'}]);
    expect(store.patchCell('1', 'name', 'Curso editado')).toBe(true);
    expect(store.isRowEdited('1')).toBe(true);
    expect(store.isRowEdited('2')).toBe(false);

    store.replaceData([{id: '1', name: 'Resposta da API'}, {id: '2', name: 'Turma'}]);
    expect(store.isRowEdited('1')).toBe(true);

    store.clearEditedRows(['1']);
    expect(store.isRowEdited('1')).toBe(false);
  });

  it('keeps current pagination and totals while patching API data without refetching', () => {
    store.configure({mode: 'server', endpoint: '/api/grid', itemsPerPage: 2, page: 3});
    store.loadData();
    httpMock.expectOne(request => request.url === '/api/grid').flush({items: rows.slice(0, 2), totalItems: 30});
    store.patchCell('1', 'amount', 1234.56);
    store.patchCell('1', 'status', 'active');
    expect(store.renderedData()[0]['amount']).toBe(1234.56);
    expect(store.renderedData()[0]['status']).toBe('active');
    expect(store.pagination()).toEqual({page: 3, itemsPerPage: 2, totalItems: 30});
    httpMock.expectNone(request => request.url === '/api/grid');
  });

  it('cancels obsolete API loads and exposes errors', () => {
    store.configure({mode: 'server', endpoint: '/api/grid'});
    store.loadData();
    const first = httpMock.expectOne(request => request.url === '/api/grid');
    store.setFilter('ana');
    store.loadData();
    expect(first.cancelled).toBe(true);
    httpMock.expectOne(request => request.url === '/api/grid').flush('failed', {status: 500, statusText: 'Server Error'});
    expect(store.loading()).toBe(false);
    expect(store.error()).toBeTruthy();
  });

  it('keeps unrelated references in a large local dataset', () => {
    store.configure({itemsPerPage: 100});
    store.replaceData(Array.from({length: 10000}, (_, i) => ({id: String(i), amount: i})));
    const before = store.data();
    store.patchCell('5000', 'amount', 99);
    expect(store.data().filter((row, i) => row === before[i]).length).toBe(9999);
    expect(store.renderedData().length).toBe(100);
  });

  it('cancels a pending remote response when switching back to local data', () => {
    store.configure({mode: 'server', endpoint: '/api/grid'});
    store.loadData();
    const pending = httpMock.expectOne(request => request.url === '/api/grid');
    store.configure({mode: 'client', endpoint: '', adapter: null});
    store.replaceData(rows);
    expect(pending.cancelled).toBe(true);
    expect(store.loading()).toBe(false);
    expect(store.renderedData().map(row => row.id)).toEqual(['1', '2', '3']);
  });
});

