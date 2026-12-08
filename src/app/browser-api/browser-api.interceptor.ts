import {HttpErrorResponse, HttpHeaders, HttpInterceptorFn, HttpRequest, HttpResponse} from '@angular/common/http';
import {from, Observable} from 'rxjs';
import {matchesWhere} from 'json-server/lib/matches-where.js';
import {paginate} from 'json-server/lib/paginate.js';
import {parseWhere} from 'json-server/lib/parse-where.js';
import sortOn from 'sort-on';
import {createPricingHandler, PricingDatabase, PricingHandler} from '../../../server/pricing-api.mjs';
import {environment} from '../../environments/environment';

/**
 * In-browser replacement for server/start.mjs (json-server + /pricing API), used by static
 * hosting such as GitHub Pages. Data comes from server/db.json (copied to api/db.json at build)
 * and lives in memory: changes are lost on reload.
 */
const API_HOST = 'localhost:3000';
const RESERVED = new Set(['_sort', '_page', '_per_page', '_embed', '_where']);

interface ApiResult {status: number; body: unknown; headers?: Record<string, string>;}

let state: Promise<{db: PricingDatabase; pricing: PricingHandler}> | undefined;

function load() {
  state ??= fetch('api/db.json').then(response => {
    if (!response.ok) throw new Error(`api/db.json: ${response.status}`);
    return response.json();
  }).then((data: Record<string, any>) => {
    delete data['$schema'];
    for (const value of Object.values(data)) {
      if (!Array.isArray(value)) continue;
      for (const item of value) {
        if (typeof item.id === 'number') item.id = String(item.id);
        if (item.id === undefined) item.id = randomId();
      }
    }
    const db: PricingDatabase = {data, write: async () => undefined};
    return {db, pricing: createPricingHandler(db)};
  });
  return state;
}

const randomId = () => globalThis.crypto.randomUUID().replaceAll('-', '').slice(0, 4);
const isItem = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

function jsonServer(data: Record<string, any>, method: string, url: URL, body: unknown): ApiResult {
  const [name = '', id] = url.pathname.split('/').filter(Boolean).map(decodeURIComponent);
  const notFound: ApiResult = {status: 404, body: {error: 'Not Found'}};
  const collection = data[name];

  if (method === 'GET' && id === undefined) {
    if (collection === undefined) return notFound;
    if (!Array.isArray(collection)) return {status: 200, body: collection};
    const filters = new URLSearchParams();
    url.searchParams.forEach((value, key) => {if (!RESERVED.has(key)) filters.append(key, value);});
    let where = parseWhere(filters.toString());
    const rawWhere = url.searchParams.get('_where');
    if (rawWhere) {try {const parsed = JSON.parse(rawWhere); if (isItem(parsed)) where = parsed;} catch { /* ignore invalid _where */ }}
    let results = collection.filter(item => matchesWhere(item, where));
    const sort = url.searchParams.get('_sort');
    if (sort) results = sortOn(results, sort.split(','));
    const page = Number.parseInt(url.searchParams.get('_page') ?? '', 10);
    if (Number.isNaN(page)) return {status: 200, body: results};
    const perPage = Number.parseInt(url.searchParams.get('_per_page') ?? '', 10);
    return {status: 200, body: paginate(results, page, Number.isNaN(perPage) ? 10 : perPage)};
  }

  if (method === 'GET') {
    const item = Array.isArray(collection) ? collection.find(entry => entry.id === id) : undefined;
    return item === undefined ? notFound : {status: 200, body: item};
  }

  if (method === 'DELETE') {
    if (!Array.isArray(collection) || id === undefined) return notFound;
    const index = collection.findIndex(entry => entry.id === id);
    if (index < 0) return notFound;
    const [removed] = collection.splice(index, 1);
    return {status: 200, body: removed};
  }

  if (!isItem(body)) return {status: 400, body: {error: 'Body must be a JSON object'}};
  const patch = method === 'PATCH';

  if (method === 'POST' && id === undefined) {
    if (!Array.isArray(collection)) return notFound;
    const item = {...body, id: randomId()};
    collection.push(item);
    return {status: 201, body: item};
  }

  if ((method === 'PUT' || patch) && id === undefined) {
    if (collection === undefined || Array.isArray(collection)) return notFound;
    data[name] = patch ? {...collection, ...body} : body;
    return {status: 200, body: data[name]};
  }

  if ((method === 'PUT' || patch) && Array.isArray(collection)) {
    const index = collection.findIndex(entry => entry.id === id);
    if (index < 0) return notFound;
    const item = patch ? {...collection[index], ...body, id} : {...body, id};
    collection.splice(index, 1, item);
    return {status: 200, body: item};
  }

  return notFound;
}

/** Runs the Node-style /pricing handler against fake req/res objects. */
async function pricing(handler: PricingHandler, method: string, url: URL, body: unknown): Promise<ApiResult | null> {
  const headers: Record<string, string> = {};
  const chunks: string[] = [];
  let status = 200;
  const payload = body === null || body === undefined ? '' : typeof body === 'string' ? body : JSON.stringify(body);
  const req = {
    method, url: url.pathname + url.search, headers: {origin: location.origin},
    async* [Symbol.asyncIterator]() {if (payload) yield payload;},
  };
  const res = {
    headersSent: false, destroyed: false,
    setHeader: (key: string, value: string) => {headers[key.toLowerCase()] = value;},
    writeHead(code: number, extra: Record<string, string> = {}) {
      status = code; res.headersSent = true;
      for (const [key, value] of Object.entries(extra)) headers[key.toLowerCase()] = value;
    },
    write: (chunk: string) => {chunks.push(chunk); return true;},
    end: (chunk?: string) => {if (chunk) chunks.push(chunk);},
    destroy: () => {res.destroyed = true;},
    once: () => res, off: () => res,
  };
  if (!await handler(req, res)) return null;
  const text = chunks.join('');
  const json = (headers['content-type'] ?? '').includes('application/json');
  return {status, headers, body: json && text ? JSON.parse(text) : text};
}

async function handle(req: HttpRequest<unknown>): Promise<HttpResponse<unknown>> {
  const {db, pricing: pricingHandler} = await load();
  const url = new URL(req.urlWithParams);
  const result = await pricing(pricingHandler, req.method, url, req.body)
    ?? jsonServer(db.data, req.method, url, req.body);
  // Responses are cloned so callers can never mutate the in-memory database by reference.
  let body: unknown = typeof result.body === 'string' ? result.body : structuredClone(result.body);
  if (req.responseType === 'blob') body = new Blob([typeof body === 'string' ? body : JSON.stringify(body)], {type: result.headers?.['content-type']});
  else if (req.responseType === 'text' && typeof body !== 'string') body = JSON.stringify(body);
  const init = {status: result.status, url: req.urlWithParams, headers: new HttpHeaders(result.headers ?? {})};
  if (result.status >= 400) throw new HttpErrorResponse({...init, error: body});
  return new HttpResponse({...init, body});
}

export const browserApiInterceptor: HttpInterceptorFn = (req, next) => {
  if (!environment.browserApi) return next(req);
  let url: URL;
  try {url = new URL(req.urlWithParams);} catch {return next(req);}
  if (url.host !== API_HOST) return next(req);
  return from(handle(req)) as Observable<HttpResponse<unknown>>;
};
