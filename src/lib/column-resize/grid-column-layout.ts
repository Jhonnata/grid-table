import {IGridColumn} from '../interfaces/grid-interfaces';

export const GRID_COLUMN_MIN_WIDTH = 30;

/** Includes the legacy width classes, which take precedence in the stylesheet. */
export function configuredColumnWidth(column: IGridColumn): string | undefined {
  const match = (column.class ?? '').match(/\bnft-(?:w)?(\d+)\b/);
  return match ? `${match[1]}px` : column.width || (column.type === 'comment' ? '50px' : undefined);
}

/** One shared minimum prevents header, data and footer rows from sizing independently. */
export function gridTableMinWidth(columns: readonly IGridColumn[], widths: ReadonlyMap<string, number>, leadingWidth = 0): string {
  const terms = columns.map(column => {
    const resized = widths.get(column.columnDef);
    if (resized != null) return `${resized}px`;
    const width = configuredColumnWidth(column);
    const minimum = `${column.minWidth ?? GRID_COLUMN_MIN_WIDTH}px`;
    return width ? (column.minWidth != null ? `max(${width}, ${minimum})` : width) : minimum;
  });
  if (leadingWidth) terms.unshift(`${leadingWidth}px`);
  return terms.length ? `max(100%, calc(${terms.join(' + ')}))` : '100%';
}
