import {signal} from '@angular/core';

export interface GridColumnWidthChange {
  width: number;
  phase: 'start' | 'move' | 'end' | 'cancel';
}

/** Width overrides belong to a grid instance, never to the caller's column objects. */
export class GridColumnSizing {
  readonly widths = signal<ReadonlyMap<string, number>>(new Map());
  private previous: number | undefined;

  apply(key: string, change: GridColumnWidthChange): void {
    if (change.phase === 'start') { this.previous = this.widths().get(key); return; }
    const next = new Map(this.widths());
    if (change.phase === 'cancel') {
      if (this.previous == null) next.delete(key); else next.set(key, this.previous);
    } else next.set(key, change.width);
    this.widths.set(next);
  }
}
