import {Component, signal} from '@angular/core';
import {TestBed} from '@angular/core/testing';
import {GridScrollbar} from './grid-scrollbar.component';

@Component({
  imports: [GridScrollbar],
  template: `<div #area class="area"><div class="ngt-table"></div></div>
    <div class="pagination">@if (show()) {<ngt-scrollbar [target]="area" />}</div>`,
})
class ScrollbarHost {
  readonly show = signal(true);
}

/** Tabela principal com uma sub-tabela aberta dentro, cada uma com o seu controle na linha da paginação. */
@Component({
  imports: [GridScrollbar],
  template: `<div #area class="area"><div #inner class="inner"></div><div class="inner-pagination"><ngt-scrollbar class="inner-bar" [target]="inner" /></div></div>
    <div class="pagination"><ngt-scrollbar class="outer-bar" [target]="area" /></div>`,
})
class NestedScrollbarHost {}

describe('grid scrollbar', () => {
  function pointer(type: string, x: number): Event {
    const event = new MouseEvent(type, {bubbles: true, button: 0, clientX: x});
    Object.defineProperty(event, 'pointerId', {value: 1});
    return event;
  }

  /** jsdom não calcula layout: área com 1000 de conteúdo em 400 visíveis e trilho de 400. */
  function measure(area: HTMLElement, bar: HTMLElement, scrollWidth = 1000) {
    let left = 0;
    Object.defineProperty(area, 'scrollWidth', {configurable: true, value: scrollWidth});
    Object.defineProperty(area, 'clientWidth', {configurable: true, value: 400});
    Object.defineProperty(area, 'scrollLeft', {configurable: true, get: () => left, set: value => { left = Math.max(0, Math.min(scrollWidth - 400, value)); }});
    Object.defineProperty(area, 'scrollBy', {configurable: true, value: (options: ScrollToOptions) => { area.scrollLeft += options.left ?? 0; }});
    const track = bar.querySelector('.ngt-scrollbar__track') as HTMLElement;
    const thumb = track.firstElementChild as HTMLElement;
    Object.defineProperty(track, 'clientWidth', {configurable: true, value: 400});
    Object.defineProperty(thumb, 'offsetWidth', {configurable: true, get: () => parseFloat(thumb.style.width) || 0});
    vi.spyOn(track, 'getBoundingClientRect').mockReturnValue({left: 100} as DOMRect);
    return {track, thumb};
  }

  function setup(scrollWidth = 1000) {
    const fixture = TestBed.createComponent(ScrollbarHost);
    fixture.detectChanges();
    const area: HTMLElement = fixture.nativeElement.querySelector('.area');
    const bar: HTMLElement = fixture.nativeElement.querySelector('ngt-scrollbar');
    const {track, thumb} = measure(area, bar, scrollWidth);
    const [previous, next] = Array.from(bar.querySelectorAll<HTMLButtonElement>('.ngt-scrollbar__step'));
    const component = fixture.debugElement.query(debug => debug.name === 'ngt-scrollbar').componentInstance as GridScrollbar;
    return {fixture, area, bar, track, thumb, previous, next, component};
  }

  it('hides the native bar, sizes the thumb by the visible share and disables the arrow at each end', () => {
    const {area, bar, thumb, previous, next, component} = setup();
    expect(area.classList).toContain('ngt-overlay-scroll');
    component.render();
    expect(bar.classList).toContain('ngt-scrollbar--active');
    expect(thumb.style.width).toBe('160px');
    expect(thumb.style.transform).toBe('translateX(0px)');
    expect(previous.disabled).toBe(true);
    expect(next.disabled).toBe(false);
    area.scrollLeft = 600;
    component.render();
    expect(thumb.style.transform).toBe('translateX(240px)');
    expect(previous.disabled).toBe(false);
    expect(next.disabled).toBe(true);
  });

  it('stays hidden when there is nothing to scroll', () => {
    const {bar, component} = setup(400);
    component.render();
    expect(bar.classList).not.toContain('ngt-scrollbar--active');
  });

  it('scrolls 60% of the visible width with the arrows', () => {
    const {area, previous, next} = setup();
    next.click();
    expect(area.scrollLeft).toBe(240);
    previous.click();
    expect(area.scrollLeft).toBe(0);
  });

  it('jumps to a track click and keeps dragging from there, restoring the page on release', () => {
    const {area, bar, track, component} = setup();
    component.render();
    const previousSelection = document.body.style.userSelect;
    // Clique no meio do trilho (x 300 = 200 dentro dele): o polegar centra ali, 120 de 240 livres = metade dos 600 a rolar.
    track.dispatchEvent(pointer('pointerdown', 300));
    expect(area.scrollLeft).toBe(300);
    expect(bar.classList).toContain('ngt-scrollbar--dragging');
    expect(document.body.style.userSelect).toBe('none');
    document.dispatchEvent(pointer('pointermove', 340));
    expect(area.scrollLeft).toBe(400);
    document.dispatchEvent(pointer('pointerup', 340));
    document.dispatchEvent(pointer('pointermove', 400));
    expect(area.scrollLeft).toBe(400);
    expect(bar.classList).not.toContain('ngt-scrollbar--dragging');
    expect(document.body.style.userSelect).toBe(previousSelection);
  });

  it('drags the thumb from where it is', () => {
    const {area, thumb, component} = setup();
    component.render();
    thumb.dispatchEvent(pointer('pointerdown', 120));
    expect(area.scrollLeft).toBe(0);
    document.dispatchEvent(pointer('pointermove', 168));
    expect(area.scrollLeft).toBe(120);
    document.dispatchEvent(pointer('pointerup', 168));
  });

  it('forwards horizontal wheel over the control to the table', () => {
    const {area, bar} = setup();
    bar.dispatchEvent(new WheelEvent('wheel', {deltaY: 90, shiftKey: true, bubbles: true, cancelable: true}));
    expect(area.scrollLeft).toBe(90);
  });

  it('floats at the bottom of the screen while the pagination row is below it', () => {
    const {area, bar, component} = setup();
    vi.spyOn(area, 'getBoundingClientRect').mockReturnValue({top: window.innerHeight - 400, bottom: window.innerHeight + 260} as DOMRect);
    const rect = vi.spyOn(bar, 'getBoundingClientRect').mockReturnValue({bottom: window.innerHeight + 300} as DOMRect);
    component.render();
    expect(bar.style.transform).toBe('translateY(-308px)');
    expect(bar.classList).toContain('ngt-scrollbar--floating');
    // Já subiu 308: a posição natural continua abaixo, então segue flutuando no mesmo lugar.
    rect.mockReturnValue({bottom: window.innerHeight - 8} as DOMRect);
    component.render();
    expect(bar.style.transform).toBe('translateY(-308px)');
    // Com a paginação à vista, volta para a linha dela.
    rect.mockReturnValue({bottom: window.innerHeight - 358} as DOMRect);
    component.render();
    expect(bar.style.transform).toBe('');
    expect(bar.classList).not.toContain('ngt-scrollbar--floating');
  });

  it('leaves the float to an open sub-table whose control also goes past the screen', () => {
    const fixture = TestBed.createComponent(NestedScrollbarHost);
    fixture.detectChanges();
    const area: HTMLElement = fixture.nativeElement.querySelector('.area');
    const inner: HTMLElement = fixture.nativeElement.querySelector('.inner');
    const outerBar: HTMLElement = fixture.nativeElement.querySelector('.outer-bar');
    const innerBar: HTMLElement = fixture.nativeElement.querySelector('.inner-bar');
    measure(area, outerBar);
    measure(inner, innerBar, 900);
    const [innerControl, outerControl] = fixture.debugElement.queryAll(debug => debug.name === 'ngt-scrollbar')
      .map(debug => debug.componentInstance as GridScrollbar);
    vi.spyOn(area, 'getBoundingClientRect').mockReturnValue({top: 100, bottom: window.innerHeight + 500} as DOMRect);
    vi.spyOn(inner, 'getBoundingClientRect').mockReturnValue({top: 300, bottom: window.innerHeight - 20} as DOMRect);
    vi.spyOn(outerBar, 'getBoundingClientRect').mockReturnValue({bottom: window.innerHeight + 540} as DOMRect);
    const innerRect = vi.spyOn(innerBar, 'getBoundingClientRect').mockReturnValue({bottom: window.innerHeight + 15} as DOMRect);
    innerControl.render();
    outerControl.render();
    expect(innerBar.classList).toContain('ngt-scrollbar--floating');
    expect(outerBar.style.transform).toBe('');
    // A paginação da sub-tabela à vista: a dela fica na linha e a da principal passa a flutuar.
    innerRect.mockReturnValue({bottom: window.innerHeight - 30} as DOMRect);
    innerControl.render();
    outerControl.render();
    expect(innerBar.classList).not.toContain('ngt-scrollbar--floating');
    expect(outerBar.style.transform).toBe('translateY(-548px)');
  });

  it('gives the native bar back when removed', () => {
    const {fixture, area} = setup();
    fixture.componentInstance.show.set(false);
    fixture.detectChanges();
    expect(area.classList).not.toContain('ngt-overlay-scroll');
  });
});
