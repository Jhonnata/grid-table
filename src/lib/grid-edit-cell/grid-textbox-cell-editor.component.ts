import {ChangeDetectionStrategy, Component, ViewEncapsulation} from '@angular/core';
import {FormControl, ReactiveFormsModule} from '@angular/forms';

@Component({
  selector: 'grid-textbox-cell-editor',
  imports: [ReactiveFormsModule],
  styleUrls: ['./grid-edit-cell.css'],
  template: `
    <div role="dialog" class="grid-edit-cell-content-container grid-textbox-editor" [attr.aria-modal]="true">
      <div class="grid-edit-cell-header grid-textbox-editor__header">
        <label class="control-label ngt-font-semibold ngt-text-xs ngt-mb-0">Coluna: {{ cell?.column?.text }}</label>
      </div>

      <div class="grid-textbox-editor__body">
        @if (multiline) {
          <textarea
            #input
            class="nifty-control nifty-control--sm grid-textbox-editor__textarea"
            [attr.placeholder]="placeholder"
            [formControl]="text"
            rows="5"
            (keydown)="onKeydown($event)">
          </textarea>
        } @else {
          <input
            #input
            class="nifty-control nifty-control--sm"
            type="text"
            [attr.placeholder]="placeholder"
            [formControl]="text"
            (keydown)="onKeydown($event)" />
        }

        <div class="grid-textbox-editor__actions">
          <button class="ngt-btn ngt-btn--primary ngt-btn--sm" type="button" (click)="save()">Salvar</button>
          <button class="ngt-btn ngt-btn--neutral ngt-btn--sm" type="button" (click)="cancel()">Cancelar</button>
        </div>
      </div>
    </div>
  `,
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GridTextboxCellEditor {
  private _cell: any;
  private _gridCell: any;
  private initialized = false;

  readonly text = new FormControl<string>('', {nonNullable: true});

  get cell(): any {
    return this._cell;
  }
  set cell(value: any) {
    this._cell = value;
    this.tryInit();
  }

  get gridCell(): any {
    return this._gridCell;
  }
  set gridCell(value: any) {
    this._gridCell = value;
    this.tryInit();
  }

  get multiline(): boolean {
    const v = this.cell?.column?.options?.multiline;
    return v !== false;
  }

  get placeholder(): string {
    return (this.cell?.column?.options?.placeholder ?? 'Digite...').toString();
  }

  private tryInit(): void {
    if (this.initialized) return;
    if (!this._cell || !this._gridCell) return;
    this.initialized = true;

    const field = this._gridCell?.field ?? this._cell?.column?.field;
    const raw = field ? this._cell?.element?.[field] : null;
    this.text.setValue(raw == null || raw === '-' ? '' : String(raw));
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Enter') {
      if (!this.multiline || event.ctrlKey || event.metaKey) {
        event.preventDefault();
        this.save();
      }
    }
  }

  save(): void {
    const field = this._gridCell?.field ?? this._cell?.column?.field;
    if (!field) return;

    const raw = (this.text.value ?? '').toString();
    const emptyAsNull = this.cell?.column?.options?.emptyAsNull !== false;
    const value = emptyAsNull && raw.trim() === '' ? null : raw;

    this._gridCell?.selectedValue?.emit({value, field, status: 'textboxChange'});
    this._gridCell?.close?.();
  }

  cancel(): void {
    this._gridCell?.close?.();
  }
}


