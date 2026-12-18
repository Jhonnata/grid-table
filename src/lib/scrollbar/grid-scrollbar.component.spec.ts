import {Component, signal} from '@angular/core';
import {TestBed} from '@angular/core/testing';
import {GridScrollbar} from './grid-scrollbar.component';

@Component({
  imports: [GridScrollbar],
  template: `<div #area class="area"><div class="ngt-table"></div></div>@if (show()) {<ngt-scrollbar [target]="area" />}`,
})
class ScrollbarHost {
  readonly show = signal(true);
}

/** Sub-tabela: a área e a barra dentro da rolagem da tabela principal. */
@Component({
  imports: [GridScrollbar],
  template: `<div class="ngt-scroll"><div class="frame"><div #area class="area"></div><ngt-scrollbar [target]="area" /></div></div>`,
})
class NestedScrollbarHost {}

describe('overlay scrollbar', () => {
  function pointer(type: string, x: number): Event {
    const event = new MouseEvent(type, {bubbles: true, button: 0, clientX: x});
    Object.defineProperty(event, 'pointerId', {value: 1});
    return event;
  }

  /** jsdom não calcula layout: medidas da área (1000 de conteúdo em 400 visíveis) e da barra. */
  function setup(scrollWidth = 1000) {
    const fixture = TestBed.createComponent(ScrollbarHost);
    fixture.detectChanges();
    const area: HTMLElement = fixture.nativeElement.querySelector('.area');
    const bar: HTMLElement = fixture.nativeElement.querySelector('ngt-scrollbar');
    const thumb = bar.querySelector('.ngt-scrollbar__thumb') as HTMLElement;
    let left = 0;
    Object.defineProperty(area, 'scrollWidth', {configurable: true, value: scrollWidth});
    Object.defineProperty(area, 'clientWidth', {configurable: true, value: 400});
    Object.defineProperty(area, 'scrollLeft', {configurable: true, get: () => left, set: value => { left = Math.max(0, Math.min(scrollWidth - 400, value)); }});
    Object.defineProperty(bar, 'clientWidth', {configurable: true, value: 400});
    Object.defineProperty(thumb, 'offsetWidth', {configurable: true, get: () => parseFloat(thumb.style.width) || 0});
    const component = fixture.debugElement.children.find(child => child.name === 'ngt-scrollbar')!.componentInstance as GridScrollbar;
    return {fixture, area, bar, thumb, component};
  }

  it('hides the native bar and sizes the thumb by the visible share of the table', () => {
    const {area, bar, thumb, component} = setup();
    expect(area.classList).toContain('ngt-overlay-scroll');
    area.scrollLeft = 300;
    component.render();
    expect(bar.classList).toContain('ngt-scrollbar--active');
    expect(thumb.style.width).toBe('160px');
    expect(thumb.style.transform).toBe('translateX(120px)');
  });

  it('stays hidden when there is nothing to scroll', () => {
    const {bar, component} = setup(400);
    component.render();
    expect(bar.classList).not.toContain('ngt-scrollbar--active');
  });

  it('scrolls the table proportionally while dragging and restores the page on release', () => {
    const {area, bar, thumb, component} = setup();
    component.render();
    const previousSelection = document.body.style.userSelect;
    thumb.dispatchEvent(pointer('pointerdown', 100));
    expect(bar.classList).toContain('ngt-scrollbar--dragging');
    expect(document.body.style.userSelect).toBe('none');
    document.dispatchEvent(pointer('pointermove', 148));
    expect(area.scrollLeft).toBe(120);
    document.dispatchEvent(pointer('pointerup', 148));
    document.dispatchEvent(pointer('pointermove', 400));
    expect(area.scrollLeft).toBe(120);
    expect(bar.classList).not.toContain('ngt-scrollbar--dragging');
    expect(document.body.style.userSelect).toBe(previousSelection);
  });

  it('forwards horizontal wheel over the bar to the table', () => {
    const {area, bar} = setup();
    bar.dispatchEvent(new WheelEvent('wheel', {deltaY: 90, shiftKey: true, bubbles: true, cancelable: true}));
    expect(area.scrollLeft).toBe(90);
  });

  it('gives the native bar back when removed', () => {
    const {fixture, area} = setup();
    fixture.componentInstance.show.set(false);
    fixture.detectChanges();
    expect(area.classList).not.toContain('ngt-overlay-scroll');
  });

  it('inside another grid, lifts the bar to the bottom of the screen while the table goes past it', () => {
    const fixture = TestBed.createComponent(NestedScrollbarHost);
    fixture.detectChanges();
    const area: HTMLElement = fixture.nativeElement.querySelector('.area');
    const bar: HTMLElement = fixture.nativeElement.querySelector('ngt-scrollbar');
    Object.defineProperty(area, 'scrollWidth', {configurable: true, value: 1000});
    Object.defineProperty(area, 'clientWidth', {configurable: true, value: 400});
    Object.defineProperty(bar, 'clientWidth', {configurable: true, value: 400});
    const component = fixture.debugElement.query(debug => debug.name === 'ngt-scrollbar').componentInstance as GridScrollbar;
    const rect = vi.spyOn(area, 'getBoundingClientRect');
    rect.mockReturnValue({top: window.innerHeight - 200, bottom: window.innerHeight + 300} as DOMRect);
    component.render();
    expect(bar.style.transform).toBe('translateY(-300px)');
    rect.mockReturnValue({top: 100, bottom: window.innerHeight - 50} as DOMRect);
    component.render();
    expect(bar.style.transform).toBe('');
  });
});
