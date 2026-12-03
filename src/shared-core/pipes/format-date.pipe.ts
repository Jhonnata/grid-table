import {Pipe, PipeTransform} from '@angular/core';
import moment from "moment";
@Pipe({
  standalone: true,
  name: 'formatDate'
})
export class FormatDatePipe implements PipeTransform {

  transform(
    value: Date | moment.Moment | string | null | undefined,
    dateFormat: string,
    parseFormat?: string | string[] | null,
    locale: string = 'pt-br',
  ): string {
    if (value == null || value === '') return '';
    const outputFormat = (dateFormat ?? '').toString().trim() || 'DD/MM/YYYY';

    let m: moment.Moment;

    if (moment.isMoment(value)) {
      m = value.clone();
    } else if (value instanceof Date || typeof value === 'number') {
      m = moment(value as any);
    } else if (typeof value === 'string') {
      const text = value.trim();
      if (!text) return '';

      const formats: any[] = [];
      if (parseFormat) {
        formats.push(...(Array.isArray(parseFormat) ? parseFormat : [parseFormat]));
      } else {
        formats.push('DD/MM/YYYY', 'DD-MM-YYYY');
      }
      // Always accept ISO-ish strings as a safe fallback (avoid locale ambiguity).
      formats.push('YYYY-MM-DD', moment.ISO_8601);

      m = (moment as any)(text, formats, locale, true);
    } else {
      m = moment(value as any);
    }

    if (!m.isValid()) return '';
    return m.locale(locale).format(outputFormat);
  }

}
