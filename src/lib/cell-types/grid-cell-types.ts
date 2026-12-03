import {InjectionToken, Provider, Type} from '@angular/core';
import {IGridColumn, IGridRow} from '../interfaces/grid-interfaces';

export interface GridCellContext {
  row: IGridRow;
  column: IGridColumn;
  field: string;
  value: any;
  displayValue: any;
}

export interface GridCellTypeDefinition {
  type: string;
  renderer: Type<unknown>;
  editor?: Type<unknown>;
  getValue?: (row: IGridRow, column: IGridColumn) => any;
  getDisplayValue?: (value: any, row: IGridRow, column: IGridColumn) => any;
  mapRendererInputs?: (ctx: GridCellContext) => Record<string, any>;
  /** Outputs (EventEmitters) to forward through `GridTemplateCell.handleItemChange`. */
  forwardRendererOutputs?: ReadonlyArray<string>;
}

export const GRID_CELL_TYPES = new InjectionToken<GridCellTypeDefinition>('GRID_CELL_TYPES');

export function provideGridCellTypes(defs: ReadonlyArray<GridCellTypeDefinition>): Provider[] {
  return (defs ?? []).map((def) => ({
    provide: GRID_CELL_TYPES,
    useValue: def,
    multi: true,
  }));
}


