import {
  ChangeDetectionStrategy,
  Component,
  ComponentRef,
  computed,
  effect,
  inject,
  input,
  OnInit,
  OnDestroy,
  output,
  TemplateRef,
  Type,
  ViewContainerRef,
  viewChild,
} from '@angular/core';
import {Subscription} from 'rxjs';
import {GridCellTypeRegistry} from '../cell-types/grid-cell-type-registry.service';
import {GridCellTypeDefinition} from '../cell-types/grid-cell-types';
import {IGridColumn, IGridRow} from '../interfaces/grid-interfaces';
import {isGridColumnEditable} from '../utils/grid-column-value';

@Component({
  selector: '[grid-template-cell]',
  host: {
    '[style]': 'valueComputed()?.style',
    '[class.nifty-flex-input-cell]': 'isFlexInputCell',
    '[class.nifty-flex-cell-inner]': 'isFlexCellInner',
    '[class.nifty-flex-input-cell-default]': '!isEditable',
    '[class.cursor-point]': 'isEditable',
    '[class.ngt-text-start]': 'alignment() === "left"',
    '[class.ngt-text-center]': 'alignment() === "center"',
    '[class.ngt-text-end]': 'alignment() === "right"',
    '[style.justify-content]': 'getColumnStyle(column())["justify-content"]',
    '[style.align-items]': 'getColumnStyle(column())["align-items"]',
    'class': 'ngt-flex'
  },
  template: `
    <ng-container #outlet></ng-container>
    <ng-template #invalid>
      <span class="ngt-font-semibold ngt-flex ngt-flex-col ngt-text-danger">
        <i class="fs-5 pli-danger"></i>
        <small class="ngt-text-xxs">Tipo inválido</small>
      </span>
    </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class GridTemplateCell implements OnInit, OnDestroy {
  element = input.required<IGridRow>();
  column = input.required<IGridColumn>();
  listVersion = input(0);
  isFirstColumn = input(false);

  handleItemChange = output<any>();

  private readonly registry = inject(GridCellTypeRegistry);
  private readonly outlet = viewChild.required('outlet', {read: ViewContainerRef});
  private readonly invalidTpl = viewChild.required<TemplateRef<unknown>>('invalid');

  private rendererRef: ComponentRef<unknown> | null = null;
  private rendererType: Type<unknown> | null = null;
  private outputSub = Subscription.EMPTY;
  private showingInvalid = false;

  private readonly ctx = computed(() => {
    this.listVersion();
    return this.registry.buildContext(this.element(), this.column());
  });
  valueComputed = computed(() => this.ctx().displayValue);

  alignment = computed(() => {
    const col = this.column();
    if (!col) return 'left';

    // Se a coluna for do tipo textbox ou person, forçamos o alinhamento à esquerda
    if (col.type === 'textbox' || col.type === 'person') return 'left';

    if (col.align) return col.align;

    // Se a célula estiver vazia e for editável, o ícone pli-add deve ser centralizado
    const value = this.ctx().value;
    const hasValue = value != null && value !== '' && value !== '-';
    if (!hasValue && col.editable) {
      return 'center';
    }

    return ['status', 'switcher', 'comment', 'activity', 'activities', 'details'].includes(col.type) ? 'center' : 'left';
  });

  get isFlexInputCell(): boolean {
    return !this.isSpecialColumn && this.isEditable;
  }

  get isEditable(): boolean { return isGridColumnEditable(this.column()); }

  get isFlexCellInner(): boolean {
    return this.isSpecialColumn;
  }

  get isSpecialColumn(): boolean {
    return ['status', 'person', 'switcher', 'comment', 'activity', 'activities', 'details'].includes(this.column()?.type);
  }

  public getColumnStyle(column: IGridColumn): Record<string, string> {
    const styles: Record<string, string> = {};
    const align = this.alignment();
    styles['justify-content'] = this.resolveJustify(align);

    const valign = column.valign || 'middle';
    styles['align-items'] = this.resolveValign(valign);

    return styles;
  }

  private resolveJustify(align: 'left' | 'center' | 'right'): string {
    switch (align) {
      case 'center':
        return 'center';
      case 'right':
        return 'flex-end';
      default:
        return 'flex-start';
    }
  }

  private resolveValign(valign: 'top' | 'middle' | 'bottom'): string {
    switch (valign) {
      case 'top':
        return 'flex-start';
      case 'bottom':
        return 'flex-end';
      default:
        return 'center';
    }
  }

  constructor() {
    this.listVersion(); // keep for reactivity if needed elsewhere

    effect(() => {
      const column = this.column();
      const ctx = this.ctx();
      const outlet = this.outlet();

      const def = this.registry.resolve(column?.type) satisfies GridCellTypeDefinition | null;
      const renderer = def?.renderer ?? null;

      if (!renderer) {
        if (!this.showingInvalid || this.rendererRef) {
          this.teardownRenderer();
          outlet.clear();
          outlet.createEmbeddedView(this.invalidTpl());
          this.showingInvalid = true;
        }
        return;
      }

      this.showingInvalid = false;

      if (!this.rendererRef || this.rendererType !== renderer) {
        this.teardownRenderer();
        outlet.clear();
        this.rendererRef = outlet.createComponent(renderer);
        this.rendererType = renderer;
        this.wireOutputs(def);
      }

      const inputs = def?.mapRendererInputs?.(ctx) ?? {value: ctx.displayValue};
      for (const [name, value] of Object.entries(inputs)) {
        this.rendererRef.setInput(name, value);
      }

      this.rendererRef.changeDetectorRef.markForCheck();
    });
  }

  ngOnInit() {
  }

  ngOnDestroy(): void {
    this.teardownRenderer();
  }

  private wireOutputs(def: GridCellTypeDefinition | null): void {
    this.outputSub.unsubscribe();
    this.outputSub = new Subscription();

    const instance: any = this.rendererRef?.instance;
    if (!instance) return;

    for (const name of def?.forwardRendererOutputs ?? []) {
      const emitter = instance?.[name];
      if (emitter && typeof emitter.subscribe === 'function') {
        this.outputSub.add(emitter.subscribe((value: any) => this.handleItemChange.emit(value)));
      }
    }
  }

  private teardownRenderer(): void {
    this.outputSub.unsubscribe();
    this.outputSub = Subscription.EMPTY;
    this.rendererRef?.destroy();
    this.rendererRef = null;
    this.rendererType = null;
  }
}

