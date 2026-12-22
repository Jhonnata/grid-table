import {DeferBlockState, TestBed} from '@angular/core/testing';
import {Component, ElementRef, Input} from '@angular/core';
import {provideHttpClient} from '@angular/common/http';
import {HttpTestingController, provideHttpClientTesting} from '@angular/common/http/testing';
import {provideNoopAnimations} from '@angular/platform-browser/animations';
import {of, Subject} from 'rxjs';
import {GridTableComponent} from './grid-table.component';
import {IGridColumn, IGridRow} from './interfaces/grid-interfaces';

@Component({selector: 'test-grid-detail', standalone: true, template: '<span class="custom-detail">{{ item?.name }}</span>'})
class TestGridDetailComponent {
  @Input() item?: IGridRow;
}

describe('GridTable editing integration', () => {
  let httpMock: HttpTestingController;
  const columns: IGridColumn[] = [
    {field: 'name', columnDef: 'name', text: 'Nome', type: 'text', editable: true, options: {inline: true}},
    {field: 'amount', columnDef: 'amount', text: 'Valor', type: 'currency', editable: true},
    {field: 'status', columnDef: 'status', text: 'Situação', type: 'status', editable: true,
      options: {canEditStatusList: true},
      list: {name: 'Status', status: [
        {guid: 'active', text: 'Ativo', value: 'ATIVO', style: 'background: green'},
        {guid: 'paused', text: 'Pausado', value: 'PAUSADO', style: 'background: orange'},
      ]}},
    {field: 'enabled', columnDef: 'enabled', text: 'Ativo?', type: 'switcher', editable: true},
    {field: 'comments', columnDef: 'comments', text: 'Comentários', type: 'comment'},
    {field: 'person', columnDef: 'person', text: 'Responsável', type: 'person', editable: true,
      list: [{id: 'a', name: 'Ana', email: 'ana@example.com'}, {id: 'b', name: 'Bruno'}], options: {valueField: 'id'}},
  ];

  beforeEach(() => {
    const values = new Map<string, string>();
    const storage = {getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => values.set(key, value), removeItem: (key: string) => values.delete(key)};
    vi.stubGlobal('localStorage', storage);
    Object.defineProperty(document.defaultView!, 'localStorage', {configurable: true, value: storage});
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({providers: [provideHttpClient(), provideHttpClientTesting(), provideNoopAnimations()]});
    httpMock = TestBed.inject(HttpTestingController);
  });
  afterEach(() => {
    try { httpMock.verify(); } finally { TestBed.resetTestingModule(); vi.unstubAllGlobals(); }
  });

  async function create(endpoint = '', subTable = false, inlinePerson = false, labelCount = 0) {
    const fixture = TestBed.createComponent(GridTableComponent);
    fixture.componentRef.setInput('columns', inlinePerson ? columns.map(column => column.type === 'person' ? {...column, options: {...column.options, inline: true}} : column) : columns);
    if (labelCount) fixture.componentRef.setInput('columns', columns.map(column => column.type === 'status' ? {...column, list: {
      name: 'Etiquetas', status: Array.from({length: labelCount}, (_, i) => ({guid: `label-${i}`, text: `Etiqueta ${i + 1}`, value: `LABEL_${i + 1}`, style: 'background: green'})),
    }} : column));
    fixture.componentRef.setInput('data', [{id: '1', name: 'Curso', amount: 10, status: 'ATIVO', enabled: false, comments: []}]);
    fixture.componentRef.setInput('endpoint', endpoint);
    if (subTable) {
      fixture.componentRef.setInput('has-sub-items', true);
      fixture.componentRef.setInput('sub-columns', columns);
      fixture.componentRef.setInput('data', [{id: '1', name: 'Curso', open: true, items: [{id: 'child', name: 'Turma', amount: 10}]}]);
    }
    fixture.autoDetectChanges();
    if (endpoint) {
      const requests = TestBed.inject(HttpTestingController).match(request => request.url === endpoint);
      expect(requests.filter(request => !request.cancelled).length).toBe(1);
      requests.filter(request => !request.cancelled).forEach(request =>
        request.flush({items: [{id: '1', name: 'API', amount: 10, enabled: false, comments: []}], totalItems: 20}));
    }
    await fixture.whenStable();
    return fixture;
  }

  for (const endpoint of ['', '/api/courses']) {
    it(`updates currency, status and switch once with ${endpoint ? 'API' : 'local data'}`, async () => {
      const fixture = await create(endpoint);
      const grid = fixture.componentInstance;
      const row = grid.dataSource.data[0];
      const changes: any[] = [];
      const toggles: any[] = [];
      grid.itemChanged.subscribe(event => changes.push(event));
      grid.statusChanged.subscribe(event => toggles.push(event));
      grid.handleItemChange({field: 'amount', value: 'R$ 1.234,56'}, row, columns[1]);
      grid.handleItemChange({field: 'amount', value: 1234.56}, row, columns[1]);
      grid.handleItemChange({field: 'status', value: 'PAUSADO'}, row, columns[2]);
      grid.handleStatusChange(true, row, columns[3]);
      expect(grid.dataSource.data[0]['amount']).toBe(1234.56);
      expect(grid.dataSource.data[0]['status']).toBe('PAUSADO');
      expect(grid.dataSource.data[0]['enabled']).toBe(true);
      expect(row['amount']).toBe(10);
      expect(changes.length).toBe(2);
      expect(toggles.length).toBe(1);
      await fixture.whenStable();
      expect(fixture.nativeElement.textContent).toContain('1.234,56');
    });
  }

  it('opens inline text with F2 and cancels with Escape without changing the row', async () => {
    const fixture = await create();
    fixture.componentRef.setInput('enable-cell-navigation', true);
    await fixture.whenStable();
    const root = fixture.nativeElement.querySelector('cdk-table');
    fixture.nativeElement.querySelector('[data-row-index="0"][data-col-index="0"]').dispatchEvent(new MouseEvent('mousedown', {bubbles: true}));
    root.dispatchEvent(new KeyboardEvent('keydown', {key: 'F2', bubbles: true}));
    await fixture.whenStable();
    const input = fixture.nativeElement.querySelector('.grid-inline-text__input');
    expect(input).toBeTruthy();
    input.value = 'Rascunho';
    input.dispatchEvent(new Event('input', {bubbles: true}));
    input.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}));
    await fixture.whenStable();
    expect(fixture.componentInstance.dataSource.data[0]['name']).toBe('Curso');
  });

  it('leaves native controls and Tab navigation to the browser', async () => {
    const fixture = await create('', true);
    const button = fixture.nativeElement.querySelector('.nifty-flex-collapse');
    expect(button.tagName).toBe('BUTTON');
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(fixture.nativeElement.querySelector(`[id="${button.getAttribute('aria-controls')}"]`)).toBeTruthy();
    const enter = new KeyboardEvent('keydown', {key: 'Enter', bubbles: true, cancelable: true});
    button.dispatchEvent(enter);
    expect(enter.defaultPrevented).toBe(false);
    const tab = new KeyboardEvent('keydown', {key: 'Tab', bubbles: true, cancelable: true});
    fixture.nativeElement.querySelector('[role="grid"]').dispatchEvent(tab);
    expect(tab.defaultPrevented).toBe(false);
    expect(document.querySelector('.grid-edit-cell-content-container')).toBeNull();
  });

  it('does not propagate pointer events or commit twice while typing inline', async () => {
    const fixture = await create();
    const grid = fixture.componentInstance;
    const changes: any[] = [];
    grid.itemChanged.subscribe(change => changes.push(change));
    fixture.nativeElement.querySelector('grid-text-cell').dispatchEvent(new MouseEvent('dblclick', {bubbles: true}));
    await fixture.whenStable();
    const input = fixture.nativeElement.querySelector('.grid-inline-text__input');
    const listener = vi.fn();
    fixture.nativeElement.addEventListener('mousedown', listener);
    input.dispatchEvent(new MouseEvent('mousedown', {bubbles: true}));
    expect(listener).not.toHaveBeenCalled();
    input.value = 'Editado';
    input.dispatchEvent(new Event('input', {bubbles: true}));
    input.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', bubbles: true}));
    input.dispatchEvent(new FocusEvent('blur'));
    await fixture.whenStable();
    expect(changes.length).toBe(1);
    expect(grid.dataSource.data[0]['name']).toBe('Editado');
  });

  it('opens person inline without opening a popup first and emits one selection', async () => {
    const fixture = await create('', false, true);
    const changes: any[] = [];
    fixture.componentInstance.itemChanged.subscribe(change => changes.push(change));
    const person = fixture.nativeElement.querySelector('grid-person-cell');
    person.dispatchEvent(new MouseEvent('dblclick', {bubbles: true}));
    // An open CDK dropdown can keep positioning work pending; render it without waiting for it to close.
    fixture.detectChanges();
    await Promise.resolve();
    fixture.detectChanges();
    expect(document.querySelector('grid-person-cell-editor')).toBeNull();
    const panel = document.querySelector('.ngt-select-panel--overlay')!;
    expect(panel).toBeTruthy();
    const option = Array.from(panel.querySelectorAll<HTMLElement>('[role="option"]')).find(item => item.textContent?.includes('Bruno'))!;
    expect(option).toBeTruthy();
    option.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.dataSource.data[0]['person']).toBe('b');
    expect(changes.length).toBe(1);
    expect(person.classList.contains('ngt-inline-editing')).toBe(false);
  });

  it('offers clean appearance, optional accent and muted headers without changing defaults', async () => {
    const fixture = await create();
    expect(fixture.nativeElement.getAttribute('data-ngt-theme')).toBe('gray');
    expect(fixture.nativeElement.getAttribute('data-ngt-row-accent')).toBe('false');
    fixture.componentRef.setInput('theme', 'brand');
    fixture.componentRef.setInput('appearance', 'clean');
    fixture.componentRef.setInput('header-style', 'muted');
    fixture.componentRef.setInput('density', 'compact');
    fixture.componentRef.setInput('striped-rows', true);
    fixture.componentRef.setInput('show-footer', false);
    await fixture.whenStable();
    expect(fixture.nativeElement.getAttribute('data-ngt-theme')).toBe('brand');
    expect(fixture.nativeElement.getAttribute('data-ngt-row-accent')).toBe('false');
    expect(fixture.nativeElement.getAttribute('data-ngt-header-style')).toBe('muted');
    expect(fixture.nativeElement.getAttribute('data-ngt-density')).toBe('compact');
    expect(fixture.nativeElement.getAttribute('data-ngt-striped')).toBe('true');
    expect(fixture.nativeElement.querySelector('cdk-footer-row').style.display).toBe('none');
    fixture.componentRef.setInput('appearance', 'grid');
    fixture.componentRef.setInput('row-accent', false);
    await fixture.whenStable();
    expect(fixture.nativeElement.getAttribute('data-ngt-row-accent')).toBe('false');
  });

  it('keeps accent, footer, row click and cell navigation off until asked, as text or boolean', async () => {
    const fixture = await create();
    const grid = fixture.componentInstance;
    expect([grid.rowAccent(), grid.footerVisible(), grid.emitRowClicked(), grid.enableCellNavigation()]).toEqual([false, false, false, false]);

    fixture.componentRef.setInput('row-accent', 'true');
    fixture.componentRef.setInput('footer', 'true');
    fixture.componentRef.setInput('emit-row-clicked', 'true');
    fixture.componentRef.setInput('enable-cell-navigation', true);
    await fixture.whenStable();
    expect([grid.rowAccent(), grid.footerVisible(), grid.emitRowClicked(), grid.enableCellNavigation()]).toEqual([true, true, true, true]);
  });

  it('shows the footer when asked, with empty copyright and updates its optional text', async () => {
    const fixture = await create();
    fixture.componentRef.setInput('show-footer', true);
    await fixture.whenStable();
    const footer = fixture.nativeElement.querySelector('.ngt-footer-row') as HTMLElement;
    expect(footer).toBeTruthy();
    expect(footer.style.display).not.toBe('none');
    expect(footer.textContent?.trim()).toBe('');

    fixture.componentRef.setInput('copyright', 'Copyright © 1997-2026 Exemplo');
    await fixture.whenStable();
    expect(footer.textContent?.trim()).toBe('Copyright © 1997-2026 Exemplo');

    fixture.componentRef.setInput('copyright', 'Copyright © 2027 Exemplo');
    await fixture.whenStable();
    expect(footer.textContent?.trim()).toBe('Copyright © 2027 Exemplo');
  });

  it('keeps the comments aside open for successive updates in an Angular element', async () => {
    const fixture = await create();
    const target = document.createElement('div');
    target.id = 'comments-target';
    document.body.appendChild(target);
    fixture.componentRef.setInput('comments-append-to', new ElementRef(target));
    await fixture.whenStable();
    fixture.nativeElement.querySelector('grid-comment-cell').click();
    await fixture.whenStable();
    const aside = target.querySelector('aside')!;
    expect(aside).toBeTruthy();
    for (const text of ['Primeiro comentário', 'Segundo comentário']) {
      const textarea = aside.querySelector('textarea')!;
      textarea.value = text;
      textarea.dispatchEvent(new Event('input', {bubbles: true}));
      await fixture.whenStable();
      (aside.querySelector('.ngt-btn--primary') as HTMLButtonElement).click();
      await fixture.whenStable();
    }
    expect(fixture.componentInstance.dataSource.data[0]['comments']?.length).toBe(2);
    expect(target.querySelector('aside')).toBe(aside);
    (aside.querySelector('.ngt-modal-close') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(target.querySelector('.ngt-aside-container')).toBeNull();
    target.remove();
  });

  it('renders searchable people with explicit confirmation', async () => {
    const fixture = await create();
    fixture.nativeElement.querySelector('grid-person-cell').dispatchEvent(new MouseEvent('dblclick', {bubbles: true}));
    await fixture.whenStable();
    const picker = document.querySelector('.grid-person-picker')!;
    expect(picker.textContent).toContain('ana@example.com');
    (picker.querySelector('.grid-person-picker__option') as HTMLButtonElement).click();
    await fixture.whenStable();
    (picker.querySelector('.ngt-btn--primary') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(fixture.componentInstance.dataSource.data[0]['person']).toBe('a');
  });

  it('saves the numeric value from the currency popup', async () => {
    const fixture = await create();
    fixture.nativeElement.querySelector('grid-currency-cell').dispatchEvent(new MouseEvent('dblclick', {bubbles: true}));
    await fixture.whenStable();
    const input = document.querySelector<HTMLInputElement>('.grid-currency-editor input')!;
    expect(input).toBeTruthy();
    input.value = '2.222,50';
    input.dispatchEvent(new Event('input', {bubbles: true}));
    await fixture.whenStable();
    const save = Array.from(document.querySelectorAll<HTMLButtonElement>('.grid-editor-footer .ngt-btn--primary')).find(button => button.textContent?.includes('Salvar'))!;
    save.click();
    await fixture.whenStable();
    expect(fixture.componentInstance.dataSource.data[0]['amount']).toBe(2222.5);
  });

  it('initializes a currency popup synchronously before accepting the first draft', async () => {
    const fixture = await create();
    fixture.nativeElement.querySelector('.cdk-column-amount.ngt-data-cell')
      .dispatchEvent(new MouseEvent('dblclick', {bubbles: true}));
    const input = document.querySelector<HTMLInputElement>('.grid-currency-editor input')!;
    expect(input.value).toBe('10,00');
    input.value = 'inválido';
    input.dispatchEvent(new Event('input', {bubbles: true}));
    await fixture.whenStable();
    expect(input.value).toBe('inválido');
    expect(document.querySelector<HTMLButtonElement>('.grid-currency-editor button[type="submit"]')!.disabled).toBe(true);
  });

  for (const [draft, expected] of [['80,00', 80], ['0', 0], ['-80,15', -80.15], ['', null]] as const) {
    it(`edits an existing currency value using the input draft '${draft}'`, async () => {
      const fixture = await create();
      const grid = fixture.componentInstance;
      grid.dataSource.updateCell(grid.dataSource.data[0], 'amount', 8850);
      await fixture.whenStable();
      const cell = fixture.nativeElement.querySelector('grid-currency-cell');
      cell.dispatchEvent(new MouseEvent('dblclick', {bubbles: true}));
      await fixture.whenStable();
      const input = document.querySelector<HTMLInputElement>('.grid-currency-editor input')!;
      expect(input.value).toBe('8.850,00');
      expect(document.querySelector('.grid-currency-editor .is-valid')).toBeNull();
      input.value = draft;
      input.dispatchEvent(new Event('input', {bubbles: true}));
      await fixture.whenStable();
      (document.querySelector('.grid-currency-editor .ngt-btn--primary') as HTMLButtonElement).click();
      await fixture.whenStable();
      expect(grid.dataSource.data[0]['amount']).toBe(expected);
      expect(cell.closest('[role="gridcell"]')?.classList.contains('ngt-cell-editing')).toBe(false);
    });
  }

  it('keeps invalid currency drafts open instead of saving a wrong number', async () => {
    const fixture = await create();
    fixture.nativeElement.querySelector('grid-currency-cell').dispatchEvent(new MouseEvent('dblclick', {bubbles: true}));
    await fixture.whenStable();
    const input = document.querySelector<HTMLInputElement>('.grid-currency-editor input')!;
    input.value = '12,34,56';
    input.dispatchEvent(new Event('input', {bubbles: true}));
    await fixture.whenStable();
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect((document.querySelector('.grid-currency-editor .ngt-btn--primary') as HTMLButtonElement).disabled).toBe(true);
    expect(fixture.componentInstance.dataSource.data[0]['amount']).toBe(10);
    (document.querySelector('.grid-currency-editor .ngt-btn--neutral') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(document.querySelector('.grid-currency-editor')).toBeNull();
  });

  it('points the compact label picker to the source cell and saves the selected label', async () => {
    const fixture = await create();
    const renderer = fixture.nativeElement.querySelector('grid-status-cell');
    const cell = renderer.closest('[role="gridcell"]');
    renderer.dispatchEvent(new MouseEvent('dblclick', {bubbles: true}));
    await fixture.whenStable();
    const menu = document.querySelector('.grid-status-menu')!;
    expect(menu.textContent).toContain('Curso');
    expect(cell.classList.contains('ngt-cell-editing')).toBe(true);
    const panel = menu.closest<HTMLElement>('.ngt-anchored-editor')!;
    expect(panel.dataset['ngtSide']).toBe('below');
    expect(panel.style.getPropertyValue('--ngt-arrow-x')).toContain('px');
    const options = menu.querySelectorAll<HTMLButtonElement>('.grid-status-menu__option');
    expect(options[0].getAttribute('aria-pressed')).toBe('true');
    options[1].click();
    await fixture.whenStable();
    expect(fixture.componentInstance.dataSource.data[0]['status']).toBe('PAUSADO');
    expect(cell.classList.contains('ngt-cell-editing')).toBe(false);
  });

  it('marks only editable status cells for the hover fold affordance', async () => {
    const fixture = await create();
    let statusCell = fixture.nativeElement.querySelector('cdk-row .cdk-column-status');
    expect(statusCell.classList.contains('ngt-status-cell')).toBe(true);
    expect(statusCell.classList.contains('ngt-cell-editable')).toBe(true);
    expect(statusCell.querySelector('.nifty-flex-status-note-wrapper')).toBeTruthy();
    fixture.componentRef.setInput('columns', columns.map(column => column.type === 'status' ? {...column, editable: false} : column));
    await fixture.whenStable();
    statusCell = fixture.nativeElement.querySelector('cdk-row .cdk-column-status');
    expect(statusCell.classList.contains('ngt-cell-editable')).toBe(false);
  });

  it('opens label administration separately from the compact picker', async () => {
    const fixture = await create();
    fixture.nativeElement.querySelector('grid-status-cell').dispatchEvent(new MouseEvent('dblclick', {bubbles: true}));
    await fixture.whenStable();
    expect(document.querySelector('.grid-status-menu__edit')).toBeNull();
    (Array.from(document.querySelectorAll<HTMLButtonElement>('.grid-status-menu__footer button')).find(button => button.textContent?.trim() === 'Gerenciar etiquetas')!).click();
    await fixture.whenStable();
    expect(document.querySelector('.grid-editor-heading')?.textContent).toContain('Gerenciar etiquetas');
    (document.querySelector('.grid-status-menu__edit') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(document.querySelector('.grid-status-menu--editing')).toBeTruthy();
    expect(document.querySelector('.grid-status-editor')).toBeTruthy();
  });

  it('filters labels and edits one draft without changing the original catalog on cancel', async () => {
    const fixture = await create();
    fixture.nativeElement.querySelector('grid-status-cell').dispatchEvent(new MouseEvent('dblclick', {bubbles: true}));
    await fixture.whenStable();
    (Array.from(document.querySelectorAll<HTMLButtonElement>('.grid-status-menu__footer button')).find(button => button.textContent?.trim() === 'Gerenciar etiquetas')!).click();
    await fixture.whenStable();
    const search = document.querySelector<HTMLInputElement>('[aria-label="Pesquisar etiquetas"]')!;
    search.value = 'paus';
    search.dispatchEvent(new Event('input', {bubbles: true}));
    await fixture.whenStable();
    expect(document.querySelectorAll('.grid-status-menu__row').length).toBe(1);
    (document.querySelector('.grid-status-menu__edit') as HTMLButtonElement).click();
    await fixture.whenStable();
    const name = document.querySelector<HTMLInputElement>('[aria-label="Nome da etiqueta"]')!;
    expect(name.value).toBe('Pausado');
    name.value = 'Rascunho';
    name.dispatchEvent(new Event('input', {bubbles: true}));
    const cancel = Array.from(document.querySelectorAll<HTMLButtonElement>('.grid-status-editor button')).find(button => button.textContent?.trim() === 'Cancelar')!;
    cancel.click();
    await fixture.whenStable();
    expect(columns[2].list.status[1].text).toBe('Pausado');
    expect(document.querySelector('.grid-status-menu__options')?.textContent).toContain('Pausado');
    expect(document.querySelector('.grid-editor-heading')?.textContent).toContain('Gerenciar etiquetas');
    (Array.from(document.querySelectorAll<HTMLButtonElement>('.grid-status-menu__footer button')).find(button => button.textContent?.trim() === 'Voltar para seleção')!).click();
    await fixture.whenStable();
    expect(document.querySelector('.grid-status-menu__edit')).toBeNull();
  });

  it('saves an individual label through the catalog API', async () => {
    const fixture = await create();
    fixture.nativeElement.querySelector('grid-status-cell').dispatchEvent(new MouseEvent('dblclick', {bubbles: true}));
    await fixture.whenStable();
    (Array.from(document.querySelectorAll<HTMLButtonElement>('.grid-status-menu__footer button')).find(button => button.textContent?.trim() === 'Gerenciar etiquetas')!).click();
    await fixture.whenStable();
    (document.querySelector('.grid-status-menu__edit') as HTMLButtonElement).click();
    await fixture.whenStable();
    const name = document.querySelector<HTMLInputElement>('[aria-label="Nome da etiqueta"]')!;
    name.value = 'Ativo revisado';
    name.dispatchEvent(new Event('input', {bubbles: true}));
    (document.querySelector('.grid-status-editor .ngt-btn--primary') as HTMLButtonElement).click();
    const request = httpMock.expectOne(request => request.method === 'PATCH' && request.url.includes('/status/'));
    expect(request.request.headers.get('Content-Type')).toBe('application/json');
    expect(request.request.body.status[0].text).toBe('Ativo revisado');
    request.flush({...columns[2].list, status: request.request.body.status});
    await fixture.whenStable();
    expect(document.querySelector('.grid-status-menu__options')?.textContent).toContain('Ativo revisado');
  });

  it('previews custom colors, rejects invalid HEX and only persists a valid draft on save', async () => {
    const fixture = await create();
    fixture.nativeElement.querySelector('grid-status-cell').dispatchEvent(new MouseEvent('dblclick', {bubbles: true}));
    await fixture.whenStable();
    (document.querySelector('.grid-status-menu__footer button') as HTMLButtonElement).click();
    await fixture.whenStable();
    const color = document.querySelector<HTMLInputElement>('[aria-label="Cor personalizada"]')!;
    color.value = '#123456';
    color.dispatchEvent(new Event('input', {bubbles: true}));
    await fixture.whenStable();
    expect(document.querySelector<HTMLElement>('.grid-status-editor__preview')!.style.backgroundColor).toBe('rgb(18, 52, 86)');
    expect(columns[2].list.status.length).toBe(2);
    const hex = document.querySelector<HTMLInputElement>('[aria-label="Cor em HEX"]')!;
    expect(hex.value).toBe('#123456');
    hex.value = '#oops';
    hex.dispatchEvent(new Event('input', {bubbles: true}));
    await fixture.whenStable();
    expect(document.querySelector<HTMLButtonElement>('.grid-status-editor .ngt-btn--primary')!.disabled).toBe(true);
    httpMock.expectNone(request => request.method === 'PATCH');
    hex.value = '#abc';
    hex.dispatchEvent(new Event('input', {bubbles: true}));
    await fixture.whenStable();
    expect(color.value).toBe('#aabbcc');
    (document.querySelector('.grid-status-editor .ngt-btn--primary') as HTMLButtonElement).click();
    const request = httpMock.expectOne(request => request.method === 'PATCH');
    expect(request.request.body.status.at(-1).style).toContain('#aabbcc');
    request.flush({...columns[2].list, status: request.request.body.status});
    await fixture.whenStable();
    expect(document.querySelector('.grid-status-menu__edit')).toBeNull();
  });

  it('hides label creation and management without catalog permission', async () => {
    const fixture = await create();
    fixture.componentRef.setInput('columns', columns.map(column => column.type === 'status' ? {...column, options: {}} : column));
    await fixture.whenStable();
    fixture.nativeElement.querySelector('grid-status-cell').dispatchEvent(new MouseEvent('dblclick', {bubbles: true}));
    await fixture.whenStable();
    expect(document.querySelector('.grid-status-menu__footer')?.textContent).not.toContain('Gerenciar etiquetas');
    expect(document.querySelector('.grid-status-menu__footer')?.textContent).not.toContain('Criar nova etiqueta');
    expect(document.querySelector('.grid-status-menu__edit')).toBeNull();
  });

  it('shows more labels, searches the full catalog, and enables non-color indicators', async () => {
    const fixture = await create('', false, false, 12);
    fixture.nativeElement.querySelector('grid-status-cell').dispatchEvent(new MouseEvent('dblclick', {bubbles: true}));
    await fixture.whenStable();
    expect(document.querySelectorAll('.grid-status-menu__row').length).toBe(8);
    const more = Array.from(document.querySelectorAll<HTMLButtonElement>('.grid-status-menu__footer button')).find(button => button.textContent?.includes('Mostrar mais'))!;
    more.click();
    await fixture.whenStable();
    expect(document.querySelectorAll('.grid-status-menu__row').length).toBe(12);
    const search = document.querySelector<HTMLInputElement>('[aria-label="Pesquisar etiquetas"]')!;
    search.value = 'Etiqueta 12';
    search.dispatchEvent(new Event('input', {bubbles: true}));
    await fixture.whenStable();
    expect(document.querySelectorAll('.grid-status-menu__row').length).toBe(1);
    (document.querySelector('.grid-status-menu__friendly-toggle') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(document.querySelector('.grid-status-menu--friendly')).toBeTruthy();
    expect(document.querySelector('.grid-status-menu__option b')?.textContent).toContain('1');
  });

  it('validates new labels before requesting catalog persistence', async () => {
    const fixture = await create();
    fixture.nativeElement.querySelector('grid-status-cell').dispatchEvent(new MouseEvent('dblclick', {bubbles: true}));
    await fixture.whenStable();
    (document.querySelector('.grid-status-menu__footer button') as HTMLButtonElement).click();
    await fixture.whenStable();
    const name = document.querySelector<HTMLInputElement>('[aria-label="Nome da etiqueta"]')!;
    name.value = '';
    name.dispatchEvent(new Event('input', {bubbles: true}));
    (document.querySelector('.grid-status-editor .ngt-btn--primary') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(document.querySelector('[role="alert"]')?.textContent).toContain('Preencha o nome');
    httpMock.expectNone(request => request.method === 'PATCH');
    name.value = 'Nova etiqueta';
    name.dispatchEvent(new Event('input', {bubbles: true}));
    (document.querySelector('.grid-status-editor .ngt-btn--primary') as HTMLButtonElement).click();
    const request = httpMock.expectOne(request => request.method === 'PATCH');
    expect(request.request.body.status.length).toBe(3);
    request.flush({...columns[2].list, status: request.request.body.status});
    await fixture.whenStable();
    expect(document.querySelector('.grid-status-menu__options')?.textContent).toContain('Nova etiqueta');
  });

  it('creates and edits status labels through a remote writable catalog', async () => {
    const remoteStatusColumn: IGridColumn = {
      field: 'status', columnDef: 'status', text: 'Situação', type: 'status', editable: true,
      options: {catalog: 'statuses', statusStorageKey: 'value', canEditStatusList: true},
    };
    const catalog = {id: 'course-status', name: 'Situações', status: [
      {guid: 'active', text: 'Ativo', value: 'ACTIVE', style: 'background-color: #10b981;'},
    ]};
    const fixture = TestBed.createComponent(GridTableComponent);
    fixture.componentRef.setInput('columns', [remoteStatusColumn]);
    fixture.componentRef.setInput('catalogs', {statuses: {
      endpoint: '/api/statusLists/course-status',
      writeEndpoint: '/api/statusLists/course-status',
      headers: {'X-Tenant': 'academic'},
    }});
    fixture.componentRef.setInput('data', [{id: '1', status: 'ACTIVE'}]);
    fixture.autoDetectChanges();
    const load = httpMock.expectOne('/api/statusLists/course-status');
    expect(load.request.headers.get('X-Tenant')).toBe('academic');
    load.flush(catalog);
    await fixture.whenStable();
    fixture.nativeElement.querySelector('grid-status-cell').dispatchEvent(new MouseEvent('dblclick', {bubbles: true}));
    await fixture.whenStable();
    (document.querySelector('.grid-status-menu__footer button') as HTMLButtonElement).click();
    await fixture.whenStable();
    const name = document.querySelector<HTMLInputElement>('[aria-label="Nome da etiqueta"]')!;
    const value = document.querySelector<HTMLInputElement>('[aria-label="Valor salvo da etiqueta"]')!;
    name.value = 'Planejado';
    name.dispatchEvent(new Event('input', {bubbles: true}));
    value.value = 'PLANNED';
    value.dispatchEvent(new Event('input', {bubbles: true}));
    (document.querySelector('.grid-status-editor .ngt-btn--primary') as HTMLButtonElement).click();
    const save = httpMock.expectOne('/api/statusLists/course-status');
    expect(save.request.method).toBe('PATCH');
    expect(save.request.headers.get('X-Tenant')).toBe('academic');
    expect(save.request.body.status.at(-1)).toMatchObject({text: 'Planejado', value: 'PLANNED'});
    save.flush({...catalog, status: save.request.body.status});
    await fixture.whenStable();
    expect(document.querySelector('.grid-status-menu__options')?.textContent).toContain('Planejado');
  });

  it('saves a date selected in the anchored calendar once and preserves its storage format', async () => {
    const fixture = TestBed.createComponent(GridTableComponent);
    fixture.componentRef.setInput('columns', [...columns, {
      field: 'start', columnDef: 'start', text: 'Início', type: 'date', editable: true,
      options: {storageFormat: 'YYYY-MM-DD'},
    }]);
    fixture.componentRef.setInput('data', [{id: '1', name: 'Curso', start: '2024-02-29'}]);
    fixture.autoDetectChanges();
    await fixture.whenStable();
    const changes: any[] = [];
    fixture.componentInstance.itemChanged.subscribe(change => changes.push(change));
    fixture.nativeElement.querySelector('grid-date-cell').dispatchEvent(new MouseEvent('dblclick', {bubbles: true}));
    await fixture.whenStable();
    expect(document.querySelector('.grid-date-editor-modal .dp-title')?.textContent).toContain('fevereiro de 2024');
    (document.querySelector('.grid-date-editor-modal [aria-label="15/02/2024"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(fixture.componentInstance.dataSource.data[0]['start']).toBe('2024-02-15');
    expect(changes.length).toBe(1);
    expect(document.querySelector('.grid-date-editor-modal')).toBeNull();
  });

  it('does not sort when header actions are clicked or activated with the keyboard', async () => {
    const fixture = await create();
    fixture.componentRef.setInput('columns', columns.map((column, index) => index === 0
      ? {...column, sort: true, bulkUpdate: true, headerDescription: 'Ajuda da coluna'} : column));
    await fixture.whenStable();
    const header = fixture.nativeElement.querySelector('[data-column-def="name"]');
    const info = header.querySelector('.ngt-header-info');
    const bulkIcon = header.querySelector('.ngt-header-bulk-action svg');
    expect(bulkIcon.getAttribute('width')).toBe('12');
    expect(bulkIcon.getAttribute('stroke')).toBe('currentColor');
    info.click();
    info.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', keyCode: 13, bubbles: true}));
    await fixture.whenStable();
    expect(header.getAttribute('aria-sort')).toBe('none');
    header.querySelector('.nifty-cell-header').click();
    await fixture.whenStable();
    expect(header.getAttribute('aria-sort')).toBe('ascending');
  });

  it('opens the Ativo/Inativo bulk dropdown and applies the explicit value to visible rows', async () => {
    const fixture = TestBed.createComponent(GridTableComponent);
    fixture.componentRef.setInput('columns', columns.map(column => column.type === 'switcher'
      ? {...column, sort: true, bulkUpdate: true} : column));
    fixture.componentRef.setInput('data', [
      {id: '1', name: 'Curso A', enabled: false},
      {id: '2', name: 'Curso B', enabled: false},
    ]);
    fixture.autoDetectChanges();
    await fixture.whenStable();
    const changes: any[] = [];
    fixture.componentInstance.statusChanged.subscribe(change => changes.push(change));
    const header = fixture.nativeElement.querySelector('[data-column-def="enabled"]');
    (header.querySelector('.ngt-header-bulk-action') as HTMLButtonElement).click();
    await fixture.whenStable();
    const popup = document.querySelector('nifty-grid-bulk-switcher-options')!;
    expect(popup).toBeTruthy();
    const select = popup.querySelector<HTMLSelectElement>('[aria-label="Novo valor"]')!;
    expect(Array.from(select.options).map(option => option.text)).toEqual(['Ativo', 'Inativo']);
    select.value = 'true';
    select.dispatchEvent(new Event('change', {bubbles: true}));
    await fixture.whenStable();
    (Array.from(popup.querySelectorAll<HTMLButtonElement>('button')).find(button => button.textContent?.includes('Linhas visíveis'))!).click();
    await fixture.whenStable();
    expect(fixture.componentInstance.dataSource.data.map(row => row['enabled'])).toEqual([true, true]);
    expect(changes).toHaveLength(2);
    expect(document.querySelector('nifty-grid-bulk-switcher-options')).toBeNull();
    expect(header.getAttribute('aria-sort')).toBe('none');
  });

  it('recalculates, formats, filters and sorts a read-only derived column', async () => {
    const amount: IGridColumn = {field: 'installment', columnDef: 'installment', text: 'Parcela', type: 'currency', editable: true};
    const duration: IGridColumn = {field: 'duration', columnDef: 'duration', text: 'Duração', type: 'text', editable: true, options: {inline: true}};
    const total: IGridColumn = {
      field: 'courseTotal', columnDef: 'courseTotal', text: 'Total do curso', type: 'currency', sort: true, editable: true,
      valueGetter: row => Number(row['installment'] ?? 0) * Number(row['duration'] ?? 0),
    };
    const source = [
      {id: 'a', installment: 100, duration: 12},
      {id: 'b', installment: 80, duration: 10},
    ];
    const fixture = TestBed.createComponent(GridTableComponent);
    fixture.componentRef.setInput('columns', [amount, duration, total]);
    fixture.componentRef.setInput('data', source);
    fixture.autoDetectChanges();
    await fixture.whenStable();
    const grid = fixture.componentInstance;
    expect(grid.canEditColumn(total)).toBe(false);
    const totalCells = fixture.nativeElement.querySelectorAll('.cdk-column-courseTotal grid-currency-cell');
    expect(totalCells[0].textContent).toContain('1.200,00');
    expect(totalCells[1].textContent).toContain('800,00');

    (fixture.nativeElement.querySelector('[data-column-def="courseTotal"] .nifty-cell-header') as HTMLElement).click();
    await fixture.whenStable();
    expect(grid.renderedRows().map(row => row.id)).toEqual(['b', 'a']);

    grid.dataSource.store.setFilter('1200');
    await fixture.whenStable();
    expect(grid.renderedRows().map(row => row.id)).toEqual(['a']);
    grid.dataSource.store.setFilter('');
    grid.handleItemChange({field: 'installment', value: 200}, grid.dataSource.data[0], amount);
    await fixture.whenStable();
    expect(grid.dataSource.data[0]['courseTotal']).toBeUndefined();
    expect(source[0].installment).toBe(100);
    expect(fixture.nativeElement.querySelector('[data-row-id="a"] .cdk-column-courseTotal grid-currency-cell').textContent).toContain('2.400,00');
  });

  it('updates sticky offsets after sizing and restores the original width on cancel', async () => {
    const fixture = await create();
    const grid = fixture.componentInstance;
    fixture.componentRef.setInput('columns', columns.map((column, i) => ({...column, sticky: i < 2, width: i === 0 ? '180px' : '150px'})));
    await fixture.whenStable();
    grid.resizeColumn(columns[0], {width: 180, phase: 'start'});
    grid.resizeColumn(columns[0], {width: 220, phase: 'move'});
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('[data-column-def="amount"]').style.left).toBe('220px');
    grid.resizeColumn(columns[0], {width: 220, phase: 'cancel'});
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('[data-column-def="amount"]').style.left).toBe('180px');
  });

  it('aligns expanded subtable sticky columns from rendered widths before any resize', async () => {
    const fixture = await create('', true);
    const stickyColumns: IGridColumn[] = [
      {field: 'unit', columnDef: 'unit', text: 'Unidade', type: 'text', sticky: true, minWidth: 180},
      {field: 'course', columnDef: 'course', text: 'Curso', type: 'text', sticky: true, minWidth: 120},
      {field: 'statusText', columnDef: 'statusText', text: 'Situação', type: 'text', minWidth: 100},
    ];
    fixture.componentRef.setInput('columns', stickyColumns);
    fixture.componentRef.setInput('sub-columns', stickyColumns);
    fixture.componentRef.setInput('data', [{
      id: '1', unit: 'Campus A', course: 'Engenharia', open: true,
      items: [{id: 'child', unit: 'Campus A', course: 'Engenharia'}],
    }]);

    for (const block of await fixture.getDeferBlocks()) await block.render(DeferBlockState.Complete);
    await fixture.whenStable();

    const grid = fixture.componentInstance;
    const sub = grid.subGrids()[0];
    const mainRoot = fixture.nativeElement.querySelector('cdk-table.grid-table') as HTMLElement;
    const subRoot = fixture.nativeElement.querySelector('cdk-table.grid-sub-table') as HTMLElement;
    const mainUnit = mainRoot.querySelector(':scope > .ngt-header-row > [data-column-def="unit"]') as HTMLElement;
    const subUnit = subRoot.querySelector(':scope > .ngt-header-row > [data-column-def="unit"]') as HTMLElement;
    vi.spyOn(mainUnit, 'getBoundingClientRect').mockReturnValue({width: 260} as DOMRect);
    vi.spyOn(subUnit, 'getBoundingClientRect').mockReturnValue({width: 224} as DOMRect);

    (grid as any).measureStickyColumnWidths(mainRoot, ['unit', 'course']);
    (sub as any).measureStickyColumnWidths(subRoot, ['unit', 'course']);
    await fixture.whenStable();

    const mainCourse = mainRoot.querySelector(':scope > .ngt-header-row > [data-column-def="course"]') as HTMLElement;
    const subCourse = subRoot.querySelector(':scope > .ngt-header-row > [data-column-def="course"]') as HTMLElement;
    expect(mainCourse.style.left).toBe('260px');
    expect(subCourse.style.left).toBe('260px');
    expect(grid.columnSizing.widths().size).toBe(0);
    expect(sub.columnSizing.widths().size).toBe(0);
  });

  it('fills the available width when only part of the columns has a configured size', async () => {
    const fixture = await create();
    fixture.componentRef.setInput('columns', [
      {...columns[0], width: '220px'},
      {...columns[1]},
      {...columns[2]},
    ]);
    await fixture.whenStable();

    const table = fixture.nativeElement.querySelector('cdk-table.grid-table');
    const name = fixture.nativeElement.querySelector('[data-column-def="name"]');
    const amount = fixture.nativeElement.querySelector('[data-column-def="amount"]');
    expect(table.getAttribute('data-ngt-column-layout')).toBe('fluid');
    expect(name.style.width).toBe('220px');
    expect(name.style.flex).toContain('0 0 auto');
    expect(amount.style.flex).toContain('1 0');
  });

  it('shows search and reload by default and allows hiding them in the main and sub grids', async () => {
    const fixture = await create('', true);
    for (const block of await fixture.getDeferBlocks()) await block.render(DeferBlockState.Complete);
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector(':scope > .ngt-toolbar .ngt-search')).toBeTruthy();
    expect(fixture.nativeElement.querySelector(':scope > .ngt-toolbar [aria-label="Recarregar tabela"]')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('nifty-grid-sub-table .ngt-search')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('nifty-grid-sub-table [aria-label="Recarregar sub-table"]')).toBeTruthy();

    fixture.componentRef.setInput('show-search', false);
    fixture.componentRef.setInput('show-reload', false);
    fixture.componentRef.setInput('show-sub-search', false);
    fixture.componentRef.setInput('show-sub-reload', false);
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector(':scope > .ngt-toolbar .ngt-search')).toBeNull();
    expect(fixture.nativeElement.querySelector(':scope > .ngt-toolbar [aria-label="Recarregar tabela"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('nifty-grid-sub-table .ngt-search')).toBeNull();
    expect(fixture.nativeElement.querySelector('nifty-grid-sub-table [aria-label="Recarregar sub-table"]')).toBeNull();
  });

  it('respects exact configured widths when every visible column has one', async () => {
    const fixture = await create();
    fixture.componentRef.setInput('columns', columns.slice(0, 3).map((column, index) => ({...column, width: `${120 + index * 20}px`})));
    await fixture.whenStable();

    const table = fixture.nativeElement.querySelector('cdk-table.grid-table');
    const name = fixture.nativeElement.querySelector('[data-column-def="name"]');
    expect(table.getAttribute('data-ngt-column-layout')).toBe('fixed');
    expect(name.style.width).toBe('120px');
    expect(name.style.flex).toBe('0 0 auto');
  });

  it('has no resize handles unless resizable-columns is enabled', async () => {
    const fixture = await create();
    expect(fixture.nativeElement.querySelector('.ngt-column-resize-handle')).toBeNull();
  });

  it('marks the soft appearance as a static table with hover rows', async () => {
    const fixture = await create();
    fixture.componentRef.setInput('appearance', 'soft');
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.getAttribute('data-ngt-appearance')).toBe('soft');
    expect(root.getAttribute('data-ngt-static-table')).toBe('true');
    expect(root.getAttribute('data-ngt-hover')).toBe('true');
    expect(root.querySelector('.ngt-pagination__summary')).toBeNull();
  });

  it('shows the card appearance with hover rows and the pagination range', async () => {
    const fixture = await create();
    fixture.componentRef.setInput('appearance', 'card');
    fixture.componentRef.setInput('per-page', 2);
    fixture.componentRef.setInput('data', ['A', 'B', 'C', 'D', 'E'].map((name, i) => ({id: String(i + 1), name, amount: i, status: 'ATIVO', enabled: true, comments: []})));
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.getAttribute('data-ngt-appearance')).toBe('card');
    expect(root.getAttribute('data-ngt-static-table')).toBe('true');
    expect(root.getAttribute('data-ngt-hover')).toBe('true');
    expect(root.querySelector('.ngt-pagination__summary')?.textContent?.trim()).toBe('1–2 de 5');

    fixture.componentInstance.paginator()!.page.set(3);
    await fixture.whenStable();
    expect(root.querySelector('.ngt-pagination__summary')?.textContent?.trim()).toBe('5–5 de 5');
  });

  it('shows the pagination range on request and hides it in card when turned off', async () => {
    const fixture = await create();
    fixture.componentRef.setInput('pagination-summary', true);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('.ngt-pagination__summary')?.textContent?.trim()).toBe('1–1 de 1');

    fixture.componentRef.setInput('appearance', 'card');
    fixture.componentRef.setInput('pagination-summary', false);
    await fixture.whenStable();
    expect(root.querySelector('.ngt-pagination__summary')).toBeNull();
  });

  it('lets each row choose its sub-table columns with sub-columns-for', async () => {
    const fixture = await create('', true);
    const grid = fixture.componentInstance;
    const pedidos: unknown[] = [];
    const porLinha = (row: IGridRow, todas: IGridColumn[]) => {
      pedidos.push(row['id']);
      return todas.filter(column => column.columnDef === 'name');
    };
    fixture.componentRef.setInput('sub-columns-for', porLinha);
    await fixture.whenStable();
    const cabecalho = [...fixture.nativeElement.querySelectorAll('.ngt-sub-table .ngt-header-cell')]
      .map((cell: Element) => cell.getAttribute('data-column-def')).filter(Boolean);
    expect(cabecalho).toEqual(['name']);

    const linha = grid.data()[0] as IGridRow;
    expect(grid.subColumnsOf(linha)).toBe(grid.subColumnsOf(linha));
    expect(pedidos.filter(id => id === linha['id']).length).toBe(1);

    fixture.componentRef.setInput('sub-columns-for', null);
    await fixture.whenStable();
    expect(grid.subColumnsOf(linha)).toBe(grid.configuredSubColumns());
  });

  it('resizes header and body together without mutating the column definitions or sorting', async () => {
    const fixture = await create();
    const grid = fixture.componentInstance;
    fixture.componentRef.setInput('resizable-columns', true);
    await fixture.whenStable();
    const resized: any[] = [];
    grid.columnResized.subscribe(event => resized.push(event));
    const handle = fixture.nativeElement.querySelector('[data-column-def="name"] .ngt-column-resize-handle');
    handle.dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowRight', bubbles: true}));
    await fixture.whenStable();
    const header = fixture.nativeElement.querySelector('[data-column-def="name"]');
    const cell = fixture.nativeElement.querySelector('cdk-row .cdk-column-name');
    expect(header.style.width).toBe('80px');
    expect(cell.style.width).toBe('80px');
    expect(columns[0].width).toBeUndefined();
    expect(resized.length).toBe(1);
    expect(grid.sort()?.active ?? '').toBe('');
    fixture.componentRef.setInput('resizable-columns', false);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('.ngt-column-resize-handle')).toBeNull();
  });

  it('serializes writes to the same cell and keeps newer values after an older response', async () => {
    const fixture = await create();
    const writes: {request: any; result: Subject<unknown>}[] = [];
    fixture.componentRef.setInput('persist-cell', (request: any) => {
      const result = new Subject<unknown>();
      writes.push({request, result});
      return result;
    });
    fixture.componentRef.setInput('persist-debounce-ms', 0);
    await fixture.whenStable();
    const grid = fixture.componentInstance;
    const row = grid.dataSource.data[0];
    grid.handleItemChange({field: 'amount', value: 20}, row, columns[1]);
    await vi.waitFor(() => expect(writes.length).toBe(1));
    grid.handleItemChange({field: 'amount', value: 30}, row, columns[1]);
    expect(writes[0].request.previousValue).toBe(10);
    writes[0].result.next({ok: true});
    writes[0].result.complete();
    await vi.waitFor(() => expect(writes.length).toBe(2));
    expect(writes[1].request.value).toBe(30);
    expect(writes[1].request.previousValue).toBe(20);
    writes[1].result.next({ok: true});
    writes[1].result.complete();
    await fixture.whenStable();
    expect(grid.dataSource.data[0]['amount']).toBe(30);
    expect(grid.isCellSaving(grid.dataSource.data[0], columns[1])).toBe(false);
  });

  it('returns from API mode to local data', async () => {
    const fixture = await create('/api/courses');
    fixture.componentRef.setInput('endpoint', '');
    await fixture.whenStable();
    expect(fixture.componentInstance.dataSource.data[0]['name']).toBe('Curso');
  });

  it('reloads when the API endpoint changes', async () => {
    const fixture = await create('/api/courses');
    fixture.componentRef.setInput('endpoint', '/api/other-courses');
    fixture.detectChanges();
    httpMock.expectOne(request => request.url === '/api/other-courses').flush({items: [{id: '2', name: 'Outro'}], totalItems: 1});
    await fixture.whenStable();
    expect(fixture.componentInstance.dataSource.data[0]['name']).toBe('Outro');
  });

  it('reports API persistence errors without losing the edited value', async () => {
    const fixture = await create('/api/courses');
    fixture.componentRef.setInput('persist-config', {endpoint: '/api/courses/:id', method: 'patch', bodyMode: 'columns'});
    fixture.componentRef.setInput('persist-debounce-ms', 0);
    await fixture.whenStable();
    const grid = fixture.componentInstance;
    grid.handleItemChange({field: 'amount', value: 77.5}, grid.dataSource.data[0], columns[1]);
    await vi.waitFor(() => {
      const request = httpMock.expectOne(request => request.url === '/api/courses/1');
      expect(request.request.method).toBe('PATCH');
      request.flush({message: 'Não autorizado'}, {status: 403, statusText: 'Forbidden'});
    });
    await fixture.whenStable();
    expect(grid.isCellError(grid.dataSource.data[0], columns[1])).toBe(true);
    expect(grid.isCellSaving(grid.dataSource.data[0], columns[1])).toBe(false);
    expect(grid.dataSource.data[0]['amount']).toBe(77.5);
  });

  it('loads and updates through the opt-in REST remote adapter', async () => {
    const fixture = TestBed.createComponent(GridTableComponent);
    fixture.componentRef.setInput('columns', columns);
    fixture.componentRef.setInput('remote', {
      endpoint: '/rest/courses',
      dialect: 'json-server',
      headers: {'X-Tenant': 'academic'},
    });
    fixture.componentRef.setInput('persist-debounce-ms', 0);
    fixture.autoDetectChanges();
    const load = httpMock.expectOne(request => request.url === '/rest/courses');
    expect(load.request.method).toBe('GET');
    expect(load.request.headers.get('X-Tenant')).toBe('academic');
    expect(load.request.params.get('_page')).toBe('1');
    load.flush([{id: '1', name: 'API', amount: 10}], {headers: {'X-Total-Count': '25'}});
    await fixture.whenStable();
    const grid = fixture.componentInstance;
    expect(grid.totalItems()).toBe(25);
    grid.handleItemChange({field: 'amount', value: 42}, grid.dataSource.data[0], columns[1]);
    await vi.waitFor(() => {
      const request = httpMock.expectOne('/rest/courses/1');
      expect(request.request.method).toBe('PATCH');
      expect(request.request.headers.get('X-Tenant')).toBe('academic');
      expect(request.request.body).toEqual({amount: 42});
      request.flush({id: '1', name: 'API', amount: 42});
    });
    await fixture.whenStable();
    expect(grid.dataSource.data[0]['amount']).toBe(42);
    expect(grid.isCellSaving(grid.dataSource.data[0], columns[1])).toBe(false);
  });

  it('accepts a custom data source adapter without requiring an endpoint input', async () => {
    const adapter = {
      load: vi.fn(() => of({items: [{id: '1', name: 'Custom', amount: 10}], totalItems: 1})),
      update: vi.fn((id: string | number, changes: any) => of({id, name: 'Custom', amount: changes.amount})),
    };
    const fixture = TestBed.createComponent(GridTableComponent);
    fixture.componentRef.setInput('columns', columns);
    fixture.componentRef.setInput('data-source', adapter);
    fixture.componentRef.setInput('persist-debounce-ms', 0);
    fixture.autoDetectChanges();
    await fixture.whenStable();
    expect(adapter.load).toHaveBeenCalledOnce();
    const grid = fixture.componentInstance;
    expect(grid.dataSource.data[0]['name']).toBe('Custom');
    grid.handleItemChange({field: 'amount', value: 55}, grid.dataSource.data[0], columns[1]);
    await vi.waitFor(() => expect(adapter.update).toHaveBeenCalledOnce());
    expect(adapter.update).toHaveBeenCalledWith('1', {amount: 55}, expect.objectContaining({amount: 55}));
  });

  it('builds the grid from a bootstrap endpoint with settings, preferences and first page', async () => {
    const fixture = TestBed.createComponent(GridTableComponent);
    fixture.componentRef.setInput('bootstrap-endpoint', '/grid-bootstrap/courses');
    fixture.componentRef.setInput('configuration-headers', {'X-Tenant': 'academic'});
    fixture.autoDetectChanges();
    const request = httpMock.expectOne('/grid-bootstrap/courses');
    expect(request.request.headers.get('X-Tenant')).toBe('academic');
    request.flush({
      definition: {
        key: 'courses',
        columns: [{field: 'name', columnDef: 'name', text: 'Curso', type: 'text', width: '200px'}],
      },
      settings: {theme: 'purple', appearance: 'clean', headerStyle: 'muted'},
      preferences: {density: 'compact', columnWidths: {name: 260}},
      page: {items: [{id: '1', name: 'ADS'}], totalItems: 1},
    });
    await fixture.whenStable();
    expect(fixture.componentInstance.configuredColumns().map(column => column.columnDef)).toEqual(['name']);
    expect(fixture.nativeElement.getAttribute('data-ngt-theme')).toBe('purple');
    expect(fixture.nativeElement.getAttribute('data-ngt-appearance')).toBe('clean');
    expect(fixture.nativeElement.getAttribute('data-ngt-density')).toBe('compact');
    expect(fixture.componentInstance.dataSource.data[0]['name']).toBe('ADS');
    expect(fixture.nativeElement.querySelector('[data-column-def="name"]').style.width).toBe('260px');
  });

  it('loads named person catalogs with response paths and headers', async () => {
    const fixture = TestBed.createComponent(GridTableComponent);
    fixture.componentRef.setInput('columns', [{
      field: 'ownerId', columnDef: 'owner', text: 'Responsável', type: 'person',
      options: {catalog: 'users', valueField: 'id', labelField: 'name'},
    }]);
    fixture.componentRef.setInput('catalogs', {
      users: {endpoint: '/catalogs/users', itemsPath: 'payload.items', headers: {'X-Tenant': 'academic'}},
    });
    fixture.componentRef.setInput('data', [{id: '1', ownerId: 'u1'}]);
    fixture.autoDetectChanges();
    const request = httpMock.expectOne('/catalogs/users');
    expect(request.request.headers.get('X-Tenant')).toBe('academic');
    request.flush({payload: {items: [{id: 'u1', name: 'Ana Souza'}]}});
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('Ana Souza');
  });

  it('uses the bootstrap first page without a duplicate load and resets an old page number', async () => {
    const fixture = TestBed.createComponent(GridTableComponent);
    fixture.componentRef.setInput('columns', columns);
    fixture.componentRef.setInput('remote', {endpoint: '/rest/courses'});
    fixture.autoDetectChanges();
    httpMock.expectOne(request => request.url === '/rest/courses').flush({items: [{id: '1', name: 'First'}], totalItems: 50});
    await fixture.whenStable();
    fixture.componentInstance.paginator()!.selectPage(2);
    await fixture.whenStable();
    httpMock.expectOne(request => request.url === '/rest/courses').flush({items: [{id: '6', name: 'Second'}], totalItems: 50});
    fixture.componentRef.setInput('bootstrap-endpoint', '/bootstrap');
    fixture.detectChanges();
    httpMock.expectOne('/bootstrap').flush({page: {items: [{id: '1', name: 'Bootstrap first'}], totalItems: 50}});
    await fixture.whenStable();
    expect(fixture.componentInstance.paginator()!.page()).toBe(1);
    expect(fixture.componentInstance.dataSource.data[0]['name']).toBe('Bootstrap first');
    httpMock.expectNone(request => request.url === '/rest/courses');
  });

  it('waits for the remote schema before applying visible-column preferences', async () => {
    const fixture = TestBed.createComponent(GridTableComponent);
    fixture.componentRef.setInput('columns', [{field: 'total', columnDef: 'total', text: 'Total', type: 'currency', valueGetter: () => 10}]);
    fixture.componentRef.setInput('remote', {endpoint: '/rest/courses'});
    fixture.componentRef.setInput('definition-endpoint', '/definition');
    fixture.componentRef.setInput('preferences-endpoint', '/preferences');
    fixture.componentRef.setInput('table-key', 'schema-test');
    fixture.autoDetectChanges();
    httpMock.expectNone('/preferences');
    httpMock.expectOne('/definition').flush({key: 'schema-test', columns});
    await fixture.whenStable();
    httpMock.expectOne('/preferences').flush({visibleColumns: ['name', 'comments', 'total']});
    await fixture.whenStable();
    httpMock.expectOne(request => request.url === '/rest/courses').flush({items: [{id: '1', name: 'Curso', comments: []}], totalItems: 1});
    await fixture.whenStable();
    expect(fixture.componentInstance.displayedColumns()).toEqual(['name', 'comments', 'total']);
    expect(fixture.nativeElement.querySelector('grid-comment-cell')).toBeTruthy();
  });

  it('shows columns added after the preferences were saved, keeping the ones the user hid', async () => {
    const fixture = TestBed.createComponent(GridTableComponent);
    fixture.componentRef.setInput('columns', [{field: 'total', columnDef: 'total', text: 'Total', type: 'currency', valueGetter: () => 10}]);
    fixture.componentRef.setInput('remote', {endpoint: '/rest/courses'});
    fixture.componentRef.setInput('definition-endpoint', '/definition');
    fixture.componentRef.setInput('preferences-endpoint', '/preferences');
    fixture.componentRef.setInput('table-key', 'known-columns-test');
    fixture.autoDetectChanges();
    httpMock.expectOne('/definition').flush({key: 'known-columns-test', columns});
    await fixture.whenStable();
    const known = columns.map(column => column.columnDef);
    const visible = known.filter(def => def !== 'comments');
    httpMock.expectOne('/preferences').flush({visibleColumns: visible, knownColumns: known});
    await fixture.whenStable();
    httpMock.expectOne(request => request.url === '/rest/courses').flush({items: [{id: '1', name: 'Curso', comments: []}], totalItems: 1});
    await fixture.whenStable();
    // "comments" foi ocultada pelo usuário e continua oculta; "total" é nova e aparece
    expect(fixture.componentInstance.displayedColumns()).toEqual([...visible, 'total']);
  });

  it('keeps the aside in the body and allows opening it on the left', async () => {
    const fixture = await create();
    const target = document.createElement('div');
    target.id = 'comments-target';
    document.body.appendChild(target);
    fixture.componentRef.setInput('comments-append-to', '#comments-target');
    fixture.componentRef.setInput('aside-side', 'left');
    await fixture.whenStable();
    fixture.nativeElement.querySelector('grid-comment-cell').click();
    await fixture.whenStable();
    expect(target.querySelector('aside')).toBeNull();
    expect(document.querySelector('.cdk-overlay-container .grid-comment-editor')).toBeTruthy();
    expect(document.querySelector('.grid-edit-cell-aside--left')).toBeTruthy();
    fixture.destroy();
    target.remove();
  });

  it('opens activities alone and comments with activities in the combined column', async () => {
    const fixture = await create();
    fixture.componentRef.setInput('columns', [
      {field: 'activities', columnDef: 'activities', text: 'Atividades', type: 'activities'},
      {field: 'comments', columnDef: 'details', text: 'Detalhes', type: 'details'},
    ]);
    await fixture.whenStable();
    const icons = fixture.nativeElement.querySelectorAll('grid-details-cell');
    expect(icons).toHaveLength(2);
    icons[0].click();
    await fixture.whenStable();
    expect(document.querySelector('#ngt-activities-tab')).toBeTruthy();
    expect(document.querySelector('#ngt-comments-tab')).toBeNull();
    (document.querySelector('.grid-comment-editor [aria-label="Fechar"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    icons[1].click();
    await fixture.whenStable();
    expect(document.querySelector('#ngt-activities-tab')).toBeTruthy();
    expect(document.querySelector('#ngt-comments-tab')).toBeTruthy();
    fixture.destroy();
  });

  it('renders a custom Angular component in the details aside with the selected row', async () => {
    const fixture = await create();
    fixture.componentRef.setInput('row-details', {
      customTab: {label: 'Ficha', component: TestGridDetailComponent, inputs: (row: IGridRow) => ({item: row})},
    });
    await fixture.whenStable();
    fixture.nativeElement.querySelector('grid-comment-cell').click();
    await fixture.whenStable();
    document.querySelector<HTMLButtonElement>('#ngt-custom-tab')!.click();
    await fixture.whenStable();
    expect(document.querySelector('.grid-comment-editor__custom-panel .custom-detail')?.textContent).toBe('Curso');
    fixture.destroy();
  });

  it('adds optional selection and comment utility columns to subtables', async () => {
    const fixture = await create('', true);
    fixture.componentRef.setInput('sub-columns', columns.filter(column => column.type !== 'comment'));
    fixture.componentRef.setInput('sub-row-selection', true);
    fixture.componentRef.setInput('comment-sub-item', true);
    const selections: any[] = [];
    fixture.componentInstance.subSelectionChanged.subscribe(event => selections.push(event));
    const blocks = await fixture.getDeferBlocks();
    for (const block of blocks) await block.render(DeferBlockState.Complete);
    await fixture.whenStable();
    const sub = fixture.componentInstance.subGrids()[0];
    expect(sub.renderColumns().slice(0, 2).map(column => column.options?.utility)).toEqual(['selection', 'comment']);
    const checkboxes = fixture.nativeElement.querySelectorAll('nifty-grid-sub-table .ngt-selection-checkbox');
    expect(checkboxes.length).toBe(2);
    expect(checkboxes[0].getAttribute('aria-label')).toContain('todas');
    checkboxes[1].click();
    await fixture.whenStable();
    expect(selections).toHaveLength(1);
    expect(selections[0].parentRow.id).toBe('1');
    expect(selections[0].selectedRows.map((row: IGridRow) => row.id)).toEqual(['child']);
    expect(fixture.nativeElement.querySelector('nifty-grid-sub-table grid-comment-cell')).toBeTruthy();
    fixture.nativeElement.querySelector('nifty-grid-sub-table grid-comment-cell').click();
    await fixture.whenStable();
    expect(document.querySelector('.grid-comment-editor')).toBeTruthy();
    (document.querySelector('.grid-comment-editor [aria-label="Fechar"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.componentRef.setInput('sub-row-selection', false);
    fixture.componentRef.setInput('comment-sub-item', false);
    await fixture.whenStable();
    expect(sub.renderColumns().some(column => column.options?.utility)).toBe(false);
    expect(fixture.nativeElement.querySelector('nifty-grid-sub-table .ngt-selection-checkbox')).toBeNull();
    expect(fixture.nativeElement.querySelector('nifty-grid-sub-table grid-comment-cell')).toBeNull();
  });

  it('loads and persists subtable rows through sub-remote adapters', async () => {
    const fixture = await create('', true);
    fixture.componentRef.setInput('sub-remote', {
      endpoint: '/rest/classes', dialect: 'json-server', headers: {'X-Tenant': 'academic'},
    });
    fixture.componentRef.setInput('sub-persist-debounce-ms', 0);
    const blocks = await fixture.getDeferBlocks();
    for (const block of blocks) await block.render(DeferBlockState.Complete);
    const load = httpMock.expectOne(request => request.url === '/rest/classes');
    expect(load.request.headers.get('X-Tenant')).toBe('academic');
    load.flush([{id: 'class-1', name: 'Turma remota', amount: 10}], {headers: {'X-Total-Count': '1'}});
    await fixture.whenStable();
    const sub = fixture.componentInstance.subGrids()[0];
    expect(sub.dataSource.data[0]['name']).toBe('Turma remota');
    sub.handleItemChange({field: 'amount', value: 30}, sub.dataSource.data[0], columns[1]);
    await vi.waitFor(() => {
      const request = httpMock.expectOne('/rest/classes/class-1');
      expect(request.request.method).toBe('PATCH');
      expect(request.request.body).toEqual({amount: 30});
      request.flush({id: 'class-1', name: 'Turma remota', amount: 30});
    });
    expect(sub.dataSource.data[0]['amount']).toBe(30);
    expect(fixture.componentInstance.dataSource.data[0]['items'][0]['id']).toBe('child');
    expect(fixture.componentInstance.dataSource.data[0]['open']).toBe(true);
    expect(sub.isRowEdited(sub.dataSource.data[0])).toBe(true);
    expect(fixture.nativeElement.querySelector('nifty-grid-sub-table .ngt-sub-row[data-edited="true"]')).toBeTruthy();
  });

  it('preserves local sub-table changes when the parent row is edited', async () => {
    const fixture = await create('', true);
    const blocks = await fixture.getDeferBlocks();
    expect(blocks.length).toBeGreaterThan(0);
    for (const block of blocks) await block.render(DeferBlockState.Complete);
    await fixture.whenStable();
    const grid = fixture.componentInstance;
    const sub = grid.subGrids()[0];
    expect(sub).toBeTruthy();
    expect(sub.showConnector()).toBe(true);
    expect(sub.displayedColumns()[0]).toBe('arrow');
    fixture.componentRef.setInput('subtable-connectors', false);
    await fixture.whenStable();
    expect(sub.showConnector()).toBe(false);
    expect(sub.displayedColumns()).not.toContain('arrow');
    fixture.componentRef.setInput('subtable-connectors', true);
    await fixture.whenStable();
    fixture.componentRef.setInput('appearance', 'clean');
    await fixture.whenStable();
    expect(sub.showConnector()).toBe(true);
    expect(sub.displayedColumns()[0]).toBe('arrow');
    fixture.componentRef.setInput('subtable-connectors', false);
    await fixture.whenStable();
    expect(sub.showConnector()).toBe(false);
    expect(sub.displayedColumns()).not.toContain('arrow');
    sub.handleItemChange({field: 'amount', value: 25}, sub.dataSource.data[0], columns[1]);
    await fixture.whenStable();
    grid.handleItemChange({field: 'name', value: 'Novo nome'}, grid.dataSource.data[0], columns[0]);
    await fixture.whenStable();
    expect(grid.dataSource.data[0]['items'][0]['amount']).toBe(25);
    expect(grid.subGrids()[0].dataSource.data[0]['amount']).toBe(25);
    const events: any[] = [];
    grid.columnResized.subscribe(event => events.push(event));
    sub.resizeColumn(columns[0], {width: 190, phase: 'end'});
    await fixture.whenStable();
    expect(sub.columnSizing.widths().get('name')).toBe(190);
    expect(grid.columnSizing.widths().has('name')).toBe(false);
    expect(events[0].parentRow.id).toBe('1');
  });

  it('keeps an expanded sub-table open when an edit recreates the input rows', async () => {
    const fixture = await create('', true);
    for (const block of await fixture.getDeferBlocks()) await block.render(DeferBlockState.Complete);
    await fixture.whenStable();

    const grid = fixture.componentInstance;
    const sub = grid.subGrids()[0];
    grid.itemChanged.subscribe(() => fixture.componentRef.setInput('data', [{
      id: '1', name: 'Curso recomposto',
      items: [{id: 'child', name: 'Turma', amount: 25}],
    }]));

    sub.handleItemChange({field: 'amount', value: 25}, sub.dataSource.data[0], columns[1]);
    await fixture.whenStable();

    expect(grid.dataSource.data[0]['open']).toBe(true);
    expect(grid.dataSource.data[0]['name']).toBe('Curso recomposto');
    expect(grid.subGrids()).toHaveLength(1);
    expect(fixture.nativeElement.querySelector('.ngt-detail-row--open')).toBeTruthy();
  });

  it('records edits before opening the aside and restores local comments/history on recreation', async () => {
    const fixture = await create();
    fixture.componentRef.setInput('table-key', 'local-details-integration');
    fixture.componentRef.setInput('columns', columns.map(column => column.type === 'comment' ? {...column, type: 'details'} : column));
    await fixture.whenStable();
    const grid = fixture.componentInstance;
    grid.handleItemChange({field: 'name', value: 'Novo curso'}, grid.dataSource.data[0], columns[0]);
    grid.handleItemChange({field: 'name', value: 'Novo curso'}, grid.dataSource.data[0], columns[0]);
    grid.handleStatusChange(true, grid.dataSource.data[0], columns[3]);
    await fixture.whenStable();
    expect(grid.dataSource.data[0]['activities']).toHaveLength(2);
    fixture.nativeElement.querySelector('grid-details-cell').click();
    await fixture.whenStable();
    document.querySelector<HTMLButtonElement>('#ngt-activities-tab')!.click();
    await fixture.whenStable();
    expect(document.querySelector('.grid-comment-editor')!.textContent).toContain('alterou Nome');
    document.querySelector<HTMLButtonElement>('#ngt-comments-tab')!.click();
    await fixture.whenStable();
    const textarea = document.querySelector<HTMLTextAreaElement>('[aria-label="Novo comentário"]')!;
    textarea.value = 'Persistir após recarregar';
    textarea.dispatchEvent(new Event('input', {bubbles: true}));
    await fixture.whenStable();
    textarea.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', ctrlKey: true, bubbles: true}));
    await fixture.whenStable();
    fixture.destroy();
    const next = await create();
    next.componentRef.setInput('table-key', 'local-details-integration');
    next.componentRef.setInput('columns', columns.map(column => column.type === 'comment' ? {...column, type: 'details'} : column));
    await next.whenStable();
    expect(next.componentInstance.dataSource.data[0]['activities']).toHaveLength(3);
    expect(next.componentInstance.dataSource.data[0].comments?.[0].text).toBe('Persistir após recarregar');
    expect(next.nativeElement.querySelector('grid-details-cell').textContent).toContain('4');
  });

  it('sends an activity to its own API for a main and a subtable edit', async () => {
    const fixture = await create('', true);
    fixture.componentRef.setInput('table-key', 'api-details');
    fixture.componentRef.setInput('row-details', {activities: {endpoint: '/activities'}, comments: {endpoint: '/comments'}});
    for (const block of await fixture.getDeferBlocks()) await block.render(DeferBlockState.Complete);
    await fixture.whenStable();
    const grid = fixture.componentInstance;
    grid.handleItemChange({field: 'name', value: 'Pai editado'}, grid.dataSource.data[0], columns[0]);
    const main = httpMock.expectOne('/activities');
    expect(main.request.body).toMatchObject({tableKey: 'api-details', rowId: '1', parentRowId: '', field: 'name'});
    main.flush({...main.request.body, id: 'main-activity'});
    const sub = grid.subGrids()[0];
    sub.handleItemChange({field: 'name', value: 'Filho editado'}, sub.dataSource.data[0], columns[0]);
    const child = httpMock.expectOne('/activities');
    expect(child.request.body).toMatchObject({tableKey: 'api-details:sub', rowId: 'child', parentRowId: '1', field: 'name'});
    child.flush({...child.request.body, id: 'child-activity'});
    await fixture.whenStable();
    expect(sub.dataSource.data[0]['activities'][0].id).toBe('child-activity');
    expect(grid.dataSource.data[0]['activities'][0].id).toBe('main-activity');
  });

  it('expands remote-only children and reuses a row factory across change detection', async () => {
    const fixture = TestBed.createComponent(GridTableComponent);
    const factory = vi.fn((row: IGridRow) => ({endpoint: `/courses/${row.id}/classes`, headers: {'X-Tenant': 'test'}}));
    fixture.componentRef.setInput('columns', columns);
    fixture.componentRef.setInput('sub-columns', columns);
    fixture.componentRef.setInput('has-sub-items', true);
    fixture.componentRef.setInput('sub-remote', factory);
    fixture.componentRef.setInput('data', [{id: '1', name: 'Sem filhos locais'}]);
    fixture.autoDetectChanges();
    await fixture.whenStable();
    const toggle = fixture.nativeElement.querySelector('.nifty-flex-collapse');
    expect(toggle).toBeTruthy();
    httpMock.expectNone(request => request.url.includes('/classes'));
    toggle.click();
    for (const block of await fixture.getDeferBlocks()) await block.render(DeferBlockState.Complete);
    const load = httpMock.expectOne(request => request.url === '/courses/1/classes');
    expect(load.request.headers.get('X-Tenant')).toBe('test');
    load.flush({items: [{id: 'child', name: 'Remota'}], totalItems: 1});
    await fixture.whenStable();
    const before = factory.mock.calls.length;
    fixture.detectChanges();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(factory.mock.calls.length).toBe(before);
    httpMock.expectNone(request => request.url.includes('/classes'));
    expect(fixture.nativeElement.querySelector('.ngt-sub-row').textContent).toContain('Remota');
  });

  it('shows a remote subtable load failure and recovers through retry', async () => {
    const fixture = await create('', true);
    fixture.componentRef.setInput('sub-remote', {endpoint: '/rest/classes'});
    for (const block of await fixture.getDeferBlocks()) await block.render(DeferBlockState.Complete);
    httpMock.expectOne(request => request.url === '/rest/classes')
      .flush({message: 'Falha temporária'}, {status: 503, statusText: 'Unavailable'});
    await fixture.whenStable();
    const subRoot = fixture.nativeElement.querySelector('nifty-grid-sub-table');
    expect(subRoot.querySelector('[role="alert"]').textContent).toContain('Falha temporária');
    expect(subRoot.querySelector('[role="grid"]').getAttribute('aria-busy')).toBe('false');
    subRoot.querySelector('[role="alert"] button').click();
    httpMock.expectOne(request => request.url === '/rest/classes').flush({items: [{id: 'recovered', name: 'Recuperada'}], totalItems: 1});
    await fixture.whenStable();
    expect(subRoot.querySelector('[role="alert"]')).toBeNull();
    expect(subRoot.querySelector('.ngt-sub-row').textContent).toContain('Recuperada');
  });
});
