import {
  booleanAttribute,
  ChangeDetectionStrategy,
  Component,
  computed,
  forwardRef,
  input, model,
  output,
  signal
} from '@angular/core';
import {ControlValueAccessor, NG_VALUE_ACCESSOR} from '@angular/forms';
import {Guid} from 'guid-typescript';

@Component({
  selector: 'nifty-toggle-switch',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => ToggleSwitchComponent),
      multi: true
    }
  ],
  styles:`
    :host {
      display: inline-flex;
      align-items: center;
    }

    .nifty-check.nifty-switch {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      margin: 0;
      padding: 0 !important;
      min-height: 24px;
    }

    .nifty-switch .nifty-check-input {
      appearance: none;
      -webkit-appearance: none;
      position: relative;
      width: 28px;
      height: 16px;
      margin: 0;
      border: 1px solid #b8bece;
      border-radius: 999px;
      background-color: #cbd0df;
      background-image: none !important;
      cursor: pointer;
      outline: none;
      flex: 0 0 28px;
      transition: background-color 0.18s ease, border-color 0.18s ease;
    }

    .nifty-switch .nifty-check-input::after {
      content: '';
      position: absolute;
      top: 2px;
      left: 2px;
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: #fff;
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.25);
      transition: transform 0.18s ease;
    }

    .nifty-switch .nifty-check-input:checked {
      background-color: var(--ngt-accent, #0073ea);
      border-color: var(--ngt-accent, #0073ea);
    }

    .nifty-switch .nifty-check-input:checked::after {
      transform: translateX(12px);
    }

    .nifty-switch .nifty-check-input:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }

    .nifty-switch .nifty-check-input:focus-visible {
      outline: 2px solid var(--ngt-accent, #0073ea);
      outline-offset: 3px;
    }

    .nifty-check-label {
      display: inline-flex;
      align-items: center;
      font-size: 12px;
      color: #4d627b;
      cursor: pointer;
      user-select: none;
      line-height: 1;
    }
  `,
  template: `
    <div class="nifty-check nifty-switch">
      <input class="nifty-check-input "
             type="checkbox"
             role="switch"
             [id]="id()"
             [checked]="checkedState()"
             [disabled]="isDisabled()"
             [attr.aria-label]="label() || (checkedState() ? 'Ativo' : 'Inativo')"
             (change)="onToggle($event)"
             (blur)="onTouched()"
      >
      @if (label()) {
        <label class="nifty-check-label ngt-pl-1  ngt-hide ngt-show-md-flex ngt-align-center" [for]="id()">
          {{ label() }}
          <ng-content select="label"></ng-content>
        </label>
      } @else {
        <label class="nifty-check-label ngt-pl-1 ngt-text-xs  ngt-hide ngt-show-md-flex ngt-align-center" [for]="id()">
          {{ checkedState() ? 'ativo' : 'inativo' }}
        </label>
        <ng-content/>
      }
    </div>
  `
})
export class ToggleSwitchComponent implements ControlValueAccessor {

  label = input<string>('');
  id = signal<string>(`${Guid.create()}`);
  disabled = input<boolean, string | boolean>(false, {transform: booleanAttribute});
  private formDisabled = signal(false);
  isDisabled = computed(() => this.disabled() || this.formDisabled());
  checked = model<boolean>(false);

  checkedState = computed(()=>{
          return this.checked();
  });
  changed = output<boolean>();

  private onChange: (value: boolean) => void = () => {
  };
  protected onTouched: () => void = () => {
  };

  onToggle(event: Event): void {
    if (this.isDisabled()) return;
    const isChecked = (event.target as HTMLInputElement).checked;
    this.checked.set(isChecked);
    this.onChange(isChecked);
    this.changed.emit(isChecked);
  }

  setDisabledState(isDisabled: boolean): void {
    this.formDisabled.set(isDisabled);
  }

  registerOnChange(fn: (value: boolean) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  writeValue(value: boolean): void {
    this.checked.set(value)
  }

}
