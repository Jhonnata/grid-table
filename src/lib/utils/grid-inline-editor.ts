import {IGridColumn} from '../interfaces/grid-interfaces';

export function isInlineEditor(column: IGridColumn | null | undefined, types?: ReadonlyArray<string>): boolean {
  if (!column) return false;
  if (types && !types.includes(column.type)) return false;

  const opts = column.options ?? {};
  const mode = (
    opts.editorMode ??
    opts.editMode ??
    (column as any).editorMode ??
    (column as any).editMode ??
    ''
  )
    .toString()
    .trim()
    .toLowerCase();

  return (
    mode === 'inline' ||
    !!opts.inline ||
    !!opts.inlineEditor ||
    !!(column as any).inline ||
    !!(column as any).inlineEditor
  );
}

