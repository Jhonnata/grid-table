import {
  AfterViewInit, booleanAttribute, Component, computed, effect, input, model, signal,
  ElementRef, inject, OnDestroy, PLATFORM_ID, Renderer2, TemplateRef, ViewChild, ViewContainerRef,
} from '@angular/core';
import {isPlatformBrowser} from '@angular/common';
import {Overlay, OverlayRef} from '@angular/cdk/overlay';
import {TemplatePortal} from '@angular/cdk/portal';
import {
  DatepickerMode,
  DatepickerSize,
  DatepickerTheme,
  ICalendarDay
} from './datepicker.model';
import {NgClass, NgTemplateOutlet} from '@angular/common';

@Component({
  selector: 'nifty-datepicker',
  standalone: true,
  imports: [NgClass, NgTemplateOutlet],
  templateUrl: './datepicker.component.html',
  styleUrl: './datepicker.component.scss',
})
export class NiftyDatepickerComponent implements AfterViewInit, OnDestroy {
  private readonly overlay = inject(Overlay);
  private readonly renderer = inject(Renderer2);
  private readonly viewContainerRef = inject(ViewContainerRef);
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  @ViewChild('host', {static: true}) private hostRef!: ElementRef<HTMLElement>;
  @ViewChild('calendarTemplate') private calendarTemplate?: TemplateRef<unknown>;
  private overlayRef: OverlayRef | null = null;
  private viewReady = false;
  private destroyed = false;
  private focusTimer: ReturnType<typeof setTimeout> | null = null;
  private opener: HTMLElement | null = null;

  value = model<Date | null>(null);
  rangeStart = model<Date | null>(null);
  rangeEnd = model<Date | null>(null);

  mode = input<DatepickerMode>('single');
  theme = input<DatepickerTheme>('default');
  size = input<DatepickerSize>('default');
  placeholder = input('Selecione a data');
  disabled = input(false);
  dual = input(false, {transform: booleanAttribute});

  inline = input(false, {transform: booleanAttribute, alias: 'inline'});
  showInput = input(true, {transform: booleanAttribute, alias: 'show-input'});
  closeOnSelect = input(true, {transform: booleanAttribute, alias: 'close-on-select'});
  clearable = input(false, {transform: booleanAttribute});
  modalParent = input<string | null>(null, {alias: 'modal-parent'});
  /** Datas fora do intervalo ficam desabilitadas no calendário. */
  minDate = input<Date | null>(null, {alias: 'min-date'});
  maxDate = input<Date | null>(null, {alias: 'max-date'});

  opened = model(false);

  isOpen = computed(() => this.inline() || this.opened());

  currentMonth = signal(this.startOfMonth(new Date()));
  focusedDate = signal<Date | null>(null);

  constructor() {
    effect(() => {
      const selected = this.mode() === 'range' ? this.rangeStart() : this.value();
      if (selected && !Number.isNaN(selected.getTime())) {
        this.currentMonth.set(this.startOfMonth(selected));
      }
    });
    effect(() => {
      this.opened();
      this.inline();
      this.disabled();
      if (!this.viewReady || this.destroyed) return;
      if (this.disabled() && this.opened()) this.close();
      else if (!this.opened() || this.inline()) {
        if (this.overlayRef) this.close();
      }
      else this.openOverlay();
    });
  }

  ngAfterViewInit(): void {
    this.viewReady = true;
    if (this.opened() && !this.inline() && !this.disabled()) this.openOverlay();
  }

  weekDays = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
  hoverDate = signal<Date | null>(null);

  secondMonth = computed(() => this.addMonths(this.currentMonth(), 1));

  calendarDays = computed(() => this.buildMonth(this.currentMonth()));

  secondCalendarDays = computed(() => this.buildMonth(this.secondMonth()));

  containerClass = computed(() => ({
    dp: true,
    pu: this.theme() === 'purple',
    sm: this.size() === 'compact',
  }));

  displayValue = computed(() => {
    if (this.mode() === 'range') {
      const start = this.rangeStart();
      const end = this.rangeEnd();

      if (start && end) {
        return `${this.formatDate(start)} - ${this.formatDate(end)}`;
      }

      if (start) {
        return `${this.formatDate(start)} -`;
      }

      return '';
    }

    const selected = this.value();

    return selected ? this.formatDate(selected) : '';
  });
  hasSelection = computed(() => this.mode() === 'range'
    ? !!this.rangeStart() || !!this.rangeEnd()
    : !!this.value());

  open(): void {
    if (this.disabled()) return;
    const selected = this.mode() === 'range' ? this.rangeStart() : this.value();
    if (selected) this.currentMonth.set(this.startOfMonth(selected));
    this.opener = this.isBrowser ? document.activeElement as HTMLElement : null;
    const initial = selected ?? new Date();
    this.focusedDate.set(this.clampDate(initial));
    this.opened.set(true);
    this.openOverlay();
    this.scheduleFocus(this.focusedDate()!);
  }

  toggle(): void {
    if (this.disabled()) return;

    if (this.opened()) this.close(); else this.open();
  }

  close(): void {
    this.opened.set(false);
    this.clearFocusTimer();
    const calendarHasFocus = this.isBrowser && !!document.activeElement?.closest('.datepicker-layout');
    this.disposeOverlay();
    if (calendarHasFocus && this.opener?.isConnected) this.opener.focus();
    this.opener = null;
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.clearFocusTimer();
    this.disposeOverlay();
  }

  previousMonth(): void {
    this.currentMonth.update(date => this.addMonths(date, -1));
    this.focusedDate.set(this.clampDate(this.currentMonth()));
  }

  nextMonth(): void {
    this.currentMonth.update(date => this.addMonths(date, 1));
    this.focusedDate.set(this.clampDate(this.currentMonth()));
  }

  onDayKeydown(event: KeyboardEvent, day: ICalendarDay): void {
    const delta: Record<string, number> = {
      ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7,
    };
    let target: Date;
    if (event.key in delta) target = this.addDays(day.date, delta[event.key]);
    else if (event.key === 'Home') target = this.addDays(day.date, -((day.date.getDay() + 6) % 7));
    else if (event.key === 'End') target = this.addDays(day.date, 6 - (day.date.getDay() + 6) % 7);
    else if (event.key === 'PageUp' || event.key === 'PageDown') {
      const direction = event.key === 'PageUp' ? -1 : 1;
      const month = new Date(day.date.getFullYear(), day.date.getMonth() + direction, 1);
      target = new Date(month.getFullYear(), month.getMonth(),
        Math.min(day.date.getDate(), new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()));
    } else if (event.key === 'Escape' && !this.inline()) {
      event.preventDefault();
      event.stopPropagation();
      this.close();
      return;
    } else return;
    event.preventDefault();
    if (this.isOutOfBounds(target)) return;
    this.focusedDate.set(target);
    if (target.getMonth() !== this.currentMonth().getMonth() || target.getFullYear() !== this.currentMonth().getFullYear()) {
      const second = this.secondMonth();
      if (!this.dual() || target.getMonth() !== second.getMonth() || target.getFullYear() !== second.getFullYear()) {
        this.currentMonth.set(this.startOfMonth(target));
      }
    }
    this.scheduleFocus(target);
  }

  isFocusedDay(day: ICalendarDay): boolean {
    const focused = this.focusedDate()
      ?? (this.mode() === 'range' ? this.rangeStart() : this.value())
      ?? this.calendarDays().find(candidate => !candidate.otherMonth && !candidate.disabled)?.date;
    return !day.disabled && (!this.dual() || !day.otherMonth) && !!focused && this.isSameDay(day.date, focused);
  }

  pick(day: ICalendarDay): void {
    if (this.disabled() || day.disabled) return;
    this.focusedDate.set(day.date);

    if (this.mode() === 'single') {
      this.value.set(day.date);
      if (this.closeOnSelect()) this.close();
      return;
    }

    const start = this.rangeStart();
    const end = this.rangeEnd();

    if (!start || end) {
      this.rangeStart.set(day.date);
      this.rangeEnd.set(null);
      return;
    }

    if (this.isBefore(day.date, start)) {
      this.rangeStart.set(day.date);
      this.rangeEnd.set(start);
      if (this.closeOnSelect()) this.close();
      return;
    }

    this.rangeEnd.set(day.date);
    if (this.closeOnSelect()) this.close();
  }

  previewRange(day: ICalendarDay): void {
    if (this.mode() !== 'range') return;
    if (!this.rangeStart()) return;
    if (this.rangeEnd()) return;
    if (day.disabled) return;
    if (this.hoverDate()?.getTime() === day.date.getTime()) return;
    this.hoverDate.set(day.date);
  }

  clearPreviewRange(): void {
    if (this.hoverDate()) this.hoverDate.set(null);
  }

  clearSelection(event: MouseEvent): void {
    event.stopPropagation();
    this.value.set(null);
    this.rangeStart.set(null);
    this.rangeEnd.set(null);
    this.hoverDate.set(null);
  }

  applyPreset(days: number): void {
    if (!this.canApplyPreset(days)) return;
    const start = this.rangeStart() ?? this.stripTime(new Date());
    const end = this.addDays(start, days);
    this.rangeStart.set(start);
    this.rangeEnd.set(end);
    this.hoverDate.set(null);
    this.close();
  }

  canApplyPreset(days: number): boolean {
    if (this.mode() !== 'range' || days < 1 || this.disabled()) return false;
    const start = this.rangeStart() ?? this.stripTime(new Date());
    return !this.isOutOfBounds(start) && !this.isOutOfBounds(this.addDays(start, days));
  }

  isPresetActive(days: number): boolean {
    const start = this.rangeStart();
    const end = this.rangeEnd();
    return !!start && !!end && this.isSameDay(end, this.addDays(start, days));
  }

  monthTitle(date: Date): string {
    return date.toLocaleDateString('pt-BR', {
      month: 'long',
      year: 'numeric',
    });
  }

  private buildMonth(month: Date): ICalendarDay[] {
    const firstDay = this.startOfMonth(month);
    const gridStart = this.getMondayStart(firstDay);
    const today = this.stripTime(new Date()).getTime();
    const minDate = this.minDate();
    const maxDate = this.maxDate();
    const selectedDate = this.value();
    const rangeStart = this.rangeStart();
    const rangeEnd = this.rangeEnd();
    const hoverDate = this.hoverDate();
    const rangeStartTime = rangeStart ? this.stripTime(rangeStart).getTime() : null;
    const effectiveRangeEnd = rangeEnd ?? hoverDate;
    const effectiveRangeEndTime = effectiveRangeEnd ? this.stripTime(effectiveRangeEnd).getTime() : null;
    const rangeFrom = rangeStartTime == null || effectiveRangeEndTime == null
      ? null
      : Math.min(rangeStartTime, effectiveRangeEndTime);
    const rangeTo = rangeStartTime == null || effectiveRangeEndTime == null
      ? null
      : Math.max(rangeStartTime, effectiveRangeEndTime);
    const selectedTime = selectedDate && this.mode() === 'single'
      ? this.stripTime(selectedDate).getTime()
      : null;
    const minTime = minDate ? this.stripTime(minDate).getTime() : null;
    const maxTime = maxDate ? this.stripTime(maxDate).getTime() : null;
    const isRange = this.mode() === 'range';

    return Array.from({length: 42}, (_, index) => {
      const date = this.addDays(gridStart, index);
      const timestamp = date.getTime();

      return {
        date,
        timestamp,
        ariaLabel: date.toLocaleDateString('pt-BR'),
        label: date.getDate(),
        otherMonth: date.getMonth() !== month.getMonth(),
        today: timestamp === today,
        selected: selectedTime === timestamp,
        rangeStart: isRange && rangeStartTime === timestamp,
        rangeEnd: isRange && rangeStartTime != null && effectiveRangeEndTime === timestamp && timestamp !== rangeStartTime,
        inRange: isRange && rangeFrom != null && rangeTo != null && timestamp > rangeFrom && timestamp < rangeTo,
        disabled: (minTime != null && timestamp < minTime) || (maxTime != null && timestamp > maxTime),
      };
    });
  }

  private isOutOfBounds(date: Date, min = this.minDate(), max = this.maxDate()): boolean {
    const timestamp = date.getTime();
    return (!!min && timestamp < this.stripTime(min).getTime())
      || (!!max && timestamp > this.stripTime(max).getTime());
  }

  private startOfMonth(date: Date): Date {
    return new Date(date.getFullYear(), date.getMonth(), 1);
  }

  private getMondayStart(date: Date): Date {
    const day = date.getDay();
    const diff = day === 0 ? -6 : 1 - day;

    return this.addDays(date, diff);
  }

  private addDays(date: Date, days: number): Date {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
  }

  private addMonths(date: Date, months: number): Date {
    return new Date(date.getFullYear(), date.getMonth() + months, 1);
  }

  private isSameDay(a: Date, b: Date): boolean {
    return this.stripTime(a).getTime() === this.stripTime(b).getTime();
  }

  private isBefore(a: Date, b: Date): boolean {
    return this.stripTime(a).getTime() < this.stripTime(b).getTime();
  }

  private isAfter(a: Date, b: Date): boolean {
    return this.stripTime(a).getTime() > this.stripTime(b).getTime();
  }

  private stripTime(date: Date): Date {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate());
  }

  private formatDate(date: Date): string {
    return date.toLocaleDateString('pt-BR');
  }

  private clampDate(date: Date): Date {
    if (this.minDate() && this.isBefore(date, this.minDate()!)) return this.minDate()!;
    if (this.maxDate() && this.isAfter(date, this.maxDate()!)) return this.maxDate()!;
    return date;
  }

  private scheduleFocus(date: Date): void {
    if (!this.isBrowser) return;
    this.clearFocusTimer();
    this.focusTimer = setTimeout(() => {
      this.focusTimer = null;
      if (this.destroyed) return;
      const root = this.inline() ? this.hostRef?.nativeElement : this.overlayRef?.overlayElement;
      const selector = `.dp-day[data-date="${this.stripTime(date).getTime()}"]`;
      const button = root?.querySelector<HTMLButtonElement>(`${selector}:not(.ot)`)
        ?? root?.querySelector<HTMLButtonElement>(selector);
      button?.focus();
    }, 0);
  }

  private clearFocusTimer(): void {
    if (this.focusTimer == null) return;
    clearTimeout(this.focusTimer);
    this.focusTimer = null;
  }

  private disposeOverlay(): void {
    this.overlayRef?.dispose();
    this.overlayRef = null;
  }

  private openOverlay(): void {
    if (!this.isBrowser || !this.viewReady || this.destroyed || this.disabled() || this.inline() || !this.opened() || this.overlayRef) return;
    const template = this.calendarTemplate;
    if (!template) return;

    const host = this.hostRef.nativeElement;
    const positionStrategy = this.overlay.position()
      .flexibleConnectedTo(host)
      .withFlexibleDimensions(false)
      .withPush(true)
      .withPositions([
        {originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 8},
        {originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom', offsetY: -8},
      ]);
    const overlayRef = this.overlay.create({
      positionStrategy,
      scrollStrategy: this.overlay.scrollStrategies.reposition(),
      disposeOnNavigation: true,
    });
    this.overlayRef = overlayRef;
    overlayRef.attach(new TemplatePortal(template, this.viewContainerRef));
    const parent = this.resolveModalParent();
    if (parent && parent !== overlayRef.hostElement.parentElement) {
      this.renderer.appendChild(parent, overlayRef.hostElement);
    }
    overlayRef.outsidePointerEvents().subscribe(event => {
      const target = event.target as Node | null;
      if (!target || !host.contains(target)) this.close();
    });
    overlayRef.keydownEvents().subscribe(event => {
      if (event.key === 'Escape') this.close();
    });
  }

  private resolveModalParent(): HTMLElement | null {
    if (!this.isBrowser) return null;
    const raw = (this.modalParent() ?? '').trim();
    if (!raw) return this.hostRef.nativeElement;
    if (raw.toLowerCase() === 'body' || raw.toLowerCase() === 'document.body') return document.body;
    if (raw.startsWith('#')) return document.querySelector<HTMLElement>(raw);
    return document.getElementById(raw)
      ?? document.querySelector<HTMLElement>(raw)
      ?? this.hostRef.nativeElement;
  }
}
