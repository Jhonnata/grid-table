import {Component, computed, input} from '@angular/core';

@Component({
  selector: 'grid-textbox-cell',
  host: {
    '[class.ngt-text-start]': 'true',
    'class': 'ngt-w-full'
  },
  template: `
    @if (hasValue()) {
      <span class="text-overflow ngt-block ngt-w-full">{{ text() }}</span>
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
export class GridTextboxCell {
  value = input<any>();
  editable = input(false);

  hasValue = computed(() => {
    const v = this.value();
    return v != null && v !== '' && v !== '-';
  });

  text = computed(() => {
    const v = this.value();
    if (v == null || v === '' || v === '-') return '';
    if (typeof v === 'string') return v;
    if (typeof v === 'number' || typeof v === 'boolean') return String(v);
    return (v as any)?.text ?? (v as any)?.value ?? String(v);
  });
}


