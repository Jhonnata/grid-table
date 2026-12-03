import {ChangeDetectionStrategy, Component, DestroyRef, OnInit, ViewEncapsulation, computed, inject, signal} from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {environment} from '../../environment';

@Component({
  selector: 'grid-person-cell-editor',
  styleUrls: ['./grid-edit-cell.css'],
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section role="dialog" aria-modal="true" [attr.aria-label]="cell?.column?.text" class="grid-edit-cell-content-container grid-person-picker">
      <header class="grid-edit-cell-header">
        <div>
          <h2 class="grid-editor-heading">{{ cell?.column?.text || 'Escolher pessoa' }}</h2>
        </div>
        <button type="button" class="ngt-modal-close" aria-label="Fechar" (click)="gridCell.close()">×</button>
      </header>
      <div class="grid-editor-body">
        <input type="search" class="nifty-control" aria-label="Pesquisar pessoas" placeholder="Pesquisar pessoas..."
          [value]="query()" (input)="query.set($any($event.target).value)" />
        <div class="grid-person-picker__list" role="group" aria-label="Pessoas disponíveis" [attr.aria-busy]="loading()">
          @if (loading()) {
            <p class="grid-editor-description" role="status">Carregando pessoas...</p>
          } @else if (error()) {
            <p role="alert">{{ error() }}</p>
            <button class="ngt-btn ngt-btn--neutral" type="button" (click)="load()">Tentar novamente</button>
          } @else {
            @for (person of filtered(); track $index) {
              <button type="button" class="grid-person-picker__option" [class.is-selected]="isSelected(person)"
                [attr.aria-pressed]="isSelected(person)" (click)="selected.set(person)">
                <span class="grid-person-picker__avatar">
                  @if (person.avatar || person.photo) {
                    <img [src]="person.avatar || person.photo" alt="" loading="lazy" />
                  } @else { {{ initials(person) }} }
                </span>
                <span class="grid-person-picker__identity">
                  <strong>{{ label(person) }}</strong>
                  @if (person.email || person.role || person.permission) {
                    <small>{{ person.email || person.role || person.permission }}</small>
                  }
                </span>
                @if (isSelected(person)) { <span aria-hidden="true">✓</span> }
              </button>
            } @empty {
              <p class="grid-editor-description" role="status">Nenhuma pessoa encontrada.</p>
            }
          }
        </div>
      </div>
      <footer class="grid-editor-footer">
        @if (cell?.column?.options?.allowClear !== false) {
          <button type="button" class="ngt-btn ngt-btn--neutral" (click)="commit(null)">Limpar</button>
        }
        <button type="button" class="ngt-btn ngt-btn--neutral" (click)="gridCell.close()">Cancelar</button>
        <button type="button" class="ngt-btn ngt-btn--primary" [disabled]="selected() == null || loading()" (click)="commit(selected())">Confirmar</button>
      </footer>
    </section>
  `,
})
export class GridPersonCellEditor implements OnInit {
  cell: any;
  gridCell: any;
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  readonly items = signal<any[]>([]);
  readonly selected = signal<any>(null);
  readonly query = signal('');
  readonly loading = signal(false);
  readonly error = signal('');
  readonly filtered = computed(() => {
    const query = this.query().trim().toLocaleLowerCase('pt-BR');
    return this.items().filter(item => !query || `${this.label(item)} ${item?.email ?? ''} ${item?.role ?? ''}`.toLocaleLowerCase('pt-BR').includes(query));
  });

  ngOnInit(): void { this.load(); }

  load(): void {
    const column = this.cell.column;
    const opts = column.options ?? {};
    const local = column.list ?? opts.data ?? opts.items ?? opts.options;
    if (Array.isArray(local)) { this.setItems(local); return; }
    const endpoint = String(opts.endpoint ?? column.endpoint ?? `${environment.api}/owners/${opts.guid ?? ''}`).replace(':guid', opts.guid ?? '');
    this.loading.set(true);
    this.error.set('');
    this.http.get<any>(endpoint).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: response => {
        this.loading.set(false);
        this.setItems(Array.isArray(response) ? response : response?.items ?? response?.data ?? []);
      },
      error: () => { this.loading.set(false); this.error.set('Não foi possível carregar as pessoas.'); },
    });
  }

  label(item: any): string {
    const opts = this.cell?.column?.options ?? {};
    return String(item?.[opts.labelField ?? opts.fieldText ?? opts.labelKey ?? 'name'] ?? item?.text ?? item ?? '');
  }

  initials(item: any): string {
    return this.label(item).trim().split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase();
  }

  isSelected(item: any): boolean { return this.selected() != null && String(this.key(item)) === String(this.key(this.selected())); }

  commit(item: any): void {
    const opts = this.cell.column.options ?? {};
    const value = item == null ? null : opts.storeObject || opts.storeItem ? item : this.key(item);
    this.gridCell.selectedValue.emit({value, field: this.gridCell.field, status: 'personChange'});
  }

  private key(item: any): any {
    const opts = this.cell?.column?.options ?? {};
    return typeof item === 'object' && item != null ? item[opts.valueField ?? opts.fieldValue ?? opts.valueKey ?? 'name'] : item;
  }

  private setItems(items: any[]): void {
    this.items.set(Array.isArray(items) ? items : []);
    const value = this.cell.element[this.gridCell.field];
    this.selected.set(this.items().find(item => String(this.key(item)) === String(this.key(value))) ?? null);
  }
}
