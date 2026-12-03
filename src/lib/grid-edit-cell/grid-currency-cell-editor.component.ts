import {ChangeDetectionStrategy, Component, OnInit, ViewEncapsulation, computed, signal} from '@angular/core';
import {normalizeGridCellValue} from '../utils/grid-cell-value';

/** A plain decimal draft avoids the masked input's caret and validation-icon conflicts. */
@Component({
  selector: 'grid-currency-cell-editor',
  styleUrls: ['./grid-edit-cell.css'],
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section role="dialog" aria-modal="true" [attr.aria-label]="cell.column.text" class="grid-edit-cell-content-container grid-currency-editor">
      <header class="grid-edit-cell-header">
        <h2 class="grid-editor-heading">{{ cell.column.text }}</h2>
        <button class="ngt-modal-close" type="button" aria-label="Fechar" (click)="gridCell.close()">×</button>
      </header>
      <form (submit)="save($event)" novalidate>
        <div class="grid-editor-body">
          <label class="grid-currency-editor__field">
            <span aria-hidden="true">R$</span>
            <input type="text" inputmode="decimal" autocomplete="off" aria-label="Editar valor em reais"
              [value]="draft()" (input)="draft.set($any($event.target).value)" (focus)="$any($event.target).select()"
              [attr.aria-invalid]="invalid()" [attr.aria-describedby]="invalid() ? gridCell.field + '-currency-error' : null" />
          </label>
          @if (invalid()) {
            <small role="alert" [id]="gridCell.field + '-currency-error'" class="grid-currency-editor__error">Informe um valor válido, como 1.234,56.</small>
          }
        </div>
        <footer class="grid-editor-footer">
          <button type="button" class="ngt-btn ngt-btn--neutral" (click)="gridCell.close()">Cancelar</button>
          <button type="submit" class="ngt-btn ngt-btn--primary" [disabled]="invalid()">Salvar</button>
        </footer>
      </form>
    </section>
  `,
})
export class GridCurrencyCellEditor implements OnInit {
  cell: any;
  gridCell: any;
  readonly draft = signal('');
  readonly invalid = computed(() => {
    const raw = this.draft().trim();
    const draft = raw.replace(/^R\$\s*/, '');
    return raw !== '' && (!/^-?\d[\d.,]*$/.test(draft) || !Number.isFinite(normalizeGridCellValue(draft, this.cell.column)));
  });

  ngOnInit(): void {
    const raw = this.cell.element[this.gridCell.field];
    const value = normalizeGridCellValue(raw, this.cell.column);
    this.draft.set(value == null ? '' : Number.isFinite(value)
      ? value.toLocaleString('pt-BR', {minimumFractionDigits: 2, maximumFractionDigits: 2})
      : String(raw));
  }

  save(event: Event): void {
    event.preventDefault();
    if (this.invalid()) return;
    this.gridCell.selectedValue.emit({
      value: normalizeGridCellValue(this.draft().trim(), this.cell.column),
      field: this.gridCell.field,
      status: 'currencyChange',
    });
  }
}
