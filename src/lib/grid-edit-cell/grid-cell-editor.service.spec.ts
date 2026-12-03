import {GridCellEditorService} from './grid-cell-editor.service';

describe('GridCellEditorService overlay positions', () => {
  const resolvePositions = (
    xPosition: 'start' | 'end',
    yPosition: 'above' | 'below',
  ) => (GridCellEditorService.prototype as any).getPositionsForAnchor.call(
    {},
    document.createElement('div'),
    xPosition,
    yPosition,
  );

  it('uses the requested end/below alignment before its vertical fallback', () => {
    const positions = resolvePositions('end', 'below');

    expect(positions[0]).toEqual({
      originX: 'end',
      originY: 'bottom',
      overlayX: 'end',
      overlayY: 'top',
      offsetY: 10,
    });
    expect(positions[1]).toEqual({
      originX: 'end',
      originY: 'top',
      overlayX: 'end',
      overlayY: 'bottom',
      offsetY: -10,
    });
  });

  it('uses the requested start/above alignment before its vertical fallback', () => {
    const positions = resolvePositions('start', 'above');

    expect(positions[0]).toEqual({
      originX: 'start',
      originY: 'top',
      overlayX: 'start',
      overlayY: 'bottom',
      offsetY: -10,
    });
    expect(positions[1]).toEqual({
      originX: 'start',
      originY: 'bottom',
      overlayX: 'start',
      overlayY: 'top',
      offsetY: 10,
    });
  });
});
