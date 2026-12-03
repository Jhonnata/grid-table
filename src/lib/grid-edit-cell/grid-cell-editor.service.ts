import {Directionality} from '@angular/cdk/bidi';
import {FlexibleConnectedPositionStrategy, Overlay, OverlayConfig, OverlayRef} from '@angular/cdk/overlay';
import {ComponentPortal} from '@angular/cdk/portal';
import {ESCAPE, hasModifierKey} from '@angular/cdk/keycodes';
import {DOCUMENT, ElementRef, EventEmitter, inject, Injectable, NgZone, OnDestroy, ViewContainerRef} from '@angular/core';
import {FocusTrap, FocusTrapFactory} from '@angular/cdk/a11y';
import {merge, Observable, Subject, Subscription} from 'rxjs';
import {filter, take} from 'rxjs/operators';
import {IGridColumn, IGridRow} from '../interfaces/grid-interfaces';
import {GridEditCellContent} from './grid-edit-cell-content.directive';
import {GridCellTypeRegistry} from '../cell-types/grid-cell-type-registry.service';
import {GridCellDropdownPositionX, GridCellDropdownPositionY} from './grid-edit-cell-config';

export type GridCellEditorResult =
  | { type: 'commit'; change: { value: any; field: string; status?: string } }
  | { type: 'cancel' };

export interface GridCellEditorOpenArgs {
  anchor: HTMLElement;
  viewContainerRef: ViewContainerRef;
  row: IGridRow;
  column: IGridColumn;
  field: string;
  touchUi?: boolean;
  xPosition?: GridCellDropdownPositionX;
  yPosition?: GridCellDropdownPositionY;
  appendTo?: string | HTMLElement | ElementRef<HTMLElement> | null;
}

@Injectable()
export class GridCellEditorService implements OnDestroy {
  private readonly document = inject(DOCUMENT);
  private readonly focusTrapFactory = inject(FocusTrapFactory);
  private focusTrap: FocusTrap | null = null;
  private restoreContainer: (() => void) | null = null;
  private restoreAnchor: (() => void) | null = null;
  private stateChanges: Subject<void> | null = null;
  private readonly overlay = inject(Overlay);
  private readonly ngZone = inject(NgZone);
  private readonly dir = inject(Directionality, {optional: true});
  private readonly cellTypes = inject(GridCellTypeRegistry, {optional: true});

  private overlayRef: OverlayRef | null = null;
  private overlaySubs = Subscription.EMPTY;
  private activeResult$: Subject<GridCellEditorResult> | null = null;

  open(args: GridCellEditorOpenArgs): Observable<GridCellEditorResult> {
    this.close({type: 'cancel'});

    const {anchor, viewContainerRef, row, column, field, touchUi, xPosition, yPosition} = args;
    const isDialog = !!touchUi;
    const isAside = column.type === 'comment';
    const result$ = new Subject<GridCellEditorResult>();
    this.activeResult$ = result$;

    const positionStrategy = isAside
      ? this.overlay.position().global().right('0').top('0')
      : isDialog
      ? this.overlay.position().global().centerHorizontally().centerVertically()
      : this.overlay
          .position()
          .flexibleConnectedTo(anchor)
          .withFlexibleDimensions(false)
          .withViewportMargin(8)
          .withPush(true)
          .withDefaultOffsetY(5)
          .withPositions(this.getPositionsForAnchor(anchor, xPosition, yPosition));

    const overlayRef = (this.overlayRef = this.overlay.create(
      new OverlayConfig({
        positionStrategy,
        hasBackdrop: true,
        backdropClass: [isDialog || isAside ? 'cdk-overlay-dark-backdrop' : 'grid-edit-cell-overlay-transparent-backdrop'],
        direction: this.dir ?? undefined,
        panelClass: [`grid-edit-cell-${isAside ? 'aside' : isDialog ? 'dialog' : 'popup'}`, ...(!isAside && !isDialog ? ['ngt-anchored-editor'] : [])],
        width: isAside ? 'min(480px, 100%)' : undefined,
        height: isAside ? '100%' : undefined,
        maxWidth: '100vw',
        maxHeight: '100dvh',
        scrollStrategy: isAside ? this.overlay.scrollStrategies.noop() : this.overlay.scrollStrategies.reposition(),
      }),
    ));

    const editorComponent = this.cellTypes?.resolveEditor(column?.type) ?? GridEditCellContent;
    const portal = new ComponentPortal<any>(editorComponent as any, viewContainerRef);
    const componentRef = overlayRef.attach(portal);

    const selectedValue = new EventEmitter<{ value: any; field: string; status?: string }>();
    const stateChanges = new Subject<void>();
    this.stateChanges = stateChanges;

    const close = () => this.close();
    const gridCellStub = {
      touchUi: isDialog,
      field,
      element: new ElementRef(anchor),
      selectedValue,
      stateChanges,
      updatePosition: () => queueMicrotask(() => {
        if (this.overlayRef === overlayRef) overlayRef.updatePosition();
      }),
      close,
    } as any;

    componentRef.instance.gridCell = gridCellStub;
    componentRef.instance.cell = {element: row, column};
    // Initialize the draft before focus or a fast input event can reach the popup.
    // Deferring ngOnInit could overwrite the first keystrokes with the stored value.
    componentRef.changeDetectorRef.detectChanges();
    if (isAside) this.attachAsideTo(overlayRef, column.options?.appendTo ?? args.appendTo);

    this.overlaySubs = new Subscription();
    const origin = anchor.closest<HTMLElement>('[role="gridcell"], .ngt-data-cell') ?? anchor;
    const wasEditing = origin.classList.contains('ngt-cell-editing');
    origin.classList.add('ngt-cell-editing');
    this.restoreAnchor = () => { if (!wasEditing) origin.classList.remove('ngt-cell-editing'); };
    if (positionStrategy instanceof FlexibleConnectedPositionStrategy) {
      overlayRef.overlayElement.dataset['ngtSide'] = 'below';
      this.overlaySubs.add(positionStrategy.positionChanges.subscribe(change => {
        const panel = overlayRef.overlayElement;
        panel.dataset['ngtSide'] = change.connectionPair.overlayY === 'top' ? 'below' : 'above';
        this.scheduleConnectedOverlayFit(overlayRef, anchor);
      }));
    }

    this.overlaySubs.add(selectedValue.subscribe((change) => {
      if (isAside) {
        this.activeResult$?.next({type: 'commit', change});
      } else {
        this.close({type: 'commit', change});
      }
    }));

    this.overlaySubs.add(
      merge(
        overlayRef.backdropClick(),
        overlayRef.detachments(),
        overlayRef.keydownEvents().pipe(
          filter((event) => event.keyCode === ESCAPE && !hasModifierKey(event)),
        ),
      )
        .pipe(take(1))
        .subscribe(() => this.close({type: 'cancel'})),
    );

    if (!isDialog && !isAside) {
      this.overlaySubs.add(
        this.ngZone.onStable.pipe(take(1)).subscribe(() => {
          overlayRef.updatePosition();
          this.focusFirstElement(overlayRef);
        }),
      );
    } else {
      this.overlaySubs.add(this.ngZone.onStable.pipe(take(1)).subscribe(() => this.focusFirstElement(overlayRef)));
    }

    // Also works with zoneless Angular, where NgZone.onStable may never emit.
    queueMicrotask(() => {
      if (this.overlayRef !== overlayRef) return;
      if (isDialog || isAside) this.focusTrap = this.focusTrapFactory.create(overlayRef.overlayElement);
      overlayRef.updatePosition();
      if (!isDialog && !isAside) this.scheduleConnectedOverlayFit(overlayRef, anchor);
      this.focusFirstElement(overlayRef);
    });

    return result$.asObservable();
  }

  close(result?: GridCellEditorResult): void {
    const overlayRef = this.overlayRef;
    const outcome = result ?? {type: 'cancel'};

    this.overlaySubs.unsubscribe();
    this.overlaySubs = Subscription.EMPTY;
    this.focusTrap?.destroy();
    this.focusTrap = null;
    this.stateChanges?.complete();
    this.stateChanges = null;

    if (overlayRef) {
      this.overlayRef = null;
      overlayRef.dispose();
    }
    this.restoreContainer?.();
    this.restoreContainer = null;
    this.restoreAnchor?.();
    this.restoreAnchor = null;

    const active = this.activeResult$;
    this.activeResult$ = null;
    if (active) {
      active.next(outcome);
      active.complete();
    }
  }

  ngOnDestroy(): void {
    this.close();
  }

  private attachAsideTo(ref: OverlayRef, target?: string | HTMLElement | ElementRef<HTMLElement> | null): void {
    let container: HTMLElement | null = null;
    if (typeof target === 'string') {
      try { container = this.document.querySelector<HTMLElement>(target); } catch { /* Invalid selectors fall back to body. */ }
    } else {
      container = target instanceof ElementRef ? target.nativeElement : target ?? null;
    }
    if (!container || container === this.document.body) return;
    const host = this.document.createElement('div');
    host.className = 'ngt-aside-container';
    const previousPosition = container.style.position;
    const needsPosition = this.document.defaultView?.getComputedStyle(container).position === 'static';
    if (needsPosition) container.style.position = 'relative';
    container.appendChild(host);
    if (ref.backdropElement) host.appendChild(ref.backdropElement);
    host.appendChild(ref.hostElement);
    this.restoreContainer = () => {
      host.remove();
      if (needsPosition && container!.style.position === 'relative') container!.style.position = previousPosition;
    };
  }

  private getPositionsForAnchor(
    anchor: HTMLElement,
    xPosition: GridCellDropdownPositionX = 'start',
    yPosition: GridCellDropdownPositionY = 'below',
  ) {
    if (typeof window === 'undefined') {
      return [];
    }
    const horizontal: 'start' | 'end' = xPosition === 'end' ? 'end' : 'start';
    const below = yPosition !== 'above';
    return [
      {
        originX: horizontal,
        originY: below ? ('bottom' as const) : ('top' as const),
        overlayX: horizontal,
        overlayY: below ? ('top' as const) : ('bottom' as const),
        offsetY: below ? 10 : -10,
      },
      {
        originX: horizontal,
        originY: below ? ('top' as const) : ('bottom' as const),
        overlayX: horizontal,
        overlayY: below ? ('bottom' as const) : ('top' as const),
        offsetY: below ? -10 : 10,
      },
    ];
  }

  private focusFirstElement(overlayRef: OverlayRef): void {
    const panel = overlayRef.overlayElement;
    if (!panel) return;

    if (!panel.hasAttribute('tabindex')) {
      panel.tabIndex = -1;
    }

    const focusable =
      panel.querySelector<HTMLElement>('input:not([disabled]),textarea:not([disabled]),select:not([disabled])') ??
      panel.querySelector<HTMLElement>('button:not([disabled]):not([tabindex="-1"]),[tabindex]:not([tabindex="-1"])');
    (focusable ?? panel).focus({preventScroll: true});
  }

  private scheduleConnectedOverlayFit(overlayRef: OverlayRef, anchor: HTMLElement): void {
    const view = this.document.defaultView;
    const fit = () => {
      if (this.overlayRef !== overlayRef || !overlayRef.hasAttached()) return;
      const panel = overlayRef.overlayElement;
      panel.style.removeProperty('translate');
      const rect = panel.getBoundingClientRect();
      const margin = 8;
      const viewportWidth = view?.innerWidth ?? this.document.documentElement.clientWidth;
      const viewportHeight = view?.innerHeight ?? this.document.documentElement.clientHeight;
      let x = 0;
      let y = 0;
      if (rect.left < margin) x = margin - rect.left;
      else if (rect.right > viewportWidth - margin) x = viewportWidth - margin - rect.right;
      if (rect.top < margin) y = margin - rect.top;
      else if (rect.bottom > viewportHeight - margin) y = viewportHeight - margin - rect.bottom;
      if (x || y) panel.style.setProperty('translate', `${Math.round(x)}px ${Math.round(y)}px`);
      const adjusted = panel.getBoundingClientRect();
      const cell = anchor.getBoundingClientRect();
      const center = cell.left + cell.width / 2 - adjusted.left;
      panel.style.setProperty('--ngt-arrow-x', `${Math.max(14, Math.min(adjusted.width - 14, center))}px`);
    };
    if (view?.requestAnimationFrame) view.requestAnimationFrame(fit);
    else queueMicrotask(fit);
  }
}

