import {Component, computed, input} from '@angular/core';
import {IGridColumn, IGridRow} from '../interfaces/grid-interfaces';
import {GridDetailIconComponent} from './grid-detail-icon';

@Component({
  selector: 'grid-comment-cell',
  standalone: true,
  imports: [GridDetailIconComponent],
  template: `
    <div class="nifty-flex-cell-inner nifty-flex-cell-comment ngt-cursor-pointer" [attr.aria-label]="label()" [title]="label()">
      <grid-detail-icon [column]="column()" [row]="element()" [showAdd]="!hasComments()" />
      @if (hasComments()) {
        <span class="nifty-flex-count" aria-hidden="true">{{ totalComments() > 99 ? '99+' : totalComments() }}</span>
      }
    </div>
  `,
})
export class GridCommentCell {
  readonly element = input.required<IGridRow>();
  readonly column = input.required<IGridColumn>();
  readonly totalComments = computed(() => {
    const value = this.element()[this.column().options?.commentField ?? 'comments'];
    return Array.isArray(value) ? value.length : 0;
  });
  readonly hasComments = computed(() => this.totalComments() > 0);
  readonly label = computed(() => `Comentários: ${this.totalComments()}`);
}
