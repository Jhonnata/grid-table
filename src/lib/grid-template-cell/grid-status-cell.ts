import {ChangeDetectionStrategy, Component, computed, input} from '@angular/core';
import {IStatusOption} from '../interfaces/grid-interfaces';
import {resolveStatusBackgroundColor} from '../utils/grid-cell-lookups';
@Component({
  selector: 'grid-status-cell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    class: 'ngt-font-bold',
    '[style.--ngt-status-color]': 'statusColor()',
  },
  template: `
    <div class="ngt-text-main ngt-font-bold  text-overflow" [class.nifty-flex-status-cell]="valueComputed() !== ' - '">
      {{ valueComputed() }}
    </div>
    <div class="nifty-flex-status-note-wrapper">
      <div class="nifty-flex-status-print-color status-cell-danger">
        <div class="nifty-flex-add-status-note"></div>
      </div>
    </div>
  `
})
export class GridStatusCell {
  value = input.required<IStatusOption>();
  readonly statusColor = computed(() => resolveStatusBackgroundColor(this.value()));
  valueComputed = computed(() => {
    return this.value()?.text??' - ';
  });
}

