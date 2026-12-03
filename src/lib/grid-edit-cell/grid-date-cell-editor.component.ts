import {ChangeDetectionStrategy, Component, ViewEncapsulation} from '@angular/core';
import moment from 'moment';
import {NiftyDatepickerComponent} from '../../datepicker/datepicker.component';

@Component({
  selector: 'grid-date-cell-editor',
  standalone: true,
  imports: [NiftyDatepickerComponent],
  template: `
    <div role="dialog" class="grid-edit-cell-content-container grid-date-editor-modal" aria-label="Editar data" [attr.aria-modal]="true">
      <div class="grid-edit-cell-header grid-date-editor__toolbar">
        <span class="control-label ngt-font-semibold ngt-text-xs">{{ cell?.column?.text || 'Data' }}</span>
        <div class="ngt-flex ngt-align-center ngt-gap-1">
          <button type="button" class="ngt-btn ngt-btn--neutral ngt-btn--sm" (click)="selectToday()">Hoje</button>
          <button type="button" class="ngt-btn ngt-btn--neutral ngt-btn--sm" (click)="clearDate()">Limpar</button>
          <button type="button" class="ngt-modal-close" aria-label="Fechar" (click)="gridCell?.close()">×</button>
        </div>
      </div>
      <div class="grid-date-editor__calendar-body">
        <nifty-datepicker
          [value]="selected"
          inline="true"
          show-input="false"
          close-on-select="true"
          (valueChange)="onSelectedChange($event)"
        />
      </div>
    </div>
  `,
  styleUrls: ['./grid-edit-cell.css'],
  styles: [`
    grid-date-cell-editor {
      display: block;
    }
    .grid-edit-cell-content-container.grid-date-editor-modal {
      width: 286px;
      max-width: calc(100vw - 24px);
      overflow: hidden;
      border-radius: 12px;
      background: #fff;
    }
    .grid-date-editor-modal .grid-date-editor__calendar-body { overflow: auto; }
    .grid-date-editor-modal .grid-date-editor__calendar-body .dp {
      border: 0;
      box-shadow: none;
      padding: 12px 16px 16px;
      border-radius: 0;
    }
  `],
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GridDateCellEditor {

  _cell: any;
  _gridCell: any;
  private _initialized = false;
  selected: Date | null = null;
  private initialStorageValue: string | null = null;

  set cell(value: any) {
    this._cell = value;
    this.tryInit();
  }

  get cell(): any {
    return this._cell;
  }

  set gridCell(value: any) {
    this._gridCell = value;
    this.tryInit();
  }

  get gridCell(): any {
    return this._gridCell;
  }

  onSelectedChange(value: Date | string | null): void {
    if (!value) {
      this.emitAndClose(null);
      return;
    }
    const date = value instanceof Date
      ? value
      : this.deserialize(value);
    if (!date) return;
    this.commit(date);
  }

  selectToday(): void {
    this.commit(new Date());
  }

  clearDate(): void {
    this.emitAndClose(null);
  }

  private tryInit(): void {
    if (this._initialized) return;
    if (!this._cell || !this._gridCell) return;
    this._initialized = true;
    const field = this._gridCell?.field ?? this._cell?.column?.field;
    const raw = field ? this._cell?.element?.[field] : null;
    this.selected = this.deserialize(raw);
    this.initialStorageValue = this.selected
      ? moment(this.selected).format(this.storageFormat())
      : null;
  }

  private deserialize(value: any): Date | null {
    if (value == null || value === '' || value === '-') return null;
    if (value instanceof Date) return value;
    if (moment.isMoment(value)) return value.toDate();
    if (typeof value === 'number') {
      const m = moment(value);
      return m.isValid() ? m.toDate() : null;
    }
    const storageFormat = this.storageFormat();
    const formats = [
      storageFormat,
      'DD/MM/YYYY',
      'YYYY-MM-DD',
      moment.ISO_8601 as any,
    ];

    const m = moment(value, formats as any, true);

    return m.isValid() ? m.toDate() : null;
  }

  private storageFormat(): string {
    const fmt = (this._cell?.column?.options?.storageFormat ?? '').toString().trim();
    return fmt || 'DD/MM/YYYY';
  }

  private commit(date: Date): void {
    const formatted = moment(date).format(this.storageFormat());

    if (formatted === this.initialStorageValue) {
      this._gridCell?.close?.();
      return;
    }

    this.selected = date;
    this.emitAndClose(formatted);
  }

  private emitAndClose(value: any): void {
    const field = this._gridCell?.field ?? this._cell?.column?.field;

    if (!field) return;

    this._gridCell?.selectedValue?.emit({
      value,
      field,
      status: 'changeDate',
    });

    this._gridCell?.close?.();
  }
}
