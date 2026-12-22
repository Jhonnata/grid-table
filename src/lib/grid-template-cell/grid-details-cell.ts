import {Component, computed, input} from '@angular/core';
import {IGridColumn, IGridRow} from '../interfaces/grid-interfaces';

@Component({
  selector: 'grid-details-cell',
  standalone: true,
  template: `
    <span class="ngt-details-cell" [attr.aria-label]="label()" [title]="label()">
      @if (column().type === 'details') {
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 4h13a2 2 0 0 1 2 2v7H8l-5 4V6a2 2 0 0 1 2-2Z"/><circle cx="17" cy="17" r="5"/><path d="M17 14v3l2 1"/></svg>
      } @else {
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
      }
      @if (count() > 0) { <span class="ngt-details-cell__count">{{ count() }}</span> }
    </span>
  `,
  styles: [`
    :host { display: flex; width: 100%; height: 100%; align-items: center; justify-content: center; }
    .ngt-details-cell { position: relative; display: inline-flex; align-items: center; justify-content: center; color: #546680; }
    .ngt-details-cell svg { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
    .ngt-details-cell__count { position: absolute; top: -6px; right: -12px; min-width: 15px; padding: 1px 3px; border-radius: 9px; background: #e8f0fc; color: #28598d; font-size: 9px; line-height: 13px; text-align: center; }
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
