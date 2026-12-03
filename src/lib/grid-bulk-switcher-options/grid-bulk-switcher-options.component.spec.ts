import {TestBed} from '@angular/core/testing';
import {GridBulkSwitcherOptionsComponent} from './grid-bulk-switcher-options.component';

describe('GridBulkSwitcherOptionsComponent', () => {
  it('shows explicit Ativo/Inativo values and emits the chosen visible-grid action', () => {
    const fixture = TestBed.createComponent(GridBulkSwitcherOptionsComponent);
    const selections: any[] = [];
    let closed = 0;
    fixture.componentInstance.scopeSelected.subscribe(value => selections.push(value));
    fixture.componentInstance.close.subscribe(() => closed++);
    fixture.detectChanges();
    const select = fixture.nativeElement.querySelector('select') as HTMLSelectElement;
    expect(Array.from(select.options).map(option => option.text)).toEqual(['Ativo', 'Inativo']);
    select.value = 'true';
    select.dispatchEvent(new Event('change', {bubbles: true}));
    fixture.detectChanges();
    const visible = Array.from(fixture.nativeElement.querySelectorAll('button'))
      .find((button: any) => button.textContent.includes('Linhas visíveis')) as HTMLButtonElement;
    visible.click();
    expect(selections).toEqual([{scope: 'screen', value: true}]);
    expect(closed).toBe(1);
  });

  it('emits Inativo for all server records', () => {
    const fixture = TestBed.createComponent(GridBulkSwitcherOptionsComponent);
    fixture.componentRef.setInput('checkedValue', true);
    const selections: any[] = [];
    fixture.componentInstance.scopeSelected.subscribe(value => selections.push(value));
    fixture.detectChanges();
    const select = fixture.nativeElement.querySelector('select') as HTMLSelectElement;
    select.value = 'false';
    select.dispatchEvent(new Event('change', {bubbles: true}));
    fixture.detectChanges();
    const server = Array.from(fixture.nativeElement.querySelectorAll('button'))
      .find((button: any) => button.textContent.includes('Todos os registros')) as HTMLButtonElement;
    server.click();
    expect(selections).toEqual([{scope: 'server', value: false}]);
  });
});
