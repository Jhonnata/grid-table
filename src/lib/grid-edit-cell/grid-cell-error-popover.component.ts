import {ChangeDetectionStrategy, Component, Input} from '@angular/core';

@Component({
  selector: 'ngt-cell-error-popover',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ngt-cell-error-popover" role="tooltip">
      <strong class="ngt-cell-error-popover__title">{{ title }}</strong>
      <div class="ngt-cell-error-popover__message">{{ message }}</div>
    </div>
  `,
  styles: [`
    :host {
      display: block;
      pointer-events: none;
    }

    .ngt-cell-error-popover {
      max-width: min(320px, calc(100vw - 16px));
      padding: 8px 12px;
      color: #212529;
      background: #fff;
      border: 1px solid rgba(0, 0, 0, .16);
      border-radius: 6px;
      box-shadow: 0 4px 14px rgba(0, 0, 0, .18);
      font: 12px/1.45 system-ui, sans-serif;
      overflow-wrap: anywhere;
    }

    .ngt-cell-error-popover__title {
      display: block;
      margin-bottom: 2px;
      font-weight: 600;
    }

    .ngt-cell-error-popover__message {
      white-space: pre-wrap;
    }
  `],
})
export class GridCellErrorPopoverComponent {
  @Input() title = '';
  @Input() message = '';
}
