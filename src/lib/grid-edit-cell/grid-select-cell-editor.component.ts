import {HttpClient} from '@angular/common/http';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  DestroyRef,
  Component,
  OnDestroy,
  ViewEncapsulation,
  inject,
  signal,
} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {finalize, take} from 'rxjs/operators';
import {environment} from '../../environment';
import {SelectBox} from '../../select-box/select-box.component';

@Component({
  selector: 'grid-select-cell-editor',
  styleUrls: ['./grid-edit-cell.css'],
  template: `
    <div role="dialog" class="grid-edit-cell-content-container grid-select-editor" [attr.aria-modal]="true">
      <div class="grid-edit-cell-header grid-select-editor__header">
        <div class="ngt-flex ngt-align-center ngt-justify-between ngt-w-full ngt-gap-3">
          <div class="ngt-flex ngt-flex-col ngt-align-start">
            <h2 class="grid-editor-heading">{{ cell?.column?.text }}</h2>
            @if (labelHint()) {
              <label class="control-label ngt-text-xs ngt-mb-0 ngt-text-muted">{{ labelHint() }}</label>
            }
          </div>
          <button type="button" class="ngt-modal-close" aria-label="Fechar" (click)="gridCell.close()">×</button>
        </div>
      </div>

      <div class="grid-select-editor__body">
        <div class="grid-select-editor__input-wrapper">
          <ngt-select-box
            mode="default"
            [filter]="true"
            [multiple]="false"
            [data]="items()"
            [field-value]="valueField()"
            [field-text]="labelField()"
            dropdown-parent="body"
            [auto-width]="autoWidth()"
            [dropdown-width]="dropdownWidth()"
            [dropdown-min-width]="dropdownMinWidth()"
            [dropdown-max-width]="dropdownMaxWidth()"
            [placeholder]="placeholder()"
            [allow-clear]="allowClear()"
            [notFoundMessage]="notFoundMessage()"
            [store-object]="storeObject()"
            [disabled]="isDisabled()"
            [ngModel]="editValue()"
            (ngModelChange)="editValue.set($event)"
            (selectedItemChange)="onSelected()"
            (cleared)="onCleared()"
          ></ngt-select-box>
        </div>
        @if (loading()) {
          <div class="grid-select-editor__loader">
            <div class="ngt-spinner ngt-spinner--sm ngt-text-primary ngt-mr-2" role="status"></div>
            <span class="ngt-text-xxs ngt-text-muted">Carregando opções...</span>
          </div>
        }
      </div>
      <footer class="grid-editor-footer">
        <button type="button" class="ngt-btn ngt-btn--neutral" (click)="gridCell.close()">Cancelar</button>
      </footer>
    </div>
  `,
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SelectBox, FormsModule],
})
export class GridSelectCellEditor implements AfterViewInit, OnDestroy {
  private readonly http = inject(HttpClient);
  private readonly destroyRef = inject(DestroyRef);
  private destroyed = false;

  private _cell: any;
  private _gridCell: any;

  readonly loading = signal(false);
  readonly items = signal<any[]>([]);
  readonly editValue = signal<any>(null);

  set cell(value: any) {
    this._cell = value;
  }
  get cell(): any {
    return this._cell;
  }

  set gridCell(value: any) {
    this._gridCell = value;
  }
  get gridCell(): any {
    return this._gridCell;
  }

  labelHint(): string | null {
    const opts = this.cell?.column?.options ?? {};
    return opts?.label ?? null;
  }

  isDisabled(): boolean {
    return this.loading() || !!this.gridCell?.disabled;
  }

  ngAfterViewInit(): void {
    this.ensureOptionsLoaded();
  }

  ngOnDestroy(): void {
    this.destroyed = true;
  }

  onSelected(): void {
    this.commit(this.editValue());
  }

  onCleared(): void {
    this.commit(null);
  }

  valueField(): string {
    return this.getFieldConfig(this.cell?.column).valueField;
  }

  labelField(): string {
    return this.getFieldConfig(this.cell?.column).labelField;
  }

  autoWidth(): boolean {
    return this.cell?.column?.options?.autoWidth ?? true;
  }

  dropdownWidth(): string | number | null {
    return this.getSizeOption('dropdownWidth');
  }

  dropdownMinWidth(): string | number | null {
    return this.getSizeOption('dropdownMinWidth');
  }

  dropdownMaxWidth(): string | number | null {
    return this.getSizeOption('dropdownMaxWidth');
  }

  placeholder(): string {
    const opts = this.cell?.column?.options ?? {};
    return (opts.placeholder ?? 'Selecione uma opção').toString();
  }

  allowClear(): boolean {
    const opts = this.cell?.column?.options ?? {};
    return opts.allowClear !== false;
  }

  notFoundMessage(): string {
    const opts = this.cell?.column?.options ?? {};
    return (opts.notFoundMessage ?? 'Nenhum resultado encontrado').toString();
  }

  storeObject(): boolean {
    const opts = this.cell?.column?.options ?? {};
    return !!opts.storeObject || !!opts.storeItem;
  }

  private ensureOptionsLoaded(): void {
    const column = this.cell?.column;
    if (!column) {
      this.setItems([]);
      return;
    }

    const inlineData = this.getInlineData(column);
    if (Array.isArray(inlineData)) {
      column.list = inlineData;
      this.setItems(inlineData);
      return;
    }

    if (Array.isArray(column.list)) {
      this.setItems(column.list as any[]);
      return;
    }

    const url = this.resolveUrl(column);
    if (!url) {
      this.setItems([]);
      return;
    }

    this.loading.set(true);
    this.http
      .get<any[]>(url)
      .pipe(
        take(1),
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loading.set(false)),
      )
      .subscribe({
        next: (data) => {
          column.list = Array.isArray(data) ? data : [];
          this.setItems(column.list as any[]);
        },
        error: (err) => {
          console.error('[GridSelectCellEditor] Failed to load options', err);
          column.list = [];
          this.setItems([]);
        },
      });
  }

  private setItems(list: any[]): void {
    if (this.destroyed) return;
    const safe = Array.isArray(list) ? list : [];
    this.items.set(safe);

    const {valueField} = this.getFieldConfig(this.cell?.column);
    this.applyInitialValue(safe, valueField, this.storeObject());
  }

  private applyInitialValue(items: any[], valueField: string, storeObject: boolean): void {
    const field = this._gridCell?.field ?? this._cell?.column?.field;
    if (!field) return;
    const raw = this._cell?.element?.[field];
    if (raw == null || raw === '' || raw === '-') {
      this.editValue.set(null);
      return;
    }

    if (typeof raw === 'object') {
      this.editValue.set(raw);
      return;
    }

    if (storeObject) {
      const match = items.find((i) => `${i?.[valueField]}` === `${raw}`) ?? null;
      this.editValue.set(match ?? raw);
      return;
    }

    this.editValue.set(raw);
  }

  private commit(value: any): void {
    const field = this._gridCell?.field ?? this._cell?.column?.field;
    if (!field) return;
    this._gridCell?.selectedValue?.emit({value, field, status: 'selectChange'});
    this._gridCell?.close?.();
  }

  private getInlineData(column: any): any[] | null {
    const opts = column?.options ?? {};
    const data = opts.data ?? opts.items ?? opts.options;
    return Array.isArray(data) ? data : null;
  }

  private getSizeOption(key: 'dropdownWidth' | 'dropdownMinWidth' | 'dropdownMaxWidth'): string | number | null {
    const value = this.cell?.column?.options?.[key];
    if (value == null || value === '') return null;
    return value as string | number;
  }

  private getFieldConfig(column: any): {valueField: string; labelField: string} {
    const opts = column?.options ?? {};
    const valueField = (opts.valueField ?? opts.fieldValue ?? opts.valueKey ?? 'id').toString();
    const labelField = (opts.labelField ?? opts.fieldText ?? opts.labelKey ?? 'text').toString();
    return {valueField, labelField};
  }

  private resolveUrl(column: any): string | null {
    const endpoint = (column?.options?.endpoint ?? column?.endpoint ?? '').toString().trim();
    if (!endpoint) return null;
    const guid = (column?.options?.guid ?? '').toString();

    if (/^https?:\/\//i.test(endpoint)) {
      return endpoint.includes(':guid') ? endpoint.replace(':guid', guid) : endpoint;
    }
    if (endpoint.includes(':guid')) {
      return `${environment.api}/${endpoint.replace(':guid', guid)}`;
    }
    if (endpoint.startsWith('/')) {
      return `${environment.api}${endpoint}`;
    }
    return `${environment.api}/${endpoint}`;
  }
}
