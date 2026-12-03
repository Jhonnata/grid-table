import {
  Component,
  ChangeDetectionStrategy,
  computed,
  ElementRef,
  effect,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';

@Component({
  selector: 'grid-text-cell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!editing()) {
      @if (hasValue()) {
        <span class="text-overflow ngt-block">{{ displayValue() }}</span>
      } @else {
        @if (editable()) {
          <div class="ngt-flex ngt-justify-center ngt-w-full">
            <span class="ngt-text-main ngt-font-bold"><i class="icon-lg pli-add"></i></span>
          </div>
        } @else {
          <span>-</span>
        }
      }
    } @else {
      <input
        #inputEl
        class="grid-inline-text__input"
        type="text"
        [attr.placeholder]="placeholder()"
        [value]="draft()"
        (mousedown)="$event.stopPropagation()"
        (click)="$event.stopPropagation()"
        (dblclick)="$event.stopPropagation()"
        (input)="onInput($event)"
        (blur)="commit()"
        (keydown)="onKeydown($event)" />
    }
  `,
  host: {
    '[class.ngt-inline-editing]': 'editing()',
    '(dblclick)': 'startEdit($event)',
    '(grid-start-edit)': 'startEdit($event)',
  },
  styles: [
    `
      :host {
        display: flex;
        align-items: center;
        width: 100%;
        height: 100%;
        min-width: 0;
      }

      .grid-inline-text__input {
        display: block;
        width: 100%;
        height: calc(var(--ngt-row-height, 36px) - 2px);
        min-height: calc(var(--ngt-row-height, 36px) - 2px);
        box-sizing: border-box;
        padding: 0 10px;
        border: 1px solid #579bfc;
        border-radius: 0;
        background: #fff;
        color: #323338;
        font: inherit;
        outline: none;
        box-shadow: inset 0 0 0 1px rgba(87, 155, 252, 0.12);
      }

      .grid-inline-text__input:focus {
        border-color: #579bfc;
        box-shadow: inset 0 0 0 1px #579bfc;
      }
    `,
  ],
})
export class GridTextCell {
  value = input<any>();
  rawValue = input<any>();
  editable = input(false);
  inline = input(false);
  field = input<string>('');
  placeholder = input('Digite...');
  emptyAsNull = input(true);

  handleItemChange = output<any>();

  private inputEl = viewChild<ElementRef<HTMLInputElement>>('inputEl');

  editing = signal(false);
  draft = signal('');

  hasValue = computed(() => {
    const v = this.value();
    return v != null && v !== '' && v !== '-';
  });

  displayValue = computed(() => {
    const v = this.value();
    if (v == null || v === '' || v === '-') return '';
    if (typeof v === 'string') return v;
    if (typeof v === 'number' || typeof v === 'boolean') return String(v);
    return (v as any)?.text ?? (v as any)?.value ?? String(v);
  });

  constructor() {
    effect(() => {
      const el = this.inputEl()?.nativeElement;
      if (this.editing() && el) { el.focus({preventScroll: true}); el.select(); }
    });
  }

  startEdit(event: Event): void {
    if (!this.inline() || !this.editable() || this.editing()) return;
    event.stopPropagation();

    const raw = this.rawValue();
    this.draft.set(raw == null || raw === '-' ? '' : String(raw));
    this.editing.set(true);

  }

  onInput(event: Event): void {
    this.draft.set((event.target as HTMLInputElement).value);
  }

  onKeydown(event: KeyboardEvent): void {
    event.stopPropagation();
    if (event.isComposing) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      const grid = this.inputEl()?.nativeElement.closest<HTMLElement>('[role="grid"]');
      this.commit();
      grid?.focus({preventScroll: true});
      return;
    }
    if (event.key === 'Escape') {
      event.preventDefault();
      const grid = this.inputEl()?.nativeElement.closest<HTMLElement>('[role="grid"]');
      this.cancel();
      grid?.focus({preventScroll: true});
    }
  }

  commit(): void {
    if (!this.editing()) return;
    const raw = (this.draft() ?? '').toString();
    const value = this.emptyAsNull() && raw.trim() === '' ? null : raw;
    const field = this.field();
    if (value === this.rawValue() || (value == null && this.rawValue() == null)) {
      this.editing.set(false);
      return;
    }

    this.editing.set(false);
    if (field) {
      this.handleItemChange.emit({value, field, status: 'inlineText'});
    } else {
      this.handleItemChange.emit(value);
    }

  }

  cancel(): void {
    this.editing.set(false);
  }
}

