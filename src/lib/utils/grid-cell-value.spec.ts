import {normalizeGridCellValue, gridCellValuesEqual} from './grid-cell-value';
import {IGridColumn} from '../interfaces/grid-interfaces';

describe('grid cell values', () => {
  const currency: IGridColumn = {field: 'amount', columnDef: 'amount', text: 'Valor', type: 'currency'};
  it('normalizes currency from numeric and Brazilian inputs', () => {
    for (const value of [1234.56, 'R$ 1.234,56', '1234.56', '1234,56']) {
      expect(normalizeGridCellValue(value, currency)).toBe(1234.56);
    }
    expect(normalizeGridCellValue('1.234', currency)).toBe(1234);
    expect(normalizeGridCellValue('', currency)).toBeNull();
    expect(Number.isNaN(normalizeGridCellValue('inválido', currency))).toBe(true);
  });
  it('detects unchanged values including person objects', () => {
    expect(gridCellValuesEqual({id: '1', name: 'Ana'}, {id: '1', name: 'Ana'})).toBe(true);
    expect(gridCellValuesEqual(null, undefined)).toBe(false);
    expect(gridCellValuesEqual('ATIVO', 'INATIVO')).toBe(false);
  });
});
