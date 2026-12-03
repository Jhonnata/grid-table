import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {GridDetailsContext, GridRowDetailsService} from './grid-row-details.service';
import {GridRowDetailsConfig} from './grid-row-details.types';
import {IGridColumn, IGridRow} from '../interfaces/grid-interfaces';

describe('GridRowDetails persistence', () => {
  let service: GridRowDetailsService;
  let http: HttpTestingController;
  let row: IGridRow;
  let storage: {getItem: (key: string) => string | null; setItem: (key: string, value: string) => void};
  const name: IGridColumn = {columnDef: 'name', field: 'name', text: 'Nome', type: 'text'};
  const comments: IGridColumn = {columnDef: 'comments', field: 'comments', text: 'Comentários', type: 'comment'};
  const remote: GridRowDetailsConfig = {
    author: 'Ana',
    activities: {endpoint: '/activities', headers: {'X-Tenant': 'academic'}},
    comments: {endpoint: '/comments'},
  };
  function configure(config: GridRowDetailsConfig | null = null, overrides: Partial<GridDetailsContext> = {}) {
    service.configure({config, tableKey: 'details-test', userKey: 'me', columns: [name, comments], externalComments: false,
      rowId: item => item.id ?? null, resolveRow: () => row,
      patch: (_item, field, value) => { row = {...row, [field]: value}; }, ...overrides});
  }
  beforeEach(() => {
    const values = new Map<string, string>();
    storage = {getItem: key => values.get(key) ?? null, setItem: (key, value) => {values.set(key, value);}};
    vi.stubGlobal('localStorage', storage);
    Object.defineProperty(document.defaultView!, 'localStorage', {configurable: true, value: storage});
    TestBed.configureTestingModule({providers: [GridRowDetailsService, provideHttpClient(), provideHttpClientTesting()]});
    service = TestBed.inject(GridRowDetailsService);
    http = TestBed.inject(HttpTestingController);
    row = {id: '1', name: 'Antes', comments: []};
    configure();
  });
  afterEach(() => { http.verify(); TestBed.resetTestingModule(); vi.unstubAllGlobals(); });

  it('restores local comments and edit activities after the service is recreated', () => {
    service.record(row, name, 'Antes', 'Depois');
    service.record(row, comments, [], [{id: 'comment-1', author: 'Ana', text: 'Olá', createdAt: '2026-01-01T12:00:00Z'}]);
    const saved = JSON.parse(storage.getItem('ngt:row-details:me:details-test::1')!);
    expect(saved.activities).toHaveLength(2);
    expect(saved.activities[1]).toMatchObject({field: 'name', oldValue: 'Antes', newValue: 'Depois', detail: 'Antes → Depois'});
    row = {id: '1', name: 'Antes', comments: []};
    service = TestBed.runInInjectionContext(() => new GridRowDetailsService());
    configure();
    service.hydrate([row]);
    const session = service.open(row);
    expect(session.comments()[0].text).toBe('Olá');
    expect(session.activities()).toHaveLength(2);
    expect(row.comments).toHaveLength(1);
    http.expectNone(() => true);
  });

  it('isolates the same child ID by table, user and parent', () => {
    configure(null, {parentRow: {id: 'parent-a'}});
    service.record(row, name, 'Antes', 'Depois');
    for (const scope of [{parentRow: {id: 'parent-b'}}, {tableKey: 'other'}, {userKey: 'other'}]) {
      row = {id: '1', name: 'Antes'};
      configure(null, scope);
      expect(service.open(row).activities()).toEqual([]);
    }
    row = {id: '1'};
    configure(null, {parentRow: {id: 'parent-a'}});
    expect(service.open(row).activities()).toHaveLength(1);
  });

  it('appends activities to the configured API without writing localStorage', () => {
    configure(remote, {parentRow: {id: 'parent-a'}});
    const storageSpy = vi.spyOn(storage, 'setItem');
    service.record(row, name, 'Antes', 'Depois');
    const post = http.expectOne('/activities');
    expect(post.request.method).toBe('POST');
    expect(post.request.headers.get('X-Tenant')).toBe('academic');
    expect(post.request.body).toMatchObject({author: 'Ana', tableKey: 'details-test', rowId: '1', parentRowId: 'parent-a', field: 'name', oldValue: 'Antes', newValue: 'Depois'});
    post.flush({...post.request.body, id: 'server-activity'});
    expect(row['activities'][0].id).toBe('server-activity');
    expect(storageSpy).not.toHaveBeenCalled();
    storageSpy.mockRestore();
  });

  it('loads an API history lazily and preserves pending records when the GET finishes', () => {
    configure(remote);
    http.expectNone(() => true);
    const session = service.open(row);
    const load = http.expectOne(request => request.url === '/comments');
    expect(load.request.params.get('rowId')).toBe('1');
    expect(load.request.params.get('tableKey')).toBe('details-test');
    service.record(row, name, 'Antes', 'Depois');
    load.flush([]);
    http.expectOne(request => request.url === '/activities').flush([{id: 'old', author: 'Ana', text: 'criou o item', createdAt: '2025-01-01T00:00:00Z', type: 'update'}]);
    const post = http.expectOne('/activities');
    post.flush({...post.request.body, id: 'new'});
    expect(session.activities().map(item => item.id)).toEqual(['new', 'old']);
    expect(session.loading()).toBe(false);
    expect(session.pending()).toBe(0);
  });

  it('keeps failures visible and retries the same operation without another local activity', () => {
    configure(remote);
    service.record(row, name, 'Antes', 'Depois');
    const failed = http.expectOne('/activities');
    failed.flush({message: 'Indisponível'}, {status: 503, statusText: 'Unavailable'});
    const session = service.open(row);
    http.expectOne(request => request.url === '/comments').flush([]);
    http.expectOne(request => request.url === '/activities').flush([]);
    expect(session.error()).toContain('Indisponível');
    expect(session.activities()).toHaveLength(1);
    session.retry();
    const retried = http.expectOne('/activities');
    expect(retried.request.body.clientId).toBe(failed.request.body.clientId);
    retried.flush({...retried.request.body, id: 'saved'});
    expect(session.error()).toBeNull();
    expect(session.activities()).toHaveLength(1);
    expect(session.pending()).toBe(0);
  });

  it('serializes comment create/delete and uses the server ID even if deleted before POST completes', () => {
    configure({comments: remote.comments});
    const comment = {id: 'temporary', author: 'Ana', text: 'Excluir rápido', createdAt: '2026-01-01T12:00:00Z'};
    service.record(row, comments, [], [comment]);
    const create = http.expectOne('/comments');
    service.record(row, comments, [comment], []);
    http.expectNone('/comments/temporary');
    create.flush({...create.request.body, id: 'server-id'});
    const remove = http.expectOne('/comments/server-id');
    expect(remove.request.method).toBe('DELETE');
    remove.flush(null);
    const session = service.open(row);
    http.expectOne(request => request.url === '/comments').flush([]);
    expect(session.comments()).toEqual([]);
    expect(session.activities().map(activity => activity.text)).toEqual(['excluiu um comentário', 'adicionou um comentário']);
  });

  it('tolerates corrupt storage and reports quota failures without breaking the edit', () => {
    storage.setItem('ngt:row-details:me:details-test::1', 'broken');
    expect(() => service.hydrate([row])).not.toThrow();
    const spy = vi.spyOn(storage, 'setItem').mockImplementation(() => {throw new Error('Quota');});
    service.record(row, name, 'Antes', 'Depois');
    expect(service.open(row).activities()).toHaveLength(1);
    expect(service.open(row).error()).toContain('armazenamento local');
    spy.mockRestore();
  });

  it('uses local storage when an endpoint factory returns an empty URL', () => {
    const config = {comments: {endpoint: () => ''}, activities: {endpoint: ''}};
    configure(config);
    service.record(row, comments, [], [{id: 'local', text: 'Fallback', author: 'Ana', createdAt: ''}]);
    row = {id: '1'};
    service = TestBed.runInInjectionContext(() => new GridRowDetailsService());
    configure(config);
    service.hydrate([row]);
    expect(service.open(row).comments()[0].text).toBe('Fallback');
    expect(service.open(row).activities()).toHaveLength(1);
    http.expectNone(() => true);
  });

  it('does not reuse a previous session when user/table delimiters would collide', () => {
    configure(null, {userKey: 'a|b', tableKey: 'c'});
    service.record(row, name, 'before', 'private');
    row = {id: '1'};
    configure(null, {userKey: 'a', tableKey: 'b|c'});
    expect(service.open(row).activities()).toEqual([]);
  });

  it('rejects remote operations without row/parent identity instead of issuing unscoped requests', () => {
    row = {name: 'Sem ID'};
    configure(remote);
    service.record(row, name, 'before', 'after');
    const session = service.open(row);
    http.expectNone(() => true);
    expect(session.error()).toContain('identificadores');
    expect(session.loading()).toBe(false);
    expect(session.pending()).toBe(0);
  });

  it('rejects records from another scope and malformed successful API responses', () => {
    configure(remote);
    const session = service.open(row);
    http.expectOne(request => request.url === '/comments').flush([{id: 'foreign', rowId: 'another-user-row', text: 'private'}]);
    http.expectOne(request => request.url === '/activities').flush({unexpected: []});
    expect(session.comments()).toEqual([]);
    expect(session.activities()).toEqual([]);
    expect(session.error()).toBeTruthy();
    expect(session.pending()).toBe(0);
  });

  it('can disable durable storage and omit sensitive values from the activity log', () => {
    const write = vi.spyOn(storage, 'setItem');
    configure({localStorage: false});
    service.record(row, {...name, trackActivity: false}, 'old-secret', 'new-secret');
    expect(service.open(row).activities()).toEqual([]);
    service.record(row, name, 'before', 'after');
    expect(service.open(row).activities()).toHaveLength(1);
    expect(write).not.toHaveBeenCalled();
    write.mockRestore();
  });

  it('serializes browser storage once per comment action', () => {
    const write = vi.spyOn(storage, 'setItem');
    service.record(row, comments, [], [{id: 'new', author: 'Ana', text: 'Mensagem', createdAt: ''}]);
    expect(write).toHaveBeenCalledOnce();
    write.mockRestore();
  });
});
