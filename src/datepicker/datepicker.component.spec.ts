import {TestBed} from '@angular/core/testing';
import {NiftyDatepickerComponent} from './datepicker.component';

describe('NiftyDatepickerComponent', () => {
  it('starts at the selected month, follows external values and allows month navigation', () => {
    const fixture = TestBed.createComponent(NiftyDatepickerComponent);
    fixture.componentRef.setInput('inline', true);
    fixture.componentRef.setInput('value', new Date(2024, 1, 29));
    fixture.detectChanges();
    const calendar = fixture.componentInstance;
    expect(calendar.currentMonth()).toEqual(new Date(2024, 1, 1));
    expect(fixture.nativeElement.querySelector('.dp-title').textContent).toContain('fevereiro de 2024');
    expect(fixture.nativeElement.querySelectorAll('.dp-day').length).toBe(42);
    expect(fixture.nativeElement.querySelector('.sel').textContent.trim()).toBe('29');
    calendar.nextMonth();
    fixture.detectChanges();
    expect(calendar.currentMonth()).toEqual(new Date(2024, 2, 1));
    fixture.componentRef.setInput('value', new Date(2023, 11, 15));
    fixture.detectChanges();
    expect(calendar.currentMonth()).toEqual(new Date(2023, 11, 1));
  });

  it('respects close-on-select and opens on the selected month again', () => {
    const fixture = TestBed.createComponent(NiftyDatepickerComponent);
    fixture.componentRef.setInput('close-on-select', false);
    fixture.detectChanges();
    const calendar = fixture.componentInstance;
    calendar.open();
    calendar.pick(calendar.calendarDays()[10]);
    expect(calendar.opened()).toBe(true);
    fixture.componentRef.setInput('close-on-select', true);
    fixture.detectChanges();
    calendar.pick(calendar.calendarDays()[11]);
    expect(calendar.opened()).toBe(false);
    calendar.nextMonth();
    calendar.open();
    expect(calendar.currentMonth().getMonth()).toBe(calendar.value()!.getMonth());
  });

  it('keeps inline calendars visible and ignores selections when disabled', () => {
    const fixture = TestBed.createComponent(NiftyDatepickerComponent);
    fixture.componentRef.setInput('inline', true);
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();
    const calendar = fixture.componentInstance;
    calendar.pick(calendar.calendarDays()[10]);
    expect(calendar.value()).toBeNull();
    expect(fixture.nativeElement.querySelector('.dp-day').disabled).toBe(true);
    calendar.close();
    expect(calendar.isOpen()).toBe(true);
  });

  it('respects close-on-select for reversed range selection', () => {
    const fixture = TestBed.createComponent(NiftyDatepickerComponent);
    fixture.componentRef.setInput('mode', 'range');
    fixture.componentRef.setInput('close-on-select', false);
    fixture.detectChanges();
    const calendar = fixture.componentInstance;
    calendar.open();
    const days = calendar.calendarDays();
    calendar.pick(days[15]);
    calendar.pick(days[10]);
    expect(calendar.rangeStart()).toEqual(days[10].date);
    expect(calendar.rangeEnd()).toEqual(days[15].date);
    expect(calendar.opened()).toBe(true);
  });

  it('clears a selection when clearable and resets range values', () => {
    const fixture = TestBed.createComponent(NiftyDatepickerComponent);
    fixture.componentRef.setInput('inline', true);
    fixture.componentRef.setInput('clearable', true);
    fixture.componentRef.setInput('mode', 'range');
    fixture.componentRef.setInput('rangeStart', new Date(2024, 0, 10));
    fixture.componentRef.setInput('rangeEnd', new Date(2024, 0, 13));
    fixture.detectChanges();

    fixture.nativeElement.querySelector('.datepicker-clear').click();
    expect(fixture.componentInstance.rangeStart()).toBeNull();
    expect(fixture.componentInstance.rangeEnd()).toBeNull();
  });

  it('applies range presets and respects date bounds', () => {
    const fixture = TestBed.createComponent(NiftyDatepickerComponent);
    fixture.componentRef.setInput('inline', true);
    fixture.componentRef.setInput('mode', 'range');
    fixture.componentRef.setInput('rangeStart', new Date(2024, 0, 10));
    fixture.componentRef.setInput('max-date', new Date(2024, 0, 15));
    fixture.detectChanges();
    const calendar = fixture.componentInstance;

    calendar.applyPreset(3);
    expect(calendar.rangeEnd()).toEqual(new Date(2024, 0, 13));
    expect(calendar.isPresetActive(3)).toBe(true);

    expect(calendar.canApplyPreset(3)).toBe(true);
    expect(calendar.canApplyPreset(7)).toBe(false);
    calendar.applyPreset(7);
    expect(calendar.rangeEnd()).toEqual(new Date(2024, 0, 13));
  });

  it('opens and disposes overlays when opened changes externally or the component is destroyed', () => {
    const fixture = TestBed.createComponent(NiftyDatepickerComponent);
    fixture.detectChanges();
    const overlays = () => fixture.nativeElement.querySelectorAll('.cdk-overlay-pane');
    fixture.componentRef.setInput('opened', true);
    fixture.detectChanges();
    expect(overlays().length).toBe(1);
    fixture.componentRef.setInput('opened', false);
    fixture.detectChanges();
    expect(overlays().length).toBe(0);
    fixture.componentRef.setInput('opened', true);
    fixture.detectChanges();
    expect(overlays().length).toBe(1);
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();
    expect(fixture.componentInstance.opened()).toBe(false);
    expect(overlays().length).toBe(0);
    fixture.componentRef.setInput('disabled', false);
    fixture.detectChanges();
    for (let i = 0; i < 5; i++) {
      fixture.componentInstance.open();
      fixture.detectChanges();
      expect(overlays().length).toBe(1);
      fixture.componentInstance.close();
      fixture.detectChanges();
      expect(overlays().length).toBe(0);
    }
    fixture.componentInstance.open();
    fixture.detectChanges();
    fixture.destroy();
    expect(document.querySelector('.datepicker-layout.is-overlay')).toBeNull();
  });

  it('navigates across months with arrow keys, preserves focus and respects bounds', async () => {
    const fixture = TestBed.createComponent(NiftyDatepickerComponent);
    fixture.componentRef.setInput('inline', true);
    fixture.componentRef.setInput('value', new Date(2024, 0, 31));
    fixture.componentRef.setInput('max-date', new Date(2024, 1, 2));
    fixture.detectChanges();
    const calendar = fixture.componentInstance;
    calendar.open();
    fixture.detectChanges();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect((document.activeElement as HTMLElement).getAttribute('aria-label')).toBe('31/01/2024');

    (document.activeElement as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowRight', bubbles: true}));
    fixture.detectChanges();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(calendar.currentMonth()).toEqual(new Date(2024, 1, 1));
    expect((document.activeElement as HTMLElement).getAttribute('aria-label')).toBe('01/02/2024');

    (document.activeElement as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowRight', bubbles: true}));
    fixture.detectChanges();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect((document.activeElement as HTMLElement).getAttribute('aria-label')).toBe('02/02/2024');
    (document.activeElement as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', {key: 'ArrowRight', bubbles: true}));
    expect(calendar.focusedDate()).toEqual(new Date(2024, 1, 2));
    expect(fixture.nativeElement.querySelector('[aria-label="03/02/2024"]').disabled).toBe(true);
  });

  it('restores the input focus when an overlay closes with Escape', async () => {
    const fixture = TestBed.createComponent(NiftyDatepickerComponent);
    fixture.componentRef.setInput('value', new Date(2024, 0, 10));
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    input.focus();
    input.click();
    fixture.detectChanges();
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(document.activeElement?.getAttribute('aria-label')).toBe('10/01/2024');
    (document.activeElement as HTMLElement).dispatchEvent(new KeyboardEvent('keydown', {key: 'Escape', bubbles: true}));
    fixture.detectChanges();
    expect(document.activeElement).toBe(input);
    expect(fixture.componentInstance.opened()).toBe(false);
  });

  it('announces range boundaries and keeps disabled days out of keyboard navigation', () => {
    const fixture = TestBed.createComponent(NiftyDatepickerComponent);
    fixture.componentRef.setInput('inline', true);
    fixture.componentRef.setInput('mode', 'range');
    fixture.componentRef.setInput('min-date', new Date(2024, 0, 10));
    fixture.componentRef.setInput('max-date', new Date(2024, 0, 14));
    fixture.componentRef.setInput('rangeStart', new Date(2024, 0, 11));
    fixture.componentRef.setInput('rangeEnd', new Date(2024, 0, 13));
    fixture.detectChanges();
    const day = (label: string) => fixture.nativeElement.querySelector(`.dp-day[aria-label^="${label}"]`) as HTMLButtonElement;
    expect(day('09/01/2024').disabled).toBe(true);
    expect(day('10/01/2024').disabled).toBe(false);
    expect(day('11/01/2024').getAttribute('aria-label')).toContain('início do período');
    expect(day('12/01/2024').getAttribute('aria-label')).toContain('no período');
    expect(day('13/01/2024').getAttribute('aria-label')).toContain('fim do período');
    expect(day('14/01/2024').disabled).toBe(false);
    expect(day('15/01/2024').disabled).toBe(true);
    expect(fixture.nativeElement.querySelector('.dp-title').getAttribute('aria-live')).toBe('polite');
  });
});
