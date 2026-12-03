import {Pipe, PipeTransform} from '@angular/core';
import {getFormattedAmount, parseNumeric} from '../shared-core/utilities/utils.helper';

export type FormatNumberType = 'currency' | 'number' | 'percent' | 'toFixed' | 'parseNumeric';

@Pipe({
  name: 'formatNumbers',
})
export class FormatNumbersPipe implements PipeTransform {

  transform(value: any, type: FormatNumberType = 'currency'): unknown {
    switch (type) {
      case 'currency':
        return getFormattedAmount(parseNumeric(value));
      case 'percent':
        return new Intl.NumberFormat('pt-BR', {
          style: 'percent',
          minimumFractionDigits: 2,
          maximumFractionDigits: 2
        }).format(value);
      case 'toFixed':
        const number = parseFloat(String(value));
        if (number)
          return number?.toFixed(2);
        return value ?? '0.00';
      case 'parseNumeric':
        return parseNumeric(String(value));
      default:
        return value
    }
  }
}
