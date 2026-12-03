import {inject, Injectable} from '@angular/core';
import {IGridColumn, IGridRow} from '../interfaces/grid-interfaces';
import {GRID_CELL_TYPES, GridCellContext, GridCellTypeDefinition} from './grid-cell-types';
import {resolveGridColumnValue} from '../utils/grid-column-value';

@Injectable()
export class GridCellTypeRegistry {
  private readonly defs = (inject(GRID_CELL_TYPES, {optional: true}) as unknown as GridCellTypeDefinition[] | null) ?? [];
  private readonly byType = new Map<string, GridCellTypeDefinition>();

  constructor() {
    for (const def of this.defs) {
      if (!def?.type) continue;
      this.byType.set(def.type, def);
    }
  }

  resolve(type: string | null | undefined): GridCellTypeDefinition | null {
    if (!type) return null;
    return this.byType.get(type) ?? null;
  }

  resolveRenderer(type: string | null | undefined): GridCellTypeDefinition['renderer'] | null {
    return this.resolve(type)?.renderer ?? null;
  }

  resolveEditor(type: string | null | undefined): GridCellTypeDefinition['editor'] | null {
    return this.resolve(type)?.editor ?? null;
  }

  buildContext(row: IGridRow, column: IGridColumn): GridCellContext {
    const field = column?.field ?? '';
    const def = this.resolve(column?.type);

    const value = typeof column?.valueGetter === 'function'
      ? resolveGridColumnValue(row, column)
      : def?.getValue ? def.getValue(row, column) : (row as any)?.[field];

    const baseDisplayValue = def?.getDisplayValue
      ? def.getDisplayValue(value, row, column)
      : value;

    const displayValue = (!def?.getDisplayValue && typeof column?.cell === 'function')
      ? column.cell(row, column)
      : (baseDisplayValue ?? (value ?? '-'));

    return {
      row,
      column,
      field,
      value: value ?? '-',
      displayValue: displayValue ?? '-',
    };
  }
}


