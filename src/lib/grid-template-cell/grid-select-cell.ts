import {
  AfterViewInit,
  Component,
  ChangeDetectionStrategy,
  HostListener,
  OnDestroy,
  computed,
  effect,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import {SelectBox} from '../../select-box/select-box.component';
import {FormsModule} from '@angular/forms';

@Component({
  selector: 'grid-select-cell',
  host: {'[class.ngt-inline-editing]': 'editing()'},
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (inline() && editable()) {
      @if (editing()) {
        <div class="grid-select-inline" (mousedown)="$event.stopPropagation()">
          <ngt-select-box
            #inlineSelect
            class="no-cell-view"
            mode="default"
            [filter]="true"
            [multiple]="false"

            [data]="items()"
            [field-value]="valueField()"
            [field-text]="labelField()"
            [endpoint]="endpoint()"
            dropdown-parent="body"
            [auto-width]="autoWidth()"
            [dropdown-width]="dropdownWidth()"
            [dropdown-min-width]="dropdownMinWidth() ?? (dropdownWidth() == null ? 220 : null)"
            [dropdown-max-width]="dropdownMaxWidth() ?? 'calc(100vw - 24px)'"
            [placeholder]="placeholder()"
            [allow-clear]="allowClear()"
            [notFoundMessage]="notFoundMessage()"
            [store-object]="storeObject()"

            [ngModel]="editValue()"
            (ngModelChange)="editValue.set($event)"

            (selectedItemChange)="onSelected()"
            (cleared)="onCleared()"
            (dropdownClosed)="onDropdownClosed()"
          ></ngt-select-box>
          @if (hasValue()) {
            <span class="text-overflow">{{ label() }}</span>
          } @else {
            <div class="ngt-flex ngt-justify-center ngt-w-full">
              <span class="ngt-text-main ngt-font-bold"><i class="icon-lg pli-add"></i></span>
            </div>
          }
        </div>
      } @else {
        @if (hasValue()) {
          <span>{{ label() }}</span>
        } @else {
          <div class="ngt-flex ngt-justify-center ngt-w-full">
            <span class="ngt-text-main ngt-font-bold"><i class="icon-lg pli-add"></i></span>
          </div>
        }
      }
    } @else {
      @if (hasValue()) {
        <span class="text-overflow">{{ label() }}</span>
      } @else {
        @if (editable()) {
          <div class="ngt-flex ngt-justify-center ngt-w-full">
            <span class="ngt-text-main ngt-font-bold"><i class="icon-lg pli-add"></i></span>
          </div>
        } @else {
          <span>-</span>
        }
      }
    }
  `,
  imports: [
    SelectBox,
    FormsModule
  ]
})
export class GridSelectCell implements AfterViewInit, OnDestroy {
  value = input<any>();
  storedValue = input<any>(null);
  field = input<string>('');
  editable = input(false);
  inline = input(false);

  items = input<any[]>([]);
  valueField = input<string>('id');
  labelField = input<string>('text');
  endpoint = input<string | null>(null);
  autoWidth = input(true);
  dropdownWidth = input<string | number | null>(null);
  dropdownMinWidth = input<string | number | null>(null);
  dropdownMaxWidth = input<string | number | null>(null);
  placeholder = input<string>('Selecione uma opção');
  allowClear = input(true);
  notFoundMessage = input<string>('Nenhum resultado encontrado');
  storeObject = input(false);

  handleItemChange = output<{ value: any; field: string; status?: string }>();

  readonly editing = signal(false);
  readonly editValue = signal<any>(null);

  private destroyed = false;

  private readonly inlineSelect = viewChild<SelectBox>('inlineSelect');

  hasValue = computed(() => {
    const v = this.value();
    return v != null && v !== '' && v !== '-';
  });

  label = computed(() => {
    const v = this.value();
    if (v == null || v === '' || v === '-') return '-';

    if (typeof v === 'object') {
      const lf = (this.labelField() ?? 'text').toString();
      return (v as any)?.[lf] ?? (v as any)?.text ?? (v as any)?.name ?? (v as any)?.label ?? '-';
    }
    return String(v);
  });
  isOpen = signal(false);

  constructor() {
    // Ao entrar em edição: seta valor inicial e abre o dropdown automaticamente
    effect(() => {
      if (!this.inline() || !this.editable()) return;

      if (!this.editing()) return;

      const select = this.inlineSelect();
      if (!select) return;

      // abre dropdown depois que renderizar o componente
      queueMicrotask(() => {
        if (this.destroyed) return;
        if (!this.editing()) return;
        select.openDropdown();
      });
    });
  }

  ngAfterViewInit(): void {}

  ngOnDestroy(): void {
    this.destroyed = true;
  }

  @HostListener('dblclick', ['$event'])
  @HostListener('grid-start-edit', ['$event'])
  onHostDblClick(event: Event): void {
    if (!this.inline() || !this.editable()) return;

    event.preventDefault();
    event.stopPropagation();

    if (!this.editing()) {
      this.editValue.set(this.storedValue() ?? this.value());
      this.editing.set(true);
      this.isOpen.set(true);
      return;
    }

    // já está editando: reabre
    this.inlineSelect()?.openDropdown?.();
  }

  // Quando seleciona um item (selectedItemChange dispara)
  onSelected(): void {
    const value = this.editValue();
    this.exitEdit(false);
    this.commit(value);
  }

  // Quando limpa
  onCleared(): void {
    this.exitEdit(false);
    this.commit(null);
  }

  // Quando fecha sem escolher nada (click fora / ESC)
  onDropdownClosed(): void {
    // Evita commit duplicado quando o close veio depois de um commit por seleção/clear
    if (!this.editing()) return;

    // Fecha o modo edição sem alterar valor
    this.exitEdit(true);
  }

  private exitEdit(keepValue: boolean): void {
    if (this.destroyed || !this.editing()) return;
    this.editing.set(false);
    this.isOpen.set(false);

    // se keepValue=true, restaura o que estava antes
    if (keepValue) {
      this.editValue.set(this.storedValue() ?? this.value());
    }

    this.inlineSelect()?.closeDropdown?.();
  }

  private commit(value: any): void {
    const field = (this.field() ?? '').toString();
    if (!field) return;

    this.handleItemChange.emit({ value, field, status: 'selectChange' });
  }
}

