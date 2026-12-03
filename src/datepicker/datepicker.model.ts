export type DatepickerMode = 'single' | 'range';
export type DatepickerTheme = 'default' | 'purple';
export type DatepickerSize = 'default' | 'compact';

export interface ICalendarDay {
  date: Date;
  label: number;
  otherMonth: boolean;
  today: boolean;
  selected: boolean;
  rangeStart: boolean;
  rangeEnd: boolean;
  inRange: boolean;
  disabled: boolean;
}
