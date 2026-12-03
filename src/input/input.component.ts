import {
  booleanAttribute,
  Component,
  computed,
  ElementRef,
  Injector,
  input,
  Input,
  numberAttribute,
  OnDestroy,
  OnInit,
  signal,
  ViewChild,
  forwardRef
} from '@angular/core';
import {
  AbstractControl,
  ControlValueAccessor,
  FormControl,
  NgControl,
  ReactiveFormsModule,
  Validators,
  NG_VALUE_ACCESSOR
} from "@angular/forms";
import { Subject, Subscription } from "rxjs";
import { BooleanInput, coerceBooleanProperty } from "@angular/cdk/coercion";
import { FocusMonitor } from "@angular/cdk/a11y";
import { Guid } from 'guid-typescript';
import {NiftyCurrencyMaskDirective} from '../shared-core/directives/nifty-currency-mask.directive';
import { NgTemplateOutlet } from '@angular/common';
import { NiftyValidation } from '../shared-core/services/nifty-validation.service'; // Certifique-se que o caminho está correto

export type PositionIcon = 'right' | 'left' | undefined;
export type InputType = "text" | "comment" | "status" | "currency" | "person" | "default";
export type InputMode = 'default' | 'floating' | 'floating-label';
export type InputSize = 'sm' | 'md' | 'lg' | 'small' | 'large';

@Component({
  selector: 'nifty-input',
  styleUrls: ['./input.component.scss'],
  templateUrl: './input.component.html',
  host: {
    '[id]': 'id',
  },
  standalone: true,
  imports: [
    ReactiveFormsModule,
    NiftyCurrencyMaskDirective,
    NgTemplateOutlet,
  ],
  providers: [
    {
      provide: NG_VALUE_ACCESSOR,
      useExisting: forwardRef(() => InputComponent),
      multi: true,
    },
  ],
})
export class InputComponent implements ControlValueAccessor, OnInit, OnDestroy {

  id = `nifty-${Guid.create().toString()}`;
  inputId = `${this.id}-control`;

  protected isFocused = signal(false);
  protected hasValue = signal(false);
  protected isTouched = signal(false);
  protected ngControlReady = signal(false);
  protected validationTick = signal(0);

  touched = false;
  focused = false;
  stateChanges = new Subject<void>();

  // O NgControl que vem do formulário pai (ex: formControlName="nome")
  protected ngControl: NgControl | null = null;

  // Controle interno para fazer a ponte com o template
  control = new FormControl();

  // Inputs via Signals
  icon = input();
  class = input('');
  label = input<string>('');
  type = input('text');
  inputType = input<InputType>('text', { alias: 'input-type' });
  mode = input<InputMode>('default');
  size = input<InputSize>('md');
  rows = input(5, { transform: numberAttribute });
  helpText = input<string | null>(null, { alias: 'help-text' });
  showSuccessIcon = input(true, { alias: 'show-success-icon', transform: booleanAttribute });
  showErrorIcon = input(true, { alias: 'show-error-icon', transform: booleanAttribute });
  validMessage = input<string | null>(null, { alias: 'valid-message' });
  errorMessage = input('', { alias: 'error-message' });
  autoError = input(false, { alias: 'auto-error', transform: booleanAttribute });
  autoErrorLabel = input<string | null>(null, { alias: 'auto-error-label' });
  positionIcon = input<PositionIcon>('right', { alias: 'position-icon' });
  error = input(false, { transform: booleanAttribute });
  formField = input(false, { transform: booleanAttribute, alias: 'form-field' });
  inputGroup = input(false, { transform: booleanAttribute, alias: 'input-group' });
  prependText = input<string | null>(null, { alias: 'prepend-text' });
  appendText = input<string | null>(null, { alias: 'append-text' });
  prependIcon = input<string | null>(null, { alias: 'prepend-icon' });
  appendIcon = input<string | null>(null, { alias: 'append-icon' });
  inputGroupClass = input<string>('', { alias: 'input-group-class' });
  ariaLabel = input<string | null>(null, { alias: 'aria-label' });
  readonlyField = input(false, { transform: booleanAttribute, alias: 'readonly' });
  placeholder = input<string | null | undefined>(undefined);
  currencyPlaceholder = input<string>('0.00', { alias: 'currency-placeholder' });

  private _required: boolean = false;
  private _disabled: boolean = false;
  private valueSub?: Subscription;
  private statusSub?: Subscription;

  // @ts-ignore
  @ViewChild('input') inputElement: HTMLInputElement;

  constructor(
    private _elementRef: ElementRef<HTMLElement>,
    private _focusMonitor: FocusMonitor,
    private _injector: Injector
  ) {
    this.updateValidators();

    // Sincroniza mudanças do controle interno
    this.valueSub = this.control.valueChanges.subscribe(value => {
      this.hasValue.set(this.isTruthyValue(value));
      this.onChange(value);
      this.getControl()?.markAsDirty();
      this.validationTick.update((v) => v + 1);
    });
  }

  ngOnInit(): void {
    // Injeta o controle do pai para validação automática
    this.ngControl = this._injector.get(NgControl, null, { self: true, optional: true });

    if (this.ngControl && this.ngControl.valueAccessor !== this) {
      this.ngControl.valueAccessor = this;
    }

    // Escuta mudanças de status do pai
    if (this.ngControl?.control) {
      this.statusSub = this.ngControl.control.statusChanges?.subscribe(() => {
        this.validationTick.update((v) => v + 1);
      });
    }
    this.ngControlReady.set(true);
  }

  // CVA Implementation
  onChange = (_: any) => {};
  onTouched = () => {};

  @Input()
  get required(): boolean {
    return this._required;
  }
  set required(value: BooleanInput) {
    this._required = coerceBooleanProperty(value);
    this.updateValidators();
    this.stateChanges.next();
  }

  @Input()
  get disabled(): boolean {
    return this._disabled;
  }
  set disabled(value: BooleanInput) {
    this._disabled = coerceBooleanProperty(value);
    this._disabled ? this.control.disable({ emitEvent: false }) : this.control.enable({ emitEvent: false });
    this.stateChanges.next();
  }

  @Input()
  get value(): any {
    return this.control.value;
  }
  set value(value: any) {
    this.control.setValue(value ?? null, { emitEvent: false });
    this.hasValue.set(this.isTruthyValue(value));
    this.stateChanges.next();
  }

  // Computed Signals
  readonly hasLabel = computed(() => (this.label() ?? '').trim().length > 0);

  readonly placeholderText = computed(() => {
    const raw = this.placeholder();
    return raw == null ? 'Informe um valor' : String(raw);
  });

  readonly hasPlaceholder = computed(() => {
    const raw = this.placeholder();
    return raw != null && String(raw).trim().length > 0;
  });

  readonly showFloatingPlaceholder = computed(() => {
    if (this.mode() !== 'floating') return false;
    return this.hasPlaceholder() && !this.hasValue();
  });

  readonly effectiveMode = computed<InputMode>(() => this.mode());

  readonly wrapperClass = computed(() => {
    const extra = (this.class() ?? '').trim();
    const classes = ['nifty-input-wrapper', 'ngt-mb-3'];
    if (this.formField()) classes.push('nifty-form-group');
    if (extra) classes.push(extra);
    return classes.join(' ');
  });

  readonly floatingWrapperClass = computed(() => {
    const mode = this.effectiveMode();
    if (mode === 'floating') {
      const classes = ['nifty-floating'];
      if (this.hasPlaceholder()) {
        classes.push('nifty-floating-placeholder');
      }
      return classes.join(' ');
    }
    if (mode === 'floating-label') return 'nifty-floating nifty-floating-label';
    return 'nifty-floating';
  });

  readonly sizeClass = computed(() => {
    const size = this.size();
    if (size === 'sm' || size === 'small') return 'nifty-control--sm';
    if (size === 'lg' || size === 'large') return 'nifty-control--lg';
    return '';
  });

  readonly isInvalid = computed(() => {
    this.validationTick(); // dependência para reatividade
    if (this.error()) return true;

    const control = this.getControl(); // Controle do pai (se existir)
    const internal = this.getInternalControl();

    // Verifica validade
    const isInvalid = control ? control.invalid : !!internal?.invalid;
    if (!isInvalid) return false;

    // Verifica interação
    const touched = (control?.touched ?? false) || (internal?.touched ?? false) || this.touched;
    const dirty = (control?.dirty ?? false) || (internal?.dirty ?? false);

    return touched || dirty;
  });

  readonly isValid = computed(() => {
    this.validationTick();
    const control = this.getControl();
    const internal = this.getInternalControl();

    const isValid = control ? control.valid : !!internal?.valid;
    if (!isValid) return false;

    const touched = (control?.touched ?? false) || (internal?.touched ?? false) || this.touched;
    const dirty = (control?.dirty ?? false) || (internal?.dirty ?? false);

    return touched || dirty;
  });

  readonly inputGroupClassComputed = computed(() => {
    const classes = ['nifty-input-group'];
    const size = this.size();
    if (size === 'sm' || size === 'small') classes.push('nifty-input-group--sm');
    if (size === 'lg' || size === 'large') classes.push('nifty-input-group--lg');
    if (this.isInvalid() || this.isValid()) classes.push('nifty-has-validation');

    const extra = (this.inputGroupClass() ?? '').trim();
    if (extra) classes.push(extra);
    return classes.join(' ');
  });

  readonly addonLeftIcon = computed(() => {
    const explicit = this.prependIcon();
    return explicit ? explicit : (this.positionIcon() === 'left' ? this.icon() : null);
  });

  readonly addonRightIcon = computed(() => {
    const explicit = this.appendIcon();
    return explicit ? explicit : (this.positionIcon() === 'right' ? this.icon() : null);
  });

  readonly hasInputGroup = computed(() => {
    return (
      this.inputGroup() ||
      !!this.prependText() ||
      !!this.appendText() ||
      !!this.addonLeftIcon() ||
      !!this.addonRightIcon()
    );
  });

  readonly showErrorFeedback = computed(() => {
    return this.isInvalid() && (!!this.errorMessage() || this.error() || !!this.autoErrorMessage());
  });

  readonly autoErrorMessage = computed(() => {
    this.validationTick();
    if (!this.autoError()) return '';
    const control = this.getControl();
    if (!control || !control.errors) return '';
    const label = this.autoErrorLabel()
      ?? (this.hasLabel() ? this.label() : 'Campo');

    return NiftyValidation.messageError(label, control.errors);
  });

// Atualização da classe do controle
  readonly controlClass = computed(() => {
    const classes = ['nifty-control', this.sizeClass()];
    if (this.inputType() === 'comment') classes.push('nifty-textarea');

    // Só aplica a classe de erro se o estado for inválido E o ícone estiver habilitado
    if (this.isInvalid() && this.showErrorIcon()) {
      classes.push('is-invalid');
    }

    // Só aplica a classe de sucesso se o estado for válido E o ícone estiver habilitado
    if (this.isValid() && this.showSuccessIcon()) {
      classes.push('is-valid');
    }

    return classes.filter(Boolean).join(' ');
  });

  readonly controlPlaceholder = computed(() => {
    const mode = this.effectiveMode();
    if (mode === 'floating') {
      return this.hasPlaceholder() ? this.placeholderText() : (this.hasLabel() ? this.label() : 'Informe um valor');
    }
    if (mode === 'floating-label') {
      return this.hasPlaceholder() ? this.placeholderText() : (this.hasLabel() ? this.label() : ' ');
    }
    if (this.hasPlaceholder()) return this.placeholderText();
    if (this.inputType() === 'currency') return this.currencyPlaceholder();
    return null;
  });

  readonly ariaLabelText = computed(() => {
    if (this.ariaLabel()) return this.ariaLabel();
    if (this.hasLabel()) return this.label();
    if (this.hasPlaceholder()) return this.placeholderText();
    return null;
  });

  onFocusIn(event: FocusEvent) {
    if (!this.focused) {
      this.focused = true;
      this.stateChanges.next();
    }
  }

  onFocusOut(event: FocusEvent) {
    if (!this._elementRef.nativeElement.contains(event.relatedTarget as Element)) {
      this.touched = true;
      this.focused = false;
      this.onTouched();
      this.getControl()?.markAsTouched();
      this.getInternalControl()?.markAsTouched();
      this.stateChanges.next();
    }
  }

  onContainerClick() {
    if (!this.disabled && this.inputElement) {
      this._focusMonitor.focusVia(this.inputElement, 'program');
    }
  }

  // CVA Registration
  registerOnChange(fn: any): void {
    this.onChange = fn;
  }
  registerOnTouched(fn: any): void {
    this.onTouched = fn;
  }
  setDisabledState(isDisabled: boolean): void {
    this._disabled = isDisabled;
    isDisabled ? this.control.disable({ emitEvent: false }) : this.control.enable({ emitEvent: false });
    this.stateChanges.next();
  }
  writeValue(value: any): void {
    this.control.setValue(value ?? null, { emitEvent: false });
    this.hasValue.set(this.isTruthyValue(value));
    this.validationTick.update((v) => v + 1);
  }

  ngOnDestroy(): void {
    this.stateChanges.complete();
    this.valueSub?.unsubscribe();
    this.statusSub?.unsubscribe();
    this._focusMonitor.stopMonitoring(this._elementRef);
  }

  private isTruthyValue(value: any): boolean {
    if (Array.isArray(value)) return value.length > 0;
    return value !== null && value !== undefined && value !== '';
  }

  private getControl(): AbstractControl | null {
    this.ngControlReady();
    return this.ngControl?.control ?? this.control ?? null;
  }

  private getInternalControl(): AbstractControl | null {
    return this.control ?? null;
  }

  private updateValidators(): void {
    const validators = this.required ? [Validators.required] : [];
    this.control.setValidators(validators);
    this.control.updateValueAndValidity({ emitEvent: false });
  }
}


