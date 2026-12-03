import {TestBed} from '@angular/core/testing';
import {provideHttpClient} from '@angular/common/http';
import {provideHttpClientTesting} from '@angular/common/http/testing';
import {GridTableStore} from '../state/grid.store';
import {IGridColumn} from '../interfaces/grid-interfaces';

describe('GridTable performance baseline', () => {
  it('keeps 10k client-side operations within broad regression budgets', () => {
    TestBed.configureTestingModule({providers: [GridTableStore, provideHttpClient(), provideHttpClientTesting()]});
    const store = TestBed.inject(GridTableStore);
    const columns: IGridColumn[] = [
      {field: 'name', columnDef: 'name', text: 'Nome', type: 'text', sort: true},
      {field: 'amount', columnDef: 'amount', text: 'Valor', type: 'currency', sort: true},
      {field: 'duration', columnDef: 'duration', text: 'Duração', type: 'text'},
      {field: 'total', columnDef: 'total', text: 'Total', type: 'currency', sort: true, valueGetter: row => row['amount'] * row['duration']},
    ];
    const rows = Array.from({length: 10000}, (_, index) => ({
      id: String(index), name: `Curso ${String(index).padStart(5, '0')}`,
      amount: index % 1000, duration: 12 + index % 48,
    }));
    store.configure({mode: 'client', columns, itemsPerPage: 100});

    const loadStart = performance.now();
    store.replaceData(rows);
    const loadMs = performance.now() - loadStart;
    const before = store.data();
    const sortStart = performance.now();
    store.setSort('total', 'desc');
    const sortMs = performance.now() - sortStart;
    const filterStart = performance.now();
    store.setFilter('curso 099');
    const filterMs = performance.now() - filterStart;
    store.setFilter('');
    const patchStart = performance.now();
    store.patchCell('5000', 'amount', 9999);
    const patchMs = performance.now() - patchStart;
    const preservedReferences = store.data().filter((row, index) => row === before[index]).length;
    const metrics = {rows: rows.length, loadMs, sortMs, filterMs, patchMs, preservedReferences, renderedRows: store.renderedData().length};
    console.info('[GridPerformance]', JSON.stringify(metrics));

    expect(loadMs).toBeLessThan(2000);
    expect(sortMs).toBeLessThan(2000);
    expect(filterMs).toBeLessThan(2000);
    expect(patchMs).toBeLessThan(1000);
    expect(preservedReferences).toBe(9999);
    expect(store.renderedData().length).toBe(100);
  });
});
