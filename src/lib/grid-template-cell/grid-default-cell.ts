
import {Component, computed, input, output} from '@angular/core';
import {IGridColumn, IGridRow} from '../interfaces/grid-interfaces';
import {GridEditCellDirective} from '../grid-edit-cell/grid-edit-cell.directive';
import {MatTooltip} from '@angular/material/tooltip';

@Component({
  selector: '[grid-default-cell]',
  hostDirectives: [{
    directive: GridEditCellDirective,
    inputs: ['disabled','field', 'cell'],
    outputs: ['selectedValue'],
  }],
  template: `
    @if (column() && element()) {
      @if (column().cell) {
        <div [matTooltip]="value()"
             matTooltipShowDelay="1000"
             matTooltipPosition="below">
          <span>{{ value() }}</span>
        </div>
      } @else {
        <div class=" text-overflow">
          <i class="icon-lg pli-warning-window"></i>
        </div>
      }
    } @else {
      <div class="nifty-flex-input-cell text-overflow">
        <span class="ngt-text-main ngt-font-bold ngt-text-danger">
          <i class="icon-lg pli-warning"></i> Dados ausentes
        </span>
      </div>
    }
  `,
  imports: [
    MatTooltip
  ]
})
export class GridDefaultCell {
  element = input.required<IGridRow>();
  column = input.required<IGridColumn>();
  handleItemChange = output();
  value  = computed(()=> this.element()[this.column().field] ?? '-');
  contentCell = computed(()=>{
    // column()?.cell(element()) || element()[column().field] || '-'
    return '---'
  });
}

