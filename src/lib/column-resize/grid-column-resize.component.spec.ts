import {Component} from '@angular/core';
import {TestBed} from '@angular/core/testing';
import {GridColumnResize} from './grid-column-resize.component';
import {GridColumnSizing, GridColumnWidthChange} from './grid-column-sizing';
import {IGridColumn} from '../interfaces/grid-interfaces';

@Component({
  imports: [GridColumnResize],
  template: `<div class="ngt-header-cell"><grid-column-resize [column]="column" (widthChange)="changes.push($event)" /></div>`,
})
class ResizeHost {
  column: IGridColumn = {columnDef: 'name', field: 'name', text: 'Nome', type: 'text', minWidth: 120, maxWidth: 300};
  changes: GridColumnWidthChange[] = [];
}

describe('column resize', () => {
  function pointer(type: string, x: number): Event {
    const event = new MouseEvent(type, {bubbles: true, button: 0, clientX: x});
    Object.defineProperty(event, 'pointerId', {value: 1});
    return event;
  }

  function setup() {
    const fixture = TestBed.createComponent(ResizeHost);
    fixture.detectChanges();
    const header = fixture.nativeElement.querySelector('.ngt-header-cell');
    vi.spyOn(header, 'getBoundingClientRect').mockReturnValue({width: 200} as DOMRect);
    return {fixture, handle: fixture.nativeElement.querySelector('.ngt-column-resize-handle')};
  }

  it('clamps drag widths and restores document styles on release', () => {
    const {fixture, handle} = setup();
    const previousCursor = document.body.style.cursor;
    handle.dispatchEvent(pointer('pointerdown', 100));
    expect(document.body.style.cursor).toBe('col-resize');
    document.dispatchEvent(pointer('pointerup', 500));
    expect(fixture.componentInstance.changes).toEqual([{width: 200, phase: 'start'}, {width: 300, phase: 'end'}]);
    expect(document.body.style.cursor).toBe(previousCursor);
  });

  it('cancels drag with Escape and removes listeners', () => {
    const {fixture, handle} = setup();
    handle.dispatchEvent(pointer('pointerdown', 100));
    document.dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}));
    document.dispatchEvent(pointer('pointerup', 500));
    expect(fixture.componentInstance.changes.map(change => change.phase)).toEqual(['start', 'cancel']);
    expect(fixture.nativeElement.querySelector('.ngt-column-resizing')).toBeNull();
  });

  it('supports keyboard sizing and independent local state', () => {
    const {fixture, handle} = setup();
    handle.dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowRight', shiftKey: true, bubbles: true}));
    expect(fixture.componentInstance.changes[0]).toEqual({width: 250, phase: 'end'});
    const first = new GridColumnSizing();
    const second = new GridColumnSizing();
    first.apply('name', {width: 200, phase: 'start'});
    first.apply('name', {width: 240, phase: 'move'});
    first.apply('name', {width: 240, phase: 'cancel'});
    expect(first.widths().has('name')).toBe(false);
    first.apply('name', {width: 220, phase: 'end'});
    expect(second.widths().has('name')).toBe(false);
  });

  it('cleans up an active drag when destroyed', () => {
    const {fixture, handle} = setup();
    const previousCursor = document.body.style.cursor;
    handle.dispatchEvent(pointer('pointerdown', 100));
    fixture.destroy();
    expect(document.body.style.cursor).toBe(previousCursor);
  });
});
