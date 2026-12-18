import {ChangeDetectionStrategy, Component, DOCUMENT, effect, ElementRef, inject, input, NgZone, OnDestroy} from '@angular/core';
import {Platform} from '@angular/cdk/platform';

/** Menor largura do polegar, para continuar fácil de pegar em tabelas muito largas. */
const MIN_THUMB = 24;
/** Quanto do topo da tabela precisa estar à vista para o controle flutuar no fim da tela. */
const MIN_VISIBLE = 80;
/** Distância do controle flutuante até o fim da parte visível da página. */
const FLOAT_GAP = 8;
/** Grades e sub-tabelas que rolam para o lado: não são a rolagem da página. */
const GRID_SCROLL = '.ngt-scroll, .grid-subtable-scroll, .ngt-overlay-scroll';
/** Controle de cada elemento `ngt-scrollbar`: a tabela principal pergunta aos das sub-tabelas se eles vão flutuar. */
const INSTANCES = new WeakMap<Element, GridScrollbar>();

/** `overlay`: controle de rolagem próprio na linha da paginação (padrão); `native`: a barra do navegador. */
export type GridScrollbarMode = 'overlay' | 'native';

/**
 * Rolagem horizontal da área `target` (tabela ou sub-tabela) no lugar da barra do navegador: um controle compacto (‹ trilho ›) na linha
 * da paginação, centrado no espaço livre, que só aparece quando há o que rolar e não ocupa altura além da linha que já existe.
 * As setas rolam 60% da largura visível; o trilho pode ser clicado ou arrastado; Shift+rodinha sobre ele rola a tabela. Com a
 * paginação abaixo da parte visível da página (tabela alta), o controle flutua no fim dela; com uma sub-tabela aberta nessa
 * situação, só o dela flutua. A barra nativa some pela classe `ngt-overlay-scroll` posta em `target`; com `forced-colors` volta a
 * nativa (ver grid-table.layout.css).
 */
@Component({
  selector: 'ngt-scrollbar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {role: 'group', 'aria-label': 'Rolagem horizontal da tabela'},
  template: `
    <button type="button" class="ngt-scrollbar__step" aria-label="Rolar a tabela para a esquerda" (click)="step(-1)">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>
    </button>
    <span class="ngt-scrollbar__track" aria-hidden="true" (pointerdown)="start($event)"><span class="ngt-scrollbar__thumb"></span></span>
    <button type="button" class="ngt-scrollbar__step" aria-label="Rolar a tabela para a direita" (click)="step(1)">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>
    </button>
  `,
})
export class GridScrollbar implements OnDestroy {
  /** Elemento com a rolagem horizontal. */
  target = input.required<HTMLElement>();
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly document = inject(DOCUMENT);
  private readonly zone = inject(NgZone);
  private readonly isBrowser = inject(Platform).isBrowser;
  private frame = 0;
  private stopDrag: (() => void) | null = null;
  /** Área que rola a página (o fim da parte visível); `null` = a janela. */
  private page: HTMLElement | null = null;
  /** Quanto o controle subiu para flutuar no fim da tela. */
  private lift = 0;

  constructor() {
    INSTANCES.set(this.host, this);
    effect((onCleanup) => {
      const target = this.target();
      const view = this.document.defaultView;
      if (!this.isBrowser || !target || !view) return;
      target.classList.add('ngt-overlay-scroll');
      this.page = this.pageScroller();
      const update = () => this.schedule();
      // Rodinha (Shift ou deslize lateral) sobre o controle: rola a tabela, que não é ancestral dele.
      const onWheel = (event: WheelEvent) => {
        const delta = event.deltaX || (event.shiftKey ? event.deltaY : 0);
        if (!delta) return;
        event.preventDefault();
        target.scrollLeft += delta;
      };
      const resize = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(update) : null;
      this.zone.runOutsideAngular(() => {
        target.addEventListener('scroll', update, {passive: true});
        this.host.addEventListener('wheel', onWheel, {passive: false});
        // Rolagem da página (ou de qualquer área) e mudança de tamanho: o controle pode passar a flutuar.
        view.addEventListener('scroll', update, {capture: true, passive: true});
        view.addEventListener('resize', update, {passive: true});
        resize?.observe(target);
        resize?.observe(this.host);
        const table = target.querySelector(':scope > cdk-table, :scope > .ngt-table');
        if (table) resize?.observe(table);
      });
      this.schedule();
      onCleanup(() => {
        target.removeEventListener('scroll', update);
        this.host.removeEventListener('wheel', onWheel);
        view.removeEventListener('scroll', update, {capture: true});
        view.removeEventListener('resize', update);
        resize?.disconnect();
        target.classList.remove('ngt-overlay-scroll');
        if (this.frame) view.cancelAnimationFrame(this.frame);
        this.frame = 0;
      });
    });
  }

  /** Setas: rolam 60% da largura visível (suave, salvo com movimento reduzido). */
  step(direction: -1 | 1): void {
    const target = this.target();
    const left = direction * Math.max(120, Math.round(target.clientWidth * 0.6));
    const reduce = this.document.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (typeof target.scrollBy === 'function') target.scrollBy({left, behavior: reduce ? 'auto' : 'smooth'});
    else target.scrollLeft += left;
  }

  /** Trilho: o clique leva o polegar até ali e, segurando, arrasta; o polegar arrasta de onde está. */
  start(event: PointerEvent): void {
    if (event.button !== 0 || event.isPrimary === false) return;
    event.preventDefault();
    event.stopPropagation();
    this.stopDrag?.();
    const target = this.target();
    const track = event.currentTarget as HTMLElement;
    const thumb = track.firstElementChild as HTMLElement;
    const overflow = target.scrollWidth - target.clientWidth;
    const free = Math.max(1, track.clientWidth - thumb.offsetWidth);
    if (event.target !== thumb) {
      const x = event.clientX - track.getBoundingClientRect().left - thumb.offsetWidth / 2;
      target.scrollLeft = Math.min(overflow, Math.max(0, x / free * overflow));
    }
    const ratio = overflow / free;
    const startX = event.clientX;
    const startLeft = target.scrollLeft;
    try { track.setPointerCapture?.(event.pointerId); } catch { /* Eventos sintéticos podem não ter ponteiro ativo. */ }
    const previousSelection = this.document.body.style.userSelect;
    this.document.body.style.userSelect = 'none';
    this.host.classList.add('ngt-scrollbar--dragging');
    const move = (moveEvent: PointerEvent) => {
      if (moveEvent.pointerId !== event.pointerId) return;
      target.scrollLeft = startLeft + (moveEvent.clientX - startX) * ratio;
    };
    const finish = (up: PointerEvent) => {
      if (up.pointerId === event.pointerId) this.stopDrag?.();
    };
    this.stopDrag = () => {
      if (track.hasPointerCapture?.(event.pointerId)) track.releasePointerCapture(event.pointerId);
      this.document.removeEventListener('pointermove', move);
      this.document.removeEventListener('pointerup', finish);
      this.document.removeEventListener('pointercancel', finish);
      this.document.body.style.userSelect = previousSelection;
      this.host.classList.remove('ngt-scrollbar--dragging');
      this.stopDrag = null;
    };
    this.zone.runOutsideAngular(() => {
      this.document.addEventListener('pointermove', move);
      this.document.addEventListener('pointerup', finish);
      this.document.addEventListener('pointercancel', finish);
    });
  }

  /** Mostra o controle só com o que rolar; posição e tamanho do polegar, setas nas pontas e se flutua. */
  render(): void {
    const target = this.target();
    const overflow = target.scrollWidth - target.clientWidth;
    const active = overflow > 1;
    this.host.classList.toggle('ngt-scrollbar--active', active);
    if (!active) {
      this.setLift(0);
      return;
    }
    const [previous, next] = Array.from(this.host.querySelectorAll<HTMLButtonElement>('.ngt-scrollbar__step'));
    const scrolled = Math.min(1, Math.max(0, target.scrollLeft / overflow));
    if (previous) previous.disabled = target.scrollLeft <= 0;
    if (next) next.disabled = target.scrollLeft >= overflow - 1;
    const track = this.host.querySelector<HTMLElement>('.ngt-scrollbar__track');
    const thumb = track?.firstElementChild as HTMLElement | null;
    const width = track?.clientWidth ?? 0;
    if (thumb && width > 0) {
      const size = Math.min(width, Math.max(MIN_THUMB, Math.round(width * target.clientWidth / target.scrollWidth)));
      thumb.style.width = `${size}px`;
      thumb.style.transform = `translateX(${Math.round((width - size) * scrolled)}px)`;
    }
    this.float(target);
  }

  ngOnDestroy(): void {
    this.stopDrag?.();
    INSTANCES.delete(this.host);
  }

  /**
   * Com a linha da paginação abaixo da parte visível da página e o começo da tabela à vista, o controle sobe até o fim da parte
   * visível. Na tabela principal, não sobe se o de uma sub-tabela aberta ali for flutuar (ficariam um sobre o outro).
   */
  private float(target: HTMLElement): void {
    const view = this.document.defaultView;
    if (!view) return;
    const bottom = this.visibleBottom(view);
    const below = this.floatsAt(bottom);
    const nested = below && Array.from(target.querySelectorAll('ngt-scrollbar')).some(inner => INSTANCES.get(inner)?.floatsAt(bottom));
    const natural = this.host.getBoundingClientRect().bottom + this.lift;
    this.setLift(below && !nested ? Math.round(natural - bottom + FLOAT_GAP) : 0);
  }

  /** Se o controle (ativo) deve flutuar: a posição natural dele abaixo de `bottom` e o começo da tabela à vista. */
  private floatsAt(bottom: number): boolean {
    if (!this.host.classList.contains('ngt-scrollbar--active')) return false;
    const natural = this.host.getBoundingClientRect().bottom + this.lift;
    return natural > bottom && this.target().getBoundingClientRect().top + MIN_VISIBLE < bottom;
  }

  private setLift(lift: number): void {
    if (lift === this.lift) return;
    this.lift = lift;
    this.host.style.transform = lift ? `translateY(${-lift}px)` : '';
    this.host.classList.toggle('ngt-scrollbar--floating', lift > 0);
  }

  /** Fim da parte visível: o da área que rola a página, descontado o padding de baixo dela (como o `sticky`), ou o da janela. */
  private visibleBottom(view: Window): number {
    const page = this.page;
    if (!page) return view.innerHeight;
    const edge = page.getBoundingClientRect().top + page.clientTop + page.clientHeight - (parseFloat(view.getComputedStyle(page).paddingBottom) || 0);
    return Math.min(view.innerHeight, edge);
  }

  /** Primeiro ancestral que rola na vertical, sem contar as grades; sem nenhum, a página rola na janela. */
  private pageScroller(): HTMLElement | null {
    const view = this.document.defaultView;
    for (let el = this.host.parentElement; el && el !== this.document.body && el !== this.document.documentElement; el = el.parentElement) {
      if (el.matches(GRID_SCROLL)) continue;
      if (/(auto|scroll|overlay)/.test(view?.getComputedStyle(el).overflowY ?? '')) return el;
    }
    return null;
  }

  private schedule(): void {
    const view = this.document.defaultView;
    if (!view || this.frame) return;
    this.frame = view.requestAnimationFrame(() => {
      this.frame = 0;
      this.render();
    });
  }
}
