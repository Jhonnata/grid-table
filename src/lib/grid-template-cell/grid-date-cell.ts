import {Component, computed, input} from '@angular/core';
import {FormatDatePipe} from '../../shared-core/pipes/format-date.pipe';

@Component({
  selector: 'grid-date-cell',
  imports: [FormatDatePipe],
  template: `
    @if (hasValue()) {
      <span>{{ value() | formatDate: displayFormat(): parseFormat() }}</span>
    } @else {
      @if (editable()) {
        <div class="ngt-flex ngt-justify-center ngt-w-full">
          <span class="ngt-text-main ngt-font-bold"><i class="icon-lg pli-add"></i></span>
        </div>
      } @else {
        <span>-</span>
      }
    }
  `,
})
export class GridDateCell {
  value = input<any>();
  editable = input(false);
  displayFormat = input<string>('DD/MM/YYYY');
  parseFormat = input<string | string[] | null>(null);

  hasValue = computed(() => {
    const v = this.value();
    return v != null && v !== '' && v !== '-';
  });
}

