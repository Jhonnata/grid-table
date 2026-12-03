import {Directive, ElementRef, inject, Input, numberAttribute, OnDestroy, ViewContainerRef} from '@angular/core';
import {Overlay, OverlayRef} from '@angular/cdk/overlay';
import {ComponentPortal} from '@angular/cdk/portal';
import {GridCellErrorPopoverComponent} from './grid-cell-error-popover.component';

@Directive({
  selector: '[gridCellErrorPopover]',
  standalone: true,
  host: {
    '(mouseenter)': 'scheduleOpen()',
    '(mouseleave)': 'close()',
    '(focusin)': 'open()',
    '(focusout)': 'close()',
  },
})
export class GridCellErrorPopoverDirective implements OnDestroy {
  @Input() gridCellErrorPopover = '';
  @Input() gridCellErrorPopoverTitle = 'Erro ao salvar';
  @Input({transform: numberAttribute}) gridCellErrorPopoverDelay = 200;

  private readonly overlay = inject(Overlay);
  private readonly element = inject(ElementRef<HTMLElement>);
  private readonly viewContainerRef = inject(ViewContainerRef);
  private overlayRef: OverlayRef | null = null;
  private openTimer: ReturnType<typeof setTimeout> | null = null;

  scheduleOpen(): void {
    this.clearOpenTimer();
    if (!this.gridCellErrorPopover) return;
    this.openTimer = setTimeout(() => {
      this.openTimer = null;
      this.open();
    }, Math.max(0, this.gridCellErrorPopoverDelay));
  }

  open(): void {
    this.clearOpenTimer();
    if (!this.gridCellErrorPopover || this.overlayRef) return;

    const positionStrategy = this.overlay
      .position()
      .flexibleConnectedTo(this.element)
      .withFlexibleDimensions(false)
      .withViewportMargin(8)
      .withPush(true)
      .withPositions([
        {originX: 'center', originY: 'top', overlayX: 'center', overlayY: 'bottom', offsetY: -8},
        {originX: 'center', originY: 'bottom', overlayX: 'center', overlayY: 'top', offsetY: 8},
      ]);
    const overlayRef = this.overlay.create({
      positionStrategy,
      panelClass: 'ngt-cell-error-popover-pane',
      scrollStrategy: this.overlay.scrollStrategies.reposition(),
    });
    const componentRef = overlayRef.attach(
      new ComponentPortal(GridCellErrorPopoverComponent, this.viewContainerRef),
    );
    componentRef.instance.title = this.gridCellErrorPopoverTitle;
    componentRef.instance.message = this.gridCellErrorPopover;
    componentRef.changeDetectorRef.detectChanges();
    this.overlayRef = overlayRef;
  }

  close(): void {
    this.clearOpenTimer();
    this.overlayRef?.dispose();
    this.overlayRef = null;
  }

  ngOnDestroy(): void {
    this.close();
  }

  private clearOpenTimer(): void {
    if (this.openTimer !== null) {
      clearTimeout(this.openTimer);
      this.openTimer = null;
    }
  }
}
