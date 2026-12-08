import {ChangeDetectionStrategy, Component, DOCUMENT, ElementRef, inject, input, NgZone, OnDestroy, output} from '@angular/core';
import {IGridColumn} from '../interfaces/grid-interfaces';
import {GridColumnWidthChange} from './grid-column-sizing';
import {GRID_COLUMN_MIN_WIDTH} from './grid-column-layout';

@Component({
  selector: 'grid-column-resize',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (enabled() && column().resizable !== false) {
      <span class="ngt-column-resize-handle" role="separator" aria-orientation="vertical" tabindex="0"
            [attr.aria-label]="'Redimensionar coluna ' + column().text" [attr.title]="'Redimensionar coluna ' + column().text"
            [attr.aria-valuemin]="minWidth()" [attr.aria-valuemax]="maxWidth()" [attr.aria-valuenow]="width()"
            (pointerdown)="start($event)" (keydown)="onKeydown($event)" (click)="$event.stopPropagation()"
            (dblclick)="$event.stopPropagation()"></span>
    }
  `,
  styles: [`
    :host { display: contents; }
    .ngt-column-resize-handle { position: absolute; z-index: 10; top: 0; right: 0; width: 7px; height: 100%; cursor: col-resize; touch-action: none; }
    .ngt-column-resize-handle::after { content: ''; position: absolute; right: 0; top: 0; width: 2px; height: 100%; background: #0073ea; opacity: 0; }
    .ngt-column-resize-handle:hover::after, .ngt-column-resize-handle:focus-visible::after { opacity: 1; }
    .ngt-column-resize-handle:focus-visible { outline: 2px solid #0073ea; outline-offset: -2px; }
  `],
})
export class GridColumnResize implements OnDestroy {
  column = input.required<IGridColumn>();
  enabled = input(true);
  width = input<number | null>(null);
  widthChange = output<GridColumnWidthChange>();
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly document = inject(DOCUMENT);
  private readonly zone = inject(NgZone);
  private cleanup: (() => void) | null = null;

  minWidth(): number { return Math.max(GRID_COLUMN_MIN_WIDTH, this.column().minWidth ?? GRID_COLUMN_MIN_WIDTH); }
  maxWidth(): number { return Math.max(this.minWidth(), this.column().maxWidth ?? 1200); }
  private clamp(width: number): number { return Math.round(Math.max(this.minWidth(), Math.min(this.maxWidth(), width))); }
  private header(): HTMLElement | null { return this.element.nativeElement.closest<HTMLElement>('.ngt-header-cell'); }

  start(event: PointerEvent): void {
    if (event.button !== 0 || event.isPrimary === false || !this.enabled() || this.column().resizable === false) return;
    event.preventDefault();
    event.stopPropagation();
    this.cleanup?.();
    const header = this.header();
    const view = this.document.defaultView;
    if (!header || !view) return;
    const startWidth = header.getBoundingClientRect().width;
    const startX = event.clientX;
    const handle = event.currentTarget as HTMLElement;
    try { handle.setPointerCapture?.(event.pointerId); } catch { /* Synthetic pointer events may not be active. */ }
    const direction = view.getComputedStyle(header).direction === 'rtl' ? -1 : 1;
    const previousCursor = this.document.body.style.cursor;
    const previousSelection = this.document.body.style.userSelect;
    this.document.body.style.cursor = 'col-resize';
    this.document.body.style.userSelect = 'none';
    header.classList.add('ngt-column-resizing');
    this.widthChange.emit({width: startWidth, phase: 'start'});
    let width = startWidth;
    let frame = 0;
    const emit = (phase: GridColumnWidthChange['phase']) => this.zone.run(() => this.widthChange.emit({width, phase}));
    const move = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== event.pointerId) return;
      width = this.clamp(startWidth + (moveEvent.clientX - startX) * direction);
      if (!frame) frame = view.requestAnimationFrame(() => { frame = 0; emit('move'); });
    };
    const finish = (up: PointerEvent) => {
      if (up.pointerId !== event.pointerId) return;
      width = this.clamp(startWidth + (up.clientX - startX) * direction);
      emit(up.type === 'pointercancel' || Math.abs(up.clientX - startX) < 1 ? 'cancel' : 'end');
      this.cleanup?.();
    };
    const key = (keyEvent: KeyboardEvent) => {
      if (keyEvent.key !== 'Escape') return;
      keyEvent.preventDefault();
      keyEvent.stopPropagation();
      emit('cancel');
      this.cleanup?.();
    };
    this.cleanup = () => {
      if (frame) view.cancelAnimationFrame(frame);
      if (handle.hasPointerCapture?.(event.pointerId)) handle.releasePointerCapture(event.pointerId);
      this.document.removeEventListener('pointermove', move);
      this.document.removeEventListener('pointerup', finish);
      this.document.removeEventListener('pointercancel', finish);
      this.document.removeEventListener('keydown', key, true);
      view.removeEventListener('blur', cancel);
      header.classList.remove('ngt-column-resizing');
      this.document.body.style.cursor = previousCursor;
      this.document.body.style.userSelect = previousSelection;
      this.cleanup = null;
    };
    const cancel = () => { emit('cancel'); this.cleanup?.(); };
    this.zone.runOutsideAngular(() => {
      this.document.addEventListener('pointermove', move);
      this.document.addEventListener('pointerup', finish);
      this.document.addEventListener('pointercancel', finish);
      this.document.addEventListener('keydown', key, true);
      view.addEventListener('blur', cancel);
    });
  }

  onKeydown(event: KeyboardEvent): void {
    event.stopPropagation();
    if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const current = this.header()?.getBoundingClientRect().width ?? this.width() ?? this.minWidth();
    const step = event.shiftKey ? 50 : 10;
    const width = event.key === 'Home' ? this.minWidth() : event.key === 'End' ? this.maxWidth()
      : this.clamp(current + (event.key === 'ArrowRight' ? step : -step));
    this.widthChange.emit({width, phase: 'end'});
  }

  ngOnDestroy(): void { this.cleanup?.(); }
}
