import {TestBed} from '@angular/core/testing';
import {GridDateCellEditor} from './grid-date-cell-editor.component';

describe('GridDateCellEditor', () => {
  function create(value: string | null = '29/02/2024', storageFormat = 'DD/MM/YYYY') {
    const fixture = TestBed.createComponent(GridDateCellEditor);
    const selectedValue = {emit: vi.fn()};
    const close = vi.fn();
    fixture.componentInstance.cell = {column: {field: 'start', text: 'Início', options: {storageFormat}}, element: {start: value}};
    fixture.componentInstance.gridCell = {field: 'start', selectedValue, close};
    fixture.detectChanges();
    return {fixture, selectedValue, close};
  }

  it('renders the stored date and saves calendar selections in the storage format', () => {
    const {fixture, selectedValue, close} = create();
    expect(fixture.nativeElement.querySelector('.dp-title').textContent).toContain('fevereiro de 2024');
    fixture.nativeElement.querySelector('[aria-label="15/02/2024"]').click();
    expect(selectedValue.emit).toHaveBeenCalledWith({field: 'start', value: '15/02/2024', status: 'changeDate'});
    expect(close).toHaveBeenCalledOnce();
  });

  it('closes without emitting an unchanged date', () => {
    const {fixture, selectedValue, close} = create();
    fixture.nativeElement.querySelector('.sel').click();
    expect(selectedValue.emit).not.toHaveBeenCalled();
    expect(close).toHaveBeenCalledOnce();
  });

  it('supports Today, Clear and closing without saving', () => {
    const {fixture, selectedValue, close} = create(null, 'YYYY-MM-DD');
    const buttons = Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[];
    buttons.find(button => button.textContent?.trim() === 'Hoje')!.click();
    const today = new Date();
    const expected = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    expect(selectedValue.emit).toHaveBeenLastCalledWith({field: 'start', value: expected, status: 'changeDate'});
    buttons.find(button => button.textContent?.trim() === 'Limpar')!.click();
    expect(selectedValue.emit).toHaveBeenLastCalledWith({field: 'start', value: null, status: 'changeDate'});
    selectedValue.emit.mockClear();
    fixture.nativeElement.querySelector('[aria-label="Fechar"]').click();
    expect(selectedValue.emit).not.toHaveBeenCalled();
    expect(close).toHaveBeenCalledTimes(3);
  });
});
