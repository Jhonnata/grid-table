import {IGridColumn} from '../interfaces/grid-interfaces';

type ColumnLookupCache = {
  selectListRef?: any[] | null;
  selectValueField?: string;
  selectMap?: Map<string, any>;
  statusListRef?: any[] | null;
  statusMap?: Map<string, any>;
};

const cache = new WeakMap<IGridColumn, ColumnLookupCache>();

function getCache(column: IGridColumn): ColumnLookupCache {
  let entry = cache.get(column);
  if (!entry) {
    entry = {};
    cache.set(column, entry);
  }
  return entry;
}

function toKey(value: any): string | null {
  if (value == null) return null;
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  return null;
}

function getSelectMap(list: any[], valueField: string, column: IGridColumn): Map<string, any> {
  const entry = getCache(column);
  if (entry.selectListRef === list && entry.selectValueField === valueField && entry.selectMap) {
    return entry.selectMap;
  }

  const map = new Map<string, any>();
  for (const item of list) {
    const key = typeof item === 'object' ? item?.[valueField] : item;
    const token = toKey(key);
    if (token != null) map.set(token, item);
  }

  entry.selectListRef = list;
  entry.selectValueField = valueField;
  entry.selectMap = map;
  return map;
}

function getStatusMap(list: any[], column: IGridColumn): Map<string, any> {
  const entry = getCache(column);
  if (entry.statusListRef === list && entry.statusMap) {
    return entry.statusMap;
  }

  const map = new Map<string, any>();
  for (const item of list) {
    const guidKey = toKey(item?.guid);
    const valueKey = toKey(item?.value);
    if (guidKey != null) map.set(guidKey, item);
    if (valueKey != null) map.set(valueKey, item);
  }

  entry.statusListRef = list;
  entry.statusMap = map;
  return map;
}

export function resolveStatusDisplay(value: any, column: IGridColumn, fallback: any = '-'): any {
  if (value == null || value === '' || value === '-') return fallback;
  if (typeof value === 'object') return value;

  const statusList = (column as any)?.list?.status;
  if (!Array.isArray(statusList)) return fallback;

  const token = toKey(value);
  if (token == null) return fallback;
  return getStatusMap(statusList, column).get(token) ?? fallback;
}

/** Extracts a mixable CSS color from a status option for effects derived from its background. */
export function resolveStatusBackgroundColor(status: any, fallback = '#64748b'): string {
  const style = String(status?.style ?? '');
  const match = style.match(/background(?:-color)?\s*:\s*((?:rgba?|hsla?)\([^)]*\)|#[\da-f]{3,8}|var\([^)]*\)|[a-z]+)\s*(?:;|$)/i);
  if (match?.[1]) return match[1].trim();
  const className = String(status?.class ?? '');
  if (/status-cell-success|\bsuccess\b/i.test(className)) return '#00c875';
  if (/status-cell-warning|\bwarning\b/i.test(className)) return '#fdab3d';
  if (/status-cell-danger|\bdanger\b/i.test(className)) return '#e2445c';
  if (/status-cell-primary|\bprimary\b/i.test(className)) return '#579bfc';
  if (/status-cell-info|\binfo\b/i.test(className)) return '#00a9c7';
  return fallback;
}

export function resolveSelectDisplay(value: any, column: IGridColumn): any {
  if (value == null || value === '' || value === '-') return '-';
  if (typeof value === 'object') return value;

  const list = Array.isArray(column?.list) ? (column.list as any[]) : null;
  if (!list) return value;

  const opts = column?.options ?? {};
  const valueField = (opts.valueField ?? opts.fieldValue ?? opts.valueKey ?? 'id').toString();
  const token = toKey(value);
  if (token == null) return value;

  return getSelectMap(list, valueField, column).get(token) ?? value;
}


