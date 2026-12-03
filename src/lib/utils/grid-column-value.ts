import {IGridColumn, IGridRow} from '../interfaces/grid-interfaces';

/** Resolves stored and derived values through one shared path. */
export function resolveGridColumnValue(row: IGridRow, column: IGridColumn): any {
  return typeof column?.valueGetter === 'function'
    ? column.valueGetter(row, column)
    : row?.[column?.field];
}

export function isGridColumnEditable(column: IGridColumn | null | undefined): boolean {
  return !!column?.editable && typeof column.valueGetter !== 'function';
}
