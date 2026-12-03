import {Component, input} from '@angular/core';
import {FormatNumbersPipe} from '../../shared-core/pipes/format-numbers.pipe';

@Component({
  selector: 'grid-currency-cell',
  imports: [
    FormatNumbersPipe
  ],
  host: {class: 'ngt-font-bold'},
  template: `{{ value() |formatNumbers:'currency' }}`
})
export class GridCurrencyCell {
  value = input.required();
}

