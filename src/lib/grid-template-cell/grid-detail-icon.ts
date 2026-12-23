import {NgTemplateOutlet} from '@angular/common';
import {Component, input} from '@angular/core';
import {IGridColumn, IGridRow} from '../interfaces/grid-interfaces';

@Component({
  selector: 'grid-detail-icon',
  standalone: true,
  imports: [NgTemplateOutlet],
  template: `
    <span class="ngt-detail-icon" aria-hidden="true">
      @if (column().icon?.template; as template) {
        <ng-container [ngTemplateOutlet]="template" [ngTemplateOutletContext]="{$implicit: row(), column: column()}" />
      } @else if (column().icon?.class; as iconClass) {
        <i [class]="iconClass"></i>
      } @else if (column().type === 'details') {
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 4h13a2 2 0 0 1 2 2v7H8l-5 4V6a2 2 0 0 1 2-2Z"/><circle cx="17" cy="17" r="5"/><path d="M17 14v3l2 1"/></svg>
      } @else if (column().type === 'activities' || column().type === 'activity') {
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
      } @else {
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20 11.5a8 8 0 0 1-8 8c-1.5 0-3-.4-4.3-1.2L4 20l1.4-3.5a8 8 0 1 1 14.6-5Z"/>@if (showAdd()) {<path d="M12 8v7M8.5 11.5h7"/>}</svg>
      }
    </span>
  `,
})
export class GridDetailIconComponent {
  readonly column = input.required<IGridColumn>();
  readonly row = input<IGridRow | null>(null);
  readonly showAdd = input(false);
}
