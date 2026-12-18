import {ChangeDetectionStrategy, Component, DOCUMENT, effect, ElementRef, inject, input, NgZone, OnDestroy} from '@angular/core';
import {Platform} from '@angular/cdk/platform';

/** Menor largura do polegar, para continuar fácil de pegar em tabelas muito largas. */
const MIN_THUMB = 32;

/** `overlay`: barra fina sobre a tabela (padrão); `native`: a do navegador. */
export type GridScrollbarMode = 'overlay' | 'native';

/**
 * Barra de rolagem horizontal desenhada sobre a borda de baixo da área que rola (`target`), no lugar da nativa: não ocupa altura (não
 * empurra a paginação), aparece com o mouse sobre a tabela, ao rolar e ao arrastar e fica no fim da parte visível da página enquanto a
 * tabela passa dele (na principal, pelo `sticky` do CSS; na sub-tabela, que fica dentro da rolagem da principal, por código). A nativa
 * some pela classe `ngt-overlay-scroll` posta em `target`; com `forced-colors` volta a nativa (ver grid-table.layout.css).
 */
@Component({
  selector: 'ngt-scrollbar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {'aria-hidden': 'true'},
  template: `<span class="ngt-scrollbar__thumb" (pointerdown)="start($event)"></span>`,
})
export class GridScrollbar implements OnDestroy {
  /** Elemento com a rolagem horizontal; a barra é o irmão seguinte dele. */
  target = input.required<HTMLElement>();
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly document = inject(DOCUMENT);
  private readonly zone = inject(NgZone);
  private readonly isBrowser = inject(Platform).isBrowser;
  private frame = 0;
  private scrollingTimer = 0;
  private stopDrag: (() => void) | null = null;
  /** Barra dentro da rolagem de outra grade (sub-tabela): lá o `sticky` não acompanha a página, então ela sobe por código. */
  private follows = false;
  /** Área que rola a página (o fim da parte visível); `null` = a janela. */
  private page: HTMLElement | null = null;

  constructor() {
    effect((onCleanup) => {
      const target = this.target();
      const view = this.document.defaultView;
      if (!this.isBrowser || !target || !view) return;
      target.classList.add('ngt-overlay-scroll');
      const outer = this.host.parentElement?.closest<HTMLElement>('.ngt-scroll, .ngt-overlay-scroll') ?? null;
      this.follows = !!outer;
      this.page = outer ? this.pageScroller(outer) : null;
      const onPage = () => this.schedule();
      const onScroll = () => {
        this.host.classList.add('ngt-scrollbar--scrolling');
        view.clearTimeout(this.scrollingTimer);
        this.scrollingTimer = view.setTimeout(() => this.host.classList.remove('ngt-scrollbar--scrolling'), 900);
        this.schedule();
      };
      // Rodinha (Shift ou deslize lateral) sobre o polegar: rola a tabela, que não é ancestral da barra.
      const onWheel = (event: WheelEvent) => {
        const delta = event.deltaX || (event.shiftKey ? event.deltaY : 0);
        if (!delta) return;
        event.preventDefault();
        target.scrollLeft += delta;
      };
      const resize = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => this.schedule()) : null;
      this.zone.runOutsideAngular(() => {
        target.addEventListener('scroll', onScroll, {passive: true});
        this.host.addEventListener('wheel', onWheel, {passive: false});
        resize?.observe(target);
        const table = target.querySelector(':scope > cdk-table, :scope > .ngt-table');
        if (table) resize?.observe(table);
        if (this.follows) {
          view.addEventListener('scroll', onPage, {capture: true, passive: true});
          view.addEventListener('resize', onPage, {passive: true});
        }
      });
      this.schedule();
      onCleanup(() => {
        target.removeEventListener('scroll', onScroll);
        this.host.removeEventListener('wheel', onWheel);
        view.removeEventListener('scroll', onPage, {capture: true});
        view.removeEventListener('resize', onPage);
        resize?.disconnect();
        target.classList.remove('ngt-overlay-scroll');
        view.clearTimeout(this.scrollingTimer);
        if (this.frame) view.cancelAnimationFrame(this.frame);
        this.frame = 0;
      });
    });
  }

  /** Arrastar o polegar rola a tabela na mesma proporção. */
  start(event: PointerEvent): void {
    if (event.button !== 0 || event.isPrimary === false) return;
    event.preventDefault();
    event.stopPropagation();
    this.stopDrag?.();
    const target = this.target();
    const thumb = event.currentTarget as HTMLElement;
    const ratio = (target.scrollWidth - target.clientWidth) / Math.max(1, this.host.clientWidth - thumb.offsetWidth);
    const startX = event.clientX;
    const startLeft = target.scrollLeft;
    try { thumb.setPointerCapture?.(event.pointerId); } catch { /* Eventos sintéticos podem não ter ponteiro ativo. */ }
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
      if (thumb.hasPointerCapture?.(event.pointerId)) thumb.releasePointerCapture(event.pointerId);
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

  /** Tamanho e posição do polegar; sem nada para rolar, a barra fica oculta. */
  render(): void {
    const target = this.target();
    const thumb = this.host.firstElementChild as HTMLElement | null;
    const overflow = target.scrollWidth - target.clientWidth;
    const track = this.host.clientWidth;
    const active = overflow > 1 && track > 0;
    this.host.classList.toggle('ngt-scrollbar--active', active);
    if (!active || !thumb) return;
    const size = Math.min(track, Math.max(MIN_THUMB, Math.round(track * target.clientWidth / target.scrollWidth)));
    const left = Math.round((track - size) * Math.min(1, Math.max(0, target.scrollLeft / overflow)));
    thumb.style.width = `${size}px`;
    thumb.style.transform = `translateX(${left}px)`;
    if (this.follows) this.follow(target);
  }

  ngOnDestroy(): void {
    this.stopDrag?.();
  }

  /** Com a área passando do fim da parte visível da página, sobe a barra até ali (como o `sticky` da tabela principal). */
  private follow(target: HTMLElement): void {
    const view = this.document.defaultView;
    if (!view) return;
    const area = target.getBoundingClientRect();
    const page = this.page;
    // Como o `sticky`: o fim da parte visível desconta o padding de baixo da área que rola a página.
    const bottom = page
      ? Math.min(view.innerHeight, page.getBoundingClientRect().top + page.clientTop + page.clientHeight
        - (parseFloat(view.getComputedStyle(page).paddingBottom) || 0))
      : view.innerHeight;
    const lift = area.bottom > bottom && area.top + 48 < bottom ? area.bottom - bottom : 0;
    this.host.style.transform = lift ? `translateY(${-Math.round(lift)}px)` : '';
  }

  /** Primeiro ancestral fora da grade que rola na vertical; sem nenhum, a página rola na janela. */
  private pageScroller(from: HTMLElement): HTMLElement | null {
    const view = this.document.defaultView;
    for (let el = from.parentElement; el && el !== this.document.body && el !== this.document.documentElement; el = el.parentElement) {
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
