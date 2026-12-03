import {TestBed} from '@angular/core/testing';
import {GridCommentCellEditor} from './grid-comment-cell-editor.component';

describe('GridCommentCellEditor', () => {
  function create(comments: any[] = [], activities: any[] = [], activityField = 'activities') {
    const fixture = TestBed.createComponent(GridCommentCellEditor);
    const selectedValue = {emit: vi.fn()};
    const close = vi.fn();
    fixture.componentInstance.cell = {
      element: {id: 'TASK-12', title: 'Revisar proposta', comments, [activityField]: activities},
      column: {field: 'comments', text: 'Comentários', options: {author: 'Ana Souza', activityField}},
    };
    fixture.componentInstance.gridCell = {field: 'comments', selectedValue, close};
    fixture.autoDetectChanges();
    return {fixture, selectedValue, close};
  }

  it('shows the item context, author initials and localized dates without mutating source comments', async () => {
    const comments = [{id: '1', author: 'Bruno Lima', text: 'Proposta recebida', createdAt: '2026-02-10T10:30:00Z'}];
    const {fixture} = create(comments);
    await fixture.whenStable();
    const root = fixture.nativeElement;
    expect(root.querySelector('h2').textContent).toBe('Revisar proposta');
    expect(root.querySelector('.grid-comment-editor__reference').textContent).toBe('TASK-12');
    expect(root.querySelector('.grid-comment-editor__avatar').textContent).toBe('BL');
    expect(root.querySelector('.grid-comment-editor__date').textContent).toContain('10/02/2026');
    expect(root.querySelector('[role="log"]')).toBeTruthy();
    expect(comments[0].createdAt).toBe('2026-02-10T10:30:00Z');
  });

  it('submits with Ctrl+Enter, clears the draft and stays open for more comments', async () => {
    const source: any[] = [];
    const {fixture, selectedValue, close} = create(source);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('.grid-comment-editor__empty')).toBeTruthy();
    const textarea = fixture.nativeElement.querySelector('textarea') as HTMLTextAreaElement;
    textarea.value = '  Comentário novo  ';
    textarea.dispatchEvent(new Event('input', {bubbles: true}));
    await fixture.whenStable();
    textarea.dispatchEvent(new KeyboardEvent('keydown', {key: 'Enter', ctrlKey: true, bubbles: true}));
    await fixture.whenStable();
    expect(selectedValue.emit).toHaveBeenCalledOnce();
    const update = selectedValue.emit.mock.calls[0][0];
    expect(update.field).toBe('comments');
    expect(update.status).toBe('commentChange');
    expect(update.value[0]).toMatchObject({author: 'Ana Souza', text: 'Comentário novo'});
    expect(source).toEqual([]);
    expect(textarea.value).toBe('');
    expect(fixture.nativeElement.querySelector('#ngt-comments-tab .grid-comment-editor__count').textContent).toContain('1');
    expect(fixture.nativeElement.querySelector('#ngt-activities-tab .grid-comment-editor__count').textContent).toContain('1');
    expect(close).not.toHaveBeenCalled();
  });

  it('removes a comment without closing and ignores blank submissions', async () => {
    const {fixture, selectedValue, close} = create(['Comentário antigo']);
    await fixture.whenStable();
    fixture.componentInstance.addComment();
    expect(selectedValue.emit).not.toHaveBeenCalled();
    const confirm = vi.spyOn(window, 'confirm');
    const host: HTMLElement = fixture.nativeElement;
    // a lixeira só abre a confirmação dentro do comentário; Cancelar mantém o comentário
    (host.querySelector('.grid-comment-editor__delete') as HTMLButtonElement).click();
    fixture.detectChanges(); await fixture.whenStable();
    expect(selectedValue.emit).not.toHaveBeenCalled();
    expect(host.querySelector('.grid-comment-editor__confirm')).toBeTruthy();
    (host.querySelector('.grid-comment-editor__confirm-cancel') as HTMLButtonElement).click();
    fixture.detectChanges(); await fixture.whenStable();
    expect(host.querySelector('.grid-comment-editor__confirm')).toBeFalsy();
    expect(host.querySelector('.grid-comment-editor__empty')).toBeFalsy();
    // Excluir confirma
    (host.querySelector('.grid-comment-editor__delete') as HTMLButtonElement).click();
    fixture.detectChanges(); await fixture.whenStable();
    (host.querySelector('.grid-comment-editor__confirm-delete') as HTMLButtonElement).click();
    fixture.detectChanges(); await fixture.whenStable();
    expect(confirm).not.toHaveBeenCalled();
    confirm.mockRestore();
    expect(selectedValue.emit).toHaveBeenCalledWith({field: 'comments', status: 'commentChange', value: []});
    expect(fixture.nativeElement.querySelector('.grid-comment-editor__empty')).toBeTruthy();
    expect(close).not.toHaveBeenCalled();
    fixture.nativeElement.querySelector('[aria-label="Voltar à tabela"]').click();
    expect(close).toHaveBeenCalledOnce();
  });

  it('renders configured activities as a timeline and keeps source history isolated', async () => {
    const source = [
      {id: 'a1', type: 'status', actor: 'Bruno Lima', action: 'alterou a situação para Ativo', timestamp: '2026-02-10T09:15:00Z'},
      {id: 'a2', type: 'comment', author: 'Ana Souza', text: 'adicionou um comentário', detail: 'Grade revisada.', createdAt: '2026-02-10T08:42:00Z'},
      'Item criado',
    ];
    const {fixture} = create([], source, 'auditTrail');
    await fixture.whenStable();
    const activitiesTab = fixture.nativeElement.querySelector('#ngt-activities-tab') as HTMLButtonElement;
    expect(activitiesTab.getAttribute('aria-selected')).toBe('false');
    activitiesTab.click();
    await fixture.whenStable();
    expect(activitiesTab.getAttribute('aria-selected')).toBe('true');
    const items = fixture.nativeElement.querySelectorAll('.grid-comment-editor__activity');
    expect(items.length).toBe(3);
    expect(items[0].getAttribute('data-activity-type')).toBe('status');
    expect(items[0].textContent).toContain('Bruno Lima');
    expect(items[0].textContent).toContain('alterou a situação para Ativo');
    expect(items[1].querySelector('blockquote').textContent).toContain('Grade revisada');
    expect(items[2].textContent).toContain('Sistema');
    expect(source).toHaveLength(3);
    expect(source[0]).not.toHaveProperty('text');
  });

  it('bounds a large conversation/history in the DOM and allows showing older entries', async () => {
    const comments = Array.from({length: 150}, (_, i) => ({id: `c-${i}`, author: 'Ana', text: `Comentário ${i}`, createdAt: ''}));
    const activities = Array.from({length: 205}, (_, i) => ({id: `a-${i}`, author: 'Ana', text: `Atividade ${i}`, type: 'update', createdAt: ''}));
    const {fixture} = create(comments, activities);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelectorAll('.grid-comment-editor__item').length).toBe(100);
    const moreComments = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>).find(button => button.textContent?.includes('Mostrar comentários anteriores'))!;
    moreComments.click();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelectorAll('.grid-comment-editor__item').length).toBe(150);
    fixture.nativeElement.querySelector('#ngt-activities-tab').click();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelectorAll('.grid-comment-editor__activity').length).toBe(100);
    const more = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>).find(button => button.textContent?.includes('Mostrar mais atividades'))!;
    more.click();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelectorAll('.grid-comment-editor__activity').length).toBe(200);
    more.click();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelectorAll('.grid-comment-editor__activity').length).toBe(205);
    expect(fixture.componentInstance.activities()).toHaveLength(205);
  });
});
