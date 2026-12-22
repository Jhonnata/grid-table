import {
  AfterContentInit,
  AfterViewInit,
  booleanAttribute,
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  ComponentRef,
  Directive,
  ElementRef,
  EventEmitter,
  forwardRef,
  HostListener,
  inject,
  Input,
  NgZone,
  OnChanges,
  OnDestroy,
  OnInit,
  Optional,
  Output,
  QueryList,
  SimpleChanges,
  TemplateRef,
  ViewChildren,
  ViewContainerRef,
  ViewEncapsulation,
  DOCUMENT
} from '@angular/core';
import {
  filter,
  merge,
  Subject,
  Subscription,
} from "rxjs";

import {FlexibleConnectedPositionStrategy, Overlay, OverlayConfig, OverlayRef} from "@angular/cdk/overlay";
import {ComponentPortal, TemplatePortal} from "@angular/cdk/portal";
import {take} from "rxjs/operators";
import {_getFocusedElementPierceShadowDom} from "@angular/cdk/platform";
import {Directionality} from "@angular/cdk/bidi";
import {
  DOWN_ARROW,
  ESCAPE,
  hasModifierKey,
  LEFT_ARROW,
  ModifierKey,
  PAGE_DOWN,
  PAGE_UP,
  RIGHT_ARROW,
  UP_ARROW
} from "@angular/cdk/keycodes";
import {
  ExtractTypeFromSelection,
  GridCellDropdownPositionX,
  GridCellDropdownPositionY,
  GridEditCellControl,
  IGridEditCellConfig
} from "./grid-edit-cell-config";
import {GRID_EDIT_CELL_SELECTION_MODEL_PROVIDER, GridEditCellSelectionModel} from "./grid-edit-cell-model";
import {environment} from '../../environment';
import {GridEditCellContent} from './grid-edit-cell-content.directive';
import {GridCellTypeRegistry} from '../cell-types/grid-cell-type-registry.service';
import {GridCellEditorService} from './grid-cell-editor.service';
import {IGridColumn} from '../interfaces/grid-interfaces';
import {isInlineEditor} from '../utils/grid-inline-editor';

let gridEditUid = 0;


@Directive({
  selector: '[niftyGridEditCell]',
  standalone: true,
  providers: [
    GRID_EDIT_CELL_SELECTION_MODEL_PROVIDER,
    {provide: forwardRef(() => GridEditCellContent), useExisting: forwardRef(() => GridEditCellDirective)},
  ],
})
export class GridEditCellDirective<C extends GridEditCellControl<D>, S, D = ExtractTypeFromSelection<S>> implements OnDestroy, OnChanges {

  private static currentlyOpen: GridEditCellDirective<any, any, any> | null = null;

  private _inputStateChanges = Subscription.EMPTY;
  private _document = inject(DOCUMENT);
  private readonly cellEditor = inject(GridCellEditorService, {optional: true});
  private editorSub = Subscription.EMPTY;
  @Input() niftyGridEditCell: any;
  @Input() cell: any;
  @Input() options: IGridEditCellConfig = {
    statusApi: `${environment.api}/status/`,
    personApi: `${environment.api}/person/`,
  };
  @Input() field: any;
  @Input() commentsAppendTo: string | HTMLElement | ElementRef<HTMLElement> | null = null;
  @Input() asideSide: 'left' | 'right' = 'right';
  @Input() xPosition: GridCellDropdownPositionX = 'start';
  @Input() yPosition: GridCellDropdownPositionY = 'below';
  @Input({transform: booleanAttribute})
  restoreFocus: boolean = true;
  @Input({transform: booleanAttribute})
  touchUi: boolean = false;

  @Input({transform: booleanAttribute})
  get disabled(): boolean {
    return this._disabled;
  }

  set disabled(value: boolean) {
    if (value !== this._disabled) {
      this._disabled = value;
      if (this._opened || this._overLayRef) {
        this.stateChanges.next(undefined);
      }
    }
  }

  private _disabled: boolean = false;
  private _openedInputState = false;

  get opened(): boolean {
    return this._opened;
  }

  set opened(value: boolean) {
    this._openedInputState = value;
    if (!value) this.close();
  }

  @Input({alias: 'opened', transform: booleanAttribute})
  set openedInput(value: boolean) {
    this.opened = value;
  }

  private _opened: boolean = false;

  @Output() readonly selectedValue: EventEmitter<any> = new EventEmitter<any>();
  @Output('opened') readonly openedStream = new EventEmitter<void>();
  @Output('closed') readonly closedStream = new EventEmitter<void>();
  @Output() readonly viewChanged: EventEmitter<any> = new EventEmitter<any>(
    true,
  );

  id: string = `grid-edit-cell-${gridEditUid++}`;

  private _overLayRef?: OverlayRef | null;
  private _componentRef?: ComponentRef<any> | null;
  private _focusedElementBeforeOpen: HTMLElement | null = null;
  private _actionsPortal: TemplatePortal | null = null;
  private _overlayEventSubscriptions = new Subscription();

  readonly stateChanges = new Subject<void>();
  // @ts-ignore
  associatedInput: C;

  private readonly cellTypes = inject(GridCellTypeRegistry, {optional: true});

  constructor(public element: ElementRef, private _overlay: Overlay, private _ngZone: NgZone, private _viewContainerRef: ViewContainerRef, @Optional() private _dir: Directionality) {
  }

  ngOnChanges(changes: SimpleChanges) {
    if (changes['opened']) {
      if (this._openedInputState) this.open();
      else this.close();
    }
    // Inputs are not guaranteed to arrive in a particular order. Retry an
    // input-requested open once the cell context becomes available.
    if (changes['cell'] && this._openedInputState && !this._opened) {
      this.open();
    }
    const positionChange = changes['xPosition'] || changes['yPosition'];
    if (positionChange && !positionChange.firstChange && this._overLayRef) {
      const positionStrategy = this._overLayRef.getConfig().positionStrategy;
      if (positionStrategy instanceof FlexibleConnectedPositionStrategy) {
        this._setConnectedPositions(positionStrategy);
        if (this.opened) {
          this._overLayRef.updatePosition();
        }
      }
    }

    // Avoid emitting `stateChanges` for high-churn inputs like `{element, column}` object literals.
    // Emitting on every CD cycle can create a change-detection feedback loop (overlay marks for check → CD → ngOnChanges → stateChanges...).
    const stableCellChange = changes['cell']
      ? changes['cell'].previousValue?.element !== changes['cell'].currentValue?.element ||
      changes['cell'].previousValue?.column !== changes['cell'].currentValue?.column
      : false;

    const shouldEmitStateChanges =
      !!changes['disabled'] ||
      !!changes['xPosition'] ||
      !!changes['yPosition'] ||
      !!changes['touchUi'] ||
      !!changes['restoreFocus'] ||
      !!changes['options'] ||
      !!changes['field'] ||
      stableCellChange;

    if (shouldEmitStateChanges && (this._opened || this._overLayRef)) {
      this.stateChanges.next(undefined);
    }
  }

  ngOnDestroy() {
    this.close();
    this._inputStateChanges.unsubscribe();
    this.stateChanges.complete();
  }

  @HostListener('click', ['$event'])
  onClick(event: MouseEvent) {
    if (this._disabled) return;
    const column = this.cell?.column as IGridColumn | undefined;
    if (!column || !['comment', 'activity', 'activities', 'details'].includes(column.type)) return;
    event.stopPropagation();
    this.open();
  }

  @HostListener('dblclick', ['$event'])
  onDbClick(event: MouseEvent) {
    if (this._disabled) return;
    const column = this.cell?.column as IGridColumn | undefined;
    if (!column?.type || column.type === 'switcher') return;
    if (this.isInlineEditor(column)) return;
    this.open();
  }

  open() {
    if (this._opened || this._disabled || this._componentRef?.instance._isAnimating) {
      return;
    }
    if (!this.cell?.column) return;

    const column = this.cell.column as IGridColumn;
    if (this.isInlineEditor(column)) return;

    const active = GridEditCellDirective.currentlyOpen;
    if (active && active !== this) {
      active.close();
    }
    GridEditCellDirective.currentlyOpen = this;
    this._openedInputState = true;

    const field = (this.field ?? column.field) as string;
    if (!field) return;

    this._focusedElementBeforeOpen = _getFocusedElementPierceShadowDom();
    this._opened = true;
    this.openedStream.emit();

    if (!this.cellEditor) {
      this._openOverlay();
      return;
    }

    this.editorSub.unsubscribe();
    this.editorSub = this.cellEditor
      .open({
        anchor: this.element.nativeElement,
        viewContainerRef: this._viewContainerRef,
        row: this.cell.element,
        column,
        field,
        touchUi: this.touchUi,
        xPosition: this.xPosition,
        yPosition: this.yPosition,
        appendTo: this.commentsAppendTo,
        asideSide: this.asideSide,
      })
      .subscribe((result) => {
        if (result.type === 'commit') {
          this.selectedValue.emit(result.change);
          if (['comment', 'activity', 'activities', 'details'].includes(column.type)) return;
        }
        this.close();
      });
  }

  _openOverlay() {
    this._destroyOverlay();
    const isDialog = this.touchUi;
    const editorComponent = this.cellTypes?.resolveEditor(this.cell?.column?.type) ?? GridEditCellContent;
    const portal = new ComponentPortal<any>(editorComponent as any, this._viewContainerRef);
    const overlayRef = (this._overLayRef = this._overlay.create(
      new OverlayConfig({
        positionStrategy: isDialog ? this._getDialogStrategy() : this._getDropdownStrategy(),
        hasBackdrop: true,
        backdropClass: [isDialog ? 'cdk-overlay-dark-backdrop' : 'grid-edit-cell-overlay-transparent-backdrop',],
        direction: this._dir,
        panelClass: `grid-edit-cell-${isDialog ? 'dialog' : 'popup'}`,
        scrollStrategy: this._overlay.scrollStrategies.reposition(),
      })
    ));

    this._overlayEventSubscriptions.add(
      this._getCloseStream(overlayRef).subscribe((event) => {
        if (event) event.preventDefault();
        this.close();
      }),
    );


    this._overlayEventSubscriptions.add(
      overlayRef.keydownEvents().subscribe((event) => {
        const keyCode = event.keyCode;
        if (
          keyCode === UP_ARROW ||
          keyCode === DOWN_ARROW ||
          keyCode === LEFT_ARROW ||
          keyCode === RIGHT_ARROW ||
          keyCode === PAGE_UP ||
          keyCode === PAGE_DOWN
        ) {
          event.preventDefault();
        }
      }),
    );

    this._componentRef = overlayRef.attach(portal);

    this._forwardContentValues(this._componentRef.instance);
    this._componentRef.changeDetectorRef.detectChanges();
    if (!isDialog) {
      this._ngZone.onStable.pipe(take(1)).subscribe(() => overlayRef.updatePosition());
    }
  }

  private _getCloseStream(overlayRef: OverlayRef) {
    const ctrlShiftMetaModifiers: ModifierKey[] = ['ctrlKey', 'shiftKey', 'metaKey'];
    return merge(
      overlayRef.backdropClick(),
      overlayRef.detachments(),
      overlayRef.keydownEvents().pipe(
        filter(event => {
          return (
            (event.keyCode === ESCAPE && !hasModifierKey(event)) ||
            (this.associatedInput && hasModifierKey(event, 'altKey') &&
              event.keyCode === UP_ARROW &&
              ctrlShiftMetaModifiers.every(
                (modifier: ModifierKey) => !hasModifierKey(event, modifier),
              ))
          );
        }),
      ),
    );
  }

  _forwardContentValues(instance: any) {
    if (!instance) return;

    (instance as any).gridCell = this;
    (instance as any).cell = this.cell;
    if ('_dialogLabelId' in instance) {
      (instance as any)._dialogLabelId = this.associatedInput ? this.associatedInput.getOverlayLabelId() : '_';
    }
    if (typeof (instance as any)._assignActions === 'function') {
      (instance as any)._assignActions(this._actionsPortal, false);
    }
  }

  _getDialogStrategy() {
    return this._overlay.position().global().centerHorizontally().centerVertically();
  }

  _getDropdownStrategy() {
    const strategy = this._overlay.position()
      .flexibleConnectedTo(this.element)
      .withFlexibleDimensions(false)
      .withViewportMargin(8)
      .withLockedPosition()
      .withViewportMargin(10)
      .withDefaultOffsetY(5)
    return this._setConnectedPositions(strategy);
  }

  close() {
    this._openedInputState = false;
    if (!this._opened && !this._overLayRef) {
      return;
    }

    const restoreFocus = this.restoreFocus && this._focusedElementBeforeOpen;
    const focused = this._focusedElementBeforeOpen;

    this._opened = false;
    this.closedStream.emit();
    if (GridEditCellDirective.currentlyOpen === this) {
      GridEditCellDirective.currentlyOpen = null;
    }

    this._focusedElementBeforeOpen = null;
    this.editorSub.unsubscribe();
    this.editorSub = Subscription.EMPTY;
    if (GridEditCellDirective.currentlyOpen == null) this.cellEditor?.close();
    this._destroyOverlay();

    if (restoreFocus && focused && typeof focused.focus === 'function') {
      queueMicrotask(() => focused.focus());
    }
  }

  private _destroyOverlay() {
    this._overlayEventSubscriptions.unsubscribe();
    this._overlayEventSubscriptions = new Subscription();

    if (this._overLayRef) {
      this._overLayRef.dispose();
      this._overLayRef = this._componentRef = null;
    }
  }

  private _setConnectedPositions(strategy: FlexibleConnectedPositionStrategy) {
    const horizontal = this.xPosition === 'end' ? 'end' : 'start';
    const oppositeHorizontal = horizontal === 'start' ? 'end' : 'start';
    const below = this.yPosition !== 'above';
    const preferredVertical = {
      originX: horizontal,
      originY: below ? 'bottom' : 'top',
      overlayX: horizontal,
      overlayY: below ? 'top' : 'bottom',
      offsetY: below ? 8 : -8,
    } as const;
    const fallbackVertical = {
      originX: horizontal,
      originY: below ? 'top' : 'bottom',
      overlayX: horizontal,
      overlayY: below ? 'bottom' : 'top',
      offsetY: below ? -8 : 8,
    } as const;
    return strategy.withPositions([
      preferredVertical,
      fallbackVertical,
      {
        originX: oppositeHorizontal,
        originY: 'center',
        overlayX: horizontal,
        overlayY: 'center'
      },
      {
        originX: horizontal,
        originY: 'center',
        overlayX: oppositeHorizontal,
        overlayY: 'center'
      }
    ])
      .withPush(true)
      .withViewportMargin(10)
      .withGrowAfterOpen(true);
  }

  private isInlineEditor(column: IGridColumn | null | undefined): boolean {
    return isInlineEditor(column, ['select', 'text', 'person']);
  }

}
