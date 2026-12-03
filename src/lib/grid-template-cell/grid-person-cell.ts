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
import {FormsModule} from '@angular/forms';
import {SelectBox} from '../../select-box/select-box.component';

@Component({
  selector: 'grid-person-cell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {class: 'text-bold_ ngt-text-xs grid-person-cell', '[class.ngt-inline-editing]': 'editing()'},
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
            [dropdown-min-width]="dropdownMinWidth() ?? (dropdownWidth() == null ? 260 : null)"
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
            <div class="grid-person-row">
              <div class="grid-person-avatar">
                @if (avatarUrl()) {
                  <img [src]="avatarUrl()" alt="" loading="lazy" />
                } @else {
                  <span class="grid-person-initials">{{ initials() }}</span>
                }
              </div>
              <span class="grid-person-name" [title]="label()">{{ label() }}</span>
              @if (meta()) {
                <span class="grid-person-meta">{{ meta() }}</span>
              }
            </div>
          } @else {
            <div class="ngt-flex ngt-justify-center ngt-w-full">
              <span class="ngt-text-main ngt-font-bold"><i class="icon-lg pli-add"></i></span>
            </div>
          }
        </div>
      } @else {
        @if (hasValue()) {
          <div class="grid-person-row">
            <div class="grid-person-avatar">
              @if (avatarUrl()) {
                <img [src]="avatarUrl()" alt="" loading="lazy" />
              } @else {
                <span class="grid-person-initials">{{ initials() }}</span>
              }
            </div>
            <span class="grid-person-name" [title]="label()">{{ label() }}</span>
            @if (meta()) {
              <span class="grid-person-meta">{{ meta() }}</span>
            }
          </div>
        } @else {
          <div class="ngt-flex ngt-justify-center ngt-w-full">
            <span class="ngt-text-main ngt-font-bold"><i class="icon-lg pli-add"></i></span>
          </div>
        }
      }
    } @else {
      @if (hasValue()) {
        <div class="grid-person-row">
          <div class="grid-person-avatar">
            @if (avatarUrl()) {
              <img [src]="avatarUrl()" alt="" loading="lazy" />
            } @else {
              <span class="grid-person-initials">{{ initials() }}</span>
            }
          </div>
          <span class="grid-person-name" [title]="label()">{{ label() }}</span>
          @if (meta()) {
            <span class="grid-person-meta">{{ meta() }}</span>
          }
        </div>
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
  imports: [SelectBox, FormsModule],
})
export class GridPersonCell implements AfterViewInit, OnDestroy {
  value = input<any>();
  storedValue = input<any>(null);
  field = input<string>('');
  editable = input(false);
  inline = input(false);

  items = input<any[]>([]);
  valueField = input<string>('name');
  labelField = input<string>('name');
  endpoint = input<string | null>(null);
  autoWidth = input(true);
  dropdownWidth = input<string | number | null>(null);
  dropdownMinWidth = input<string | number | null>(null);
  dropdownMaxWidth = input<string | number | null>(null);
  placeholder = input<string>('Selecione...');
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
    if (v == null) return false;
    if (typeof v === 'string') {
      const trimmed = v.trim();
      return trimmed !== '' && trimmed !== '-';
    }
    return v !== '' && v !== '-';
  });

  label = computed(() => {
    const v = this.value();
    if (v == null || v === '' || v === '-') return '-';

    const resolved = this.resolvedItem();
    if (resolved) {
      const lf = (this.labelField() ?? 'name').toString();
      return (resolved as any)?.[lf] ?? (resolved as any)?.text ?? (resolved as any)?.name ?? (resolved as any)?.label ?? '-';
    }

    return String(v);
  });

  resolvedItem = computed(() => {
    const v = this.value();
    if (v && typeof v === 'object') return v;
    const match = this.findItemByValue(v);
    return match && typeof match === 'object' ? match : null;
  });

  initials = computed(() => {
    const text = this.label();
    if (!text || text === '-') return '';
    return this.buildInitials(text);
  });

  avatarUrl = computed(() => {
    const v = this.resolvedItem();
    if (!v) return null;
    return (
      (v as any)?.avatar ??
      (v as any)?.photo ??
      (v as any)?.image ??
      (v as any)?.picture ??
      null
    );
  });

  meta = computed(() => {
    const v = this.resolvedItem();
    if (!v) return '';
    return (
      (v as any)?.role ??
      (v as any)?.permission ??
      (v as any)?.status ??
      ''
    );
  });

  constructor() {
    effect(() => {
      if (!this.inline() || !this.editable()) return;
      if (!this.editing()) return;
      const select = this.inlineSelect();
      if (!select) return;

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
      return;
    }

    this.inlineSelect()?.openDropdown?.();
  }

  onSelected(): void {
    const value = this.editValue();
    this.exitEdit(false);
    this.commit(value);
  }

  onCleared(): void {
    this.exitEdit(false);
    this.commit(null);
  }

  onDropdownClosed(): void {
    if (!this.editing()) return;
    this.exitEdit(true);
  }

  private exitEdit(keepValue: boolean): void {
    if (this.destroyed || !this.editing()) return;
    this.editing.set(false);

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

  private findItemByValue(value: any): any | null {
    const list = this.items();
    if (!Array.isArray(list) || value == null) return null;

    const vf = (this.valueField() ?? 'name').toString();
    const token = String(value);

    for (const item of list) {
      if (item == null) continue;
      const key = typeof item === 'object' ? (item as any)?.[vf] : item;
      if (key != null && String(key) === token) return item;
    }

    return null;
  }

  private buildInitials(text: string): string {
    const cleaned = text.trim();
    if (!cleaned) return '';
    const parts = cleaned.split(/\s+/);
    if (parts.length === 1) {
      return parts[0].slice(0, 2).toUpperCase();
    }
    const first = parts[0].charAt(0);
    const last = parts[parts.length - 1].charAt(0);
    return `${first}${last}`.toUpperCase();
  }
}

