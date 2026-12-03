import {ChangeDetectionStrategy, Component, input, model, output} from '@angular/core';
import {FormatNumbersPipe} from '../../shared-core/pipes/format-numbers.pipe';
import {ToggleSwitchComponent} from '../../toggle-switch/toggle-switch.component';
import {IGridColumn, IGridRow} from '../interfaces/grid-interfaces';

@Component({
  selector: 'grid-switcher-cell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    ToggleSwitchComponent
  ],
  template: `
    @if (editable()) {
      <nifty-toggle-switch [checked]="value()" (changed)="handleItemChange.emit($event)"></nifty-toggle-switch>
    } @else {
      @if (value()) {
        <span class="ngt-badge ngt-bg--teal ngt-ml-auto">ativo</span>
      } @else {
        <span class="ngt-badge ngt-bg--danger ngt-ml-auto">inativo</span>
      }
    }
  `
})
export class GridSwitcherCell {
  value = input.required<boolean>();
  editable = input(false);
  handleItemChange = output<boolean>();
}
