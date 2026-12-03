import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {GridConfigurationService, GridPreferencesService} from './grid-configuration.service';

describe('grid remote configuration', () => {
  let httpMock: HttpTestingController;
  beforeEach(() => {
    TestBed.configureTestingModule({providers: [provideHttpClient(), provideHttpClientTesting()]});
    httpMock = TestBed.inject(HttpTestingController);
  });
  afterEach(() => httpMock.verify());

  it('loads remote definitions and bootstrap responses', () => {
    const service = TestBed.inject(GridConfigurationService);
    let definition: any;
    service.loadDefinition('/grid-definitions/courses', {'X-Tenant': 'academic'}).subscribe(value => definition = value);
    const request = httpMock.expectOne('/grid-definitions/courses');
    expect(request.request.headers.get('X-Tenant')).toBe('academic');
    request.flush({key: 'courses', columns: [{field: 'name', columnDef: 'name', text: 'Nome', type: 'text'}]});
    expect(definition.key).toBe('courses');
  });

  it('falls back to explicitly keyed local preferences', () => {
    const storage = new Map<string, string>();
    vi.stubGlobal('localStorage', {getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value)});
    const service = TestBed.inject(GridPreferencesService);
    service.save({tableKey: 'courses', userKey: 'ana', preferences: {pageSize: 50}}).subscribe();
    let loaded: any;
    service.load({tableKey: 'courses', userKey: 'ana'}).subscribe(value => loaded = value);
    expect(loaded.pageSize).toBe(50);
    expect(storage.has('ngt:preferences:ana:courses')).toBe(true);
    vi.unstubAllGlobals();
  });

  it('keeps delimiter-containing user/table keys isolated', () => {
    const values = new Map<string, string>();
    vi.stubGlobal('localStorage', {getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => values.set(key, value)});
    const service = TestBed.inject(GridPreferencesService);
    service.save({userKey: 'a:b', tableKey: 'c', preferences: {pageSize: 10}}).subscribe();
    let result: any;
    service.load({userKey: 'a', tableKey: 'b:c'}).subscribe(value => result = value);
    expect(result).toBeNull();
    vi.unstubAllGlobals();
  });
});
