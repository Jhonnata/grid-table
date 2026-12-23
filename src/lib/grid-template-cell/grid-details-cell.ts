import {Component, computed, input} from '@angular/core';
import {IGridColumn, IGridRow} from '../interfaces/grid-interfaces';
import {GridDetailIconComponent} from './grid-detail-icon';

@Component({
  selector: 'grid-details-cell',
  standalone: true,
  imports: [GridDetailIconComponent],
  template: `
    <span class="ngt-details-cell" [attr.aria-label]="label()" [title]="label()">
      <grid-detail-icon [column]="column()" [row]="element()" />
      @if (count() > 0) { <span class="ngt-details-cell__count" aria-hidden="true">{{ count() > 99 ? '99+' : count() }}</span> }
    </span>
  `,
  styles: [`
    :host { display: flex; width: 100%; height: 100%; align-items: center; justify-content: center; }
    .ngt-details-cell { position: relative; display: inline-flex; width: min(36px, 100%); height: min(30px, 100%); align-items: center; justify-content: center; color: #546680; }
    .ngt-details-cell__count { position: absolute; right: 0; bottom: 0; min-width: 15px; padding: 1px 3px; border-radius: 9px; background: #d5e3f6; color: #234e7d; font-size: 10px; font-weight: 700; line-height: 13px; text-align: center; }
  `],
})
export class GridDetailsCell {
  element = input.required<IGridRow>();
  column = input.required<IGridColumn>();
  count = computed(() => {
    const row = this.element();
    const column = this.column();
    const activityField = column.options?.activityField ?? (column.type === 'details' ? 'activities' : column.field);
    const activities = row[activityField] ?? row['activities'] ?? row['atividades'] ?? row['history'];
    const activityCount = Array.isArray(activities) ? activities.length : 0;
    const comments = row[column.options?.commentField ?? 'comments'];
    const commentCount = Array.isArray(comments) ? comments.length : 0;
    return column.type === 'details' ? activityCount + commentCount : activityCount;
  });
  label = computed(() => this.column().type === 'details' ? `Comentários e atividades: ${this.count()}` : `Atividades: ${this.count()}`);
}
