import {
  booleanAttribute,
  ChangeDetectorRef,
  Component, computed, effect,
  ElementRef, EventEmitter,
  forwardRef,
  inject,
  input, model, numberAttribute,
  OnInit, Output, output,
  Provider, signal, TemplateRef
} from '@angular/core';
import {ControlValueAccessor, NG_VALUE_ACCESSOR} from '@angular/forms';
import {ConfigModel, PagesModel, PaginationLinkContext} from './models';
import {PaginationConfig} from './pagination.config';
import {NgTemplateOutlet} from '@angular/common';
import {Observable, ReplaySubject} from 'rxjs';

export interface PageChangedEvent {
  itemsPerPage: number;
  page: number;
}
export class NPageEvent {
  pageIndex?: number;
  previousPageIndex?: number;
  pageSize?: number;
  length?: number;
}

export const PAGINATION_CONTROL_VALUE_ACCESSOR: Provider = {
  provide: NG_VALUE_ACCESSOR,
  useExisting: forwardRef(() => NiftyPaginationComponent),
  multi: true
}

@Component({
  selector: 'nifty-pagination',
  standalone: true,
  imports: [
    NgTemplateOutlet
  ],
  templateUrl: './pagination.component.html',
  styleUrl: './pagination.component.css'
})
export class NiftyPaginationComponent implements ControlValueAccessor, OnInit {


  elementRef = inject(ElementRef);
  paginationConfig = inject(PaginationConfig);
  changeDetection = inject(ChangeDetectorRef);
  config?: Partial<ConfigModel>;
  onChange = Function.prototype;
  onTouched = Function.prototype;
  classMap = signal('');
  private _initializedStream = new ReplaySubject<void>(1);
  initialized: Observable<void> = this._initializedStream;
  private _isInitialized = false;

  align = input(true, {transform: booleanAttribute});
  boundaryLinks = input(false, {transform: booleanAttribute});
  directionLinks = input(true, {transform: booleanAttribute});
  disabled = input(false, {transform: booleanAttribute});
  rotate = input(false, {transform: booleanAttribute});

  firstText = input('', {alias: 'first-text'});
  previousText = input('', {alias: 'previous-text'});
  nextText = input('', {alias: 'next-text'});
  lastText = input('', {alias: 'last-text'});

  maxSize = input(5, {alias: 'max-size', transform: numberAttribute});

  pageBtnClass = input(false, {alias: 'page-btn-class'});

  customPageTemplate = input<TemplateRef<PaginationLinkContext>>();
  customNextTemplate = input<TemplateRef<PaginationLinkContext>>();
  customPreviousTemplate = input<TemplateRef<PaginationLinkContext>>();
  customFirstTemplate = input<TemplateRef<PaginationLinkContext>>();
  customLastTemplate = input<TemplateRef<PaginationLinkContext>>();

  numPages = output<number>();
  // pageChanged = output<PageChangedEvent>();
  @Output() readonly pageChanged: EventEmitter<PageChangedEvent> = new EventEmitter<PageChangedEvent>();
  @Output() readonly currentPage: EventEmitter<NPageEvent> = new EventEmitter<NPageEvent>();

  private _page = signal<number>(1);
  private previousItemsPerPage = signal<number | undefined>(undefined);

  inputTotalPages = input(0, {alias: 'total-pages', transform: numberAttribute});
  totalItems = model(0, {alias: 'total-items'});
  itemsPerPage = input(10, {alias: 'items-per-page', transform: (v: number) => v < 1 ? Infinity : v});

  totalPages = computed(() => {
    const itemsPerPage = this.itemsPerPage();
    const totalItems = this.totalItems();
    if (itemsPerPage === Infinity) return 1;

    const calculated = Math.ceil(totalItems / itemsPerPage);
    return Math.max(calculated, 0);
  });

  public page = model<number>(1);
  private previousPage = signal<number | undefined>(undefined);

  /*page = computed(() => {
    const rawPage = this._page();
    const maxPage = this.totalPages();
    return rawPage > maxPage ? maxPage : rawPage || 1;
  });*/

  pages = computed(() =>
    this.getPages(this.page(), this.totalPages(), this.maxSize(), this.rotate())
  );
  noPrevious = computed(() => this.page() === 1);
  noNext = computed(() => this.page() === this.totalPages());

  constructor() {
    if (!this.config) {
      this.configureOptions(this.paginationConfig.main);
    }

    effect(() => this.numPages.emit(this.totalPages()));

    effect(() => {
      const page = this.page();
      const tp = this.totalPages();
      const newPage = Math.min(Math.max(page, 1), tp || 1);
      if (newPage !== page) this.page.set(newPage);
    });

    effect(() => {
      const currentPage = this.page();
      if (this._isInitialized && this.previousPage() !== undefined && this.previousPage() !== currentPage) {
        this.pageChanged.emit({
          page: currentPage,
          itemsPerPage: this.itemsPerPage()
        });
      }
      this.previousPage.set(currentPage);
    });

    effect(() => {
      const itemsPerPage = this.itemsPerPage();
      const prevItemsPerPage = this.previousItemsPerPage();
      if (prevItemsPerPage !== undefined && itemsPerPage !== prevItemsPerPage) {
        const currentPage = this.page();
        const maxPage = this.totalPages() || 1;
        if (currentPage > maxPage) {
          this.page.set(maxPage);
        } else {
          this.pageChanged.emit({
            page: currentPage,
            itemsPerPage
          });
        }
      }
      this.previousItemsPerPage.set(itemsPerPage);
    });
  }


  ngOnInit() {
    this._isInitialized = true;
    this._initializedStream.next();
  }

  registerOnChange(fn: any): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: any): void {
    this.onTouched = fn;
  }

  setDisabledState(isDisabled: boolean): void {
  }

  writeValue(obj: any): void {
    this.updatePage(obj);
  }

  updatePage(page: any): void {
    // @ts-ignore

    this.page.set(page, {emitEvent: false});
  }

  selectPage(page: number, event?: Event): void {
    if (event) {
      event.preventDefault();
    }
    if (!this.disabled()) {
      if (event && event.target) {
        const target: any = event.target;
        target.blur();
      }
      this.updatePage(page);
      this.onChange(this.page());
    }
  }

  // Lógica interna
  private makePage(num: number, text: string, active: boolean) {
    return {text, number: num, active};
  }

  private getPages(
    currentPage: number,
    totalPages: number,
    maxSize?: number,
    rotate = true
  ): PagesModel[] {
    const pages: PagesModel[] = [];
    let startPage = 1;
    let endPage = totalPages;
    const isMaxSized = maxSize && maxSize < totalPages;

    if (isMaxSized) {
      if (rotate) {
        startPage = Math.max(currentPage - Math.floor(maxSize / 2), 1);
        endPage = startPage + maxSize - 1;
        if (endPage > totalPages) {
          endPage = totalPages;
          startPage = endPage - maxSize + 1;
        }
      } else {
        startPage = (Math.ceil(currentPage / maxSize) - 1) * maxSize + 1;
        endPage = Math.min(startPage + maxSize - 1, totalPages);
      }
    }

    for (let num = startPage; num <= endPage; num++) {
      pages.push(this.makePage(num, num.toString(), num === currentPage));
    }

    if (isMaxSized && !rotate) {
      if (startPage > 1) pages.unshift(this.makePage(startPage - 1, '...', false));
      if (endPage < totalPages) pages.push(this.makePage(endPage + 1, '...', false));
    }

    return pages;
  }

  private configureOptions(config: Partial<ConfigModel>): void {
    this.config = {...config};
  }

  getText(key: string): string {
    // return (this as any).config[`${key}Text`] || (this as any)[`${key}Text`];
    return (this as any)[`${key}Text`]() ||  (this as any).config[`${key}Text`];
  }

}
