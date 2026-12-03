import {IGridColumn} from '../interfaces/grid-interfaces';

/** Normalize at the grid boundary, independently of the editor being used. */
export function normalizeGridCellValue(value: any, column: IGridColumn): any {
  if (column.type === 'currency') {
    if (value == null || value === '') return null;
    if (typeof value === 'number') return value;
    let text = String(value).replace(/[^\d.,-]/g, '');
    if (text.includes(',')) text = text.replace(/\./g, '').replace(',', '.');
    else if (/^-?\d{1,3}(\.\d{3})+$/.test(text)) text = text.replace(/\./g, '');
    return text ? Number(text) : NaN;
  }
  if (column.type === 'switcher') return value === true || value === 1 || value === 'true';
  return value;
}

export function gridCellValuesEqual(a: any, b: any): boolean {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
  try {
    return JSON.stringify(a) === JSON.stringify(b);
  } catch {
    return false;
  }
}
