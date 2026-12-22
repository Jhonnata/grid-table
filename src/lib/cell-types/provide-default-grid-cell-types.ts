import {Provider} from '@angular/core';
import {GridCommentCell} from '../grid-template-cell/grid-comment-cell';
import {GridDetailsCell} from '../grid-template-cell/grid-details-cell';
import {GridCommentCellEditor} from '../grid-edit-cell/grid-comment-cell-editor.component';
import {GridCurrencyCell} from '../grid-template-cell/grid-currency-cell';
import {GridCurrencyCellEditor} from '../grid-edit-cell/grid-currency-cell-editor.component';
import {GridPersonCell} from '../grid-template-cell/grid-person-cell';
import {GridPersonCellEditor} from '../grid-edit-cell/grid-person-cell-editor.component';
import {GridStatusCell} from '../grid-template-cell/grid-status-cell';
import {GridSwitcherCell} from '../grid-template-cell/grid-switcher-cell';
import {GridTextCell} from '../grid-template-cell/grid-text-cell';
import {GridDateCell} from '../grid-template-cell/grid-date-cell';
import {GridEditCellContent} from '../grid-edit-cell/grid-edit-cell-content.directive';
import {provideGridCellTypes} from './grid-cell-types';
import {GridDateCellEditor} from '../grid-edit-cell/grid-date-cell-editor.component';
import {IGridColumn} from '../interfaces/grid-interfaces';
import {GridSelectCell} from '../grid-template-cell/grid-select-cell';
import {GridSelectCellEditor} from '../grid-edit-cell/grid-select-cell-editor.component';
import {GridTextboxCell} from '../grid-template-cell/grid-textbox-cell';
import {GridTextboxCellEditor} from '../grid-edit-cell/grid-textbox-cell-editor.component';
import {resolveSelectDisplay, resolveStatusDisplay} from '../utils/grid-cell-lookups';
import {isInlineEditor} from '../utils/grid-inline-editor';
import {isGridColumnEditable} from '../utils/grid-column-value';

function resolveSelectItems(column: IGridColumn): any[] {
  if (Array.isArray(column?.list)) return column.list as any[];
  const opts = column?.options ?? {};
  const data = opts.data ?? opts.items ?? opts.options;
  return Array.isArray(data) ? data : [];
}

function resolveSelectEndpoint(column: IGridColumn): string | null {
  const endpoint = (column?.options?.endpoint ?? column?.endpoint ?? '').toString().trim();
  return endpoint ? endpoint : null;
}

export function provideDefaultGridCellTypes(): Provider[] {
  return provideGridCellTypes([
    {
      type: 'comment',
      renderer: GridCommentCell,
      editor: GridCommentCellEditor,
      mapRendererInputs: (ctx) => ({column: ctx.column, element: ctx.row}),
    },
    {
      type: 'activity', renderer: GridDetailsCell, editor: GridCommentCellEditor,
      mapRendererInputs: (ctx) => ({column: ctx.column, element: ctx.row}),
    },
    {
      type: 'activities', renderer: GridDetailsCell, editor: GridCommentCellEditor,
      mapRendererInputs: (ctx) => ({column: ctx.column, element: ctx.row}),
    },
    {
      type: 'details', renderer: GridDetailsCell, editor: GridCommentCellEditor,
      mapRendererInputs: (ctx) => ({column: ctx.column, element: ctx.row}),
    },
    {
      type: 'currency',
      renderer: GridCurrencyCell,
      editor: GridCurrencyCellEditor,
      mapRendererInputs: (ctx) => ({value: ctx.displayValue}),
    },
    {
      type: 'text',
      renderer: GridTextCell,
      editor: GridEditCellContent,
      forwardRendererOutputs: ['handleItemChange'],
      mapRendererInputs: (ctx) => ({
        value: ctx.displayValue,
        rawValue: ctx.row?.[ctx.field],
        editable: isGridColumnEditable(ctx.column),
        inline: isInlineEditor(ctx.column, ['text']),
        field: ctx.field,
        placeholder: (ctx.column.options?.placeholder ?? 'Digite...'),
        emptyAsNull: ctx.column.options?.emptyAsNull !== false,
      }),
    },
    {
      type: 'status',
      renderer: GridStatusCell,
      editor: GridEditCellContent,
      getDisplayValue: (value, _row, column) => resolveStatusDisplay(value, column),
      mapRendererInputs: (ctx) => ({value: ctx.displayValue}),
    },
    {
      type: 'switcher',
      renderer: GridSwitcherCell,
      mapRendererInputs: (ctx) => ({
        value: !!ctx.value && ctx.value !== '-',
        editable: isGridColumnEditable(ctx.column)
      }),
      forwardRendererOutputs: ['handleItemChange'],
    },
    {
      type: 'person',
      renderer: GridPersonCell,
      editor: GridPersonCellEditor,
      forwardRendererOutputs: ['handleItemChange'],
      mapRendererInputs: (ctx) => ({
        value: ctx.displayValue,
        storedValue: ctx.value,
        editable: isGridColumnEditable(ctx.column),
        inline: isInlineEditor(ctx.column, ['person']),
        field: ctx.field,
        items: resolveSelectItems(ctx.column),
        endpoint: resolveSelectEndpoint(ctx.column),
        autoWidth: (ctx.column.options?.autoWidth ?? true),
        dropdownWidth: ctx.column.options?.dropdownWidth ?? null,
        dropdownMinWidth: ctx.column.options?.dropdownMinWidth ?? null,
        dropdownMaxWidth: ctx.column.options?.dropdownMaxWidth ?? null,
        valueField: (ctx.column.options?.valueField ?? ctx.column.options?.fieldValue ?? ctx.column.options?.valueKey ?? 'name'),
        labelField: (ctx.column.options?.labelField ?? ctx.column.options?.fieldText ?? ctx.column.options?.labelKey ?? 'name'),
        placeholder: (ctx.column.options?.placeholder ?? 'Selecione...'),
        allowClear: ctx.column.options?.allowClear !== false,
        notFoundMessage: (ctx.column.options?.notFoundMessage ?? 'Nenhum resultado encontrado'),
        storeObject: !!ctx.column.options?.storeObject || !!ctx.column.options?.storeItem,
      }),
    },
    {
      type: 'date',
      renderer: GridDateCell,
      editor: GridDateCellEditor,
      mapRendererInputs: (ctx) => ({
        value: ctx.displayValue,
        editable: isGridColumnEditable(ctx.column),
        parseFormat: (ctx.column.options?.storageFormat ?? 'DD/MM/YYYY'),
        displayFormat: (ctx.column.options?.displayFormat ?? ctx.column.options?.storageFormat ?? 'DD/MM/YYYY'),
      }),
    },
    {
      type: 'select',
      renderer: GridSelectCell,
      editor: GridSelectCellEditor,
      getDisplayValue: (value, _row, column) => resolveSelectDisplay(value, column),
      forwardRendererOutputs: ['handleItemChange'],
      mapRendererInputs: (ctx) => ({
        value: ctx.displayValue,
        storedValue: ctx.value,
        editable: isGridColumnEditable(ctx.column),
         inline: isInlineEditor(ctx.column, ['select']),
        field: ctx.field,
        items: resolveSelectItems(ctx.column),
        endpoint: resolveSelectEndpoint(ctx.column),
        autoWidth: (ctx.column.options?.autoWidth ?? true),
        dropdownWidth: ctx.column.options?.dropdownWidth ?? null,
        dropdownMinWidth: ctx.column.options?.dropdownMinWidth ?? null,
        dropdownMaxWidth: ctx.column.options?.dropdownMaxWidth ?? null,
        valueField: (ctx.column.options?.valueField ?? ctx.column.options?.fieldValue ?? ctx.column.options?.valueKey ?? 'id'),
        labelField: (ctx.column.options?.labelField ?? ctx.column.options?.fieldText ?? ctx.column.options?.labelKey ?? 'text'),
        placeholder: (ctx.column.options?.placeholder ?? 'Selecione uma opção'),
        allowClear: ctx.column.options?.allowClear !== false,
        notFoundMessage: (ctx.column.options?.notFoundMessage ?? 'Nenhum resultado encontrado'),
        storeObject: !!ctx.column.options?.storeObject || !!ctx.column.options?.storeItem,
      }),
    },
    {
      type: 'textbox',
      renderer: GridTextboxCell,
      editor: GridTextboxCellEditor,
      mapRendererInputs: (ctx) => ({
        value: ctx.displayValue,
        editable: isGridColumnEditable(ctx.column),
      }),
    },
  ]);
}

