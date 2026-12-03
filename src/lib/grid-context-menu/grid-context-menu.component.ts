import { Component, Input, Output, EventEmitter, OnInit } from '@angular/core';
import { NgFor, NgIf } from '@angular/common';
import { IGridContextMenu, IGridRow } from '../interfaces/grid-interfaces';

@Component({
  selector: 'nifty-grid-context-menu',
  standalone: true,
  imports: [NgFor, NgIf],
  template: `
    <!-- GRID CONTEXT MENU V3 (MAX ROBUSTNESS) -->
    <div class="grid-context-menu-wrapper"
         style="display: block !important; visibility: visible !important; opacity: 1 !important;
                background: white !important; border: 1px solid #ddd !important; border-radius: 8px !important;
                box-shadow: 0 10px 25px rgba(0,0,0,0.2) !important; min-width: 220px !important;
                padding: 6px 0 !important; pointer-events: auto !important;"
         (contextmenu)="$event.preventDefault(); $event.stopPropagation()">

      <div *ngIf="menuItems.length === 0" style="padding: 10px; color: #999; font-size: 12px;">
        Nenhuma ação disponível
      </div>

      <ul class="grid-context-menu-list" style="list-style: none !important; margin: 0 !important; padding: 0 !important;">
        <li *ngFor="let item of menuItems"
            class="grid-context-menu-item"
            [class.grid-context-menu-item--disabled]="item.disabled && item.disabled(row)"
            [class.grid-context-menu-item--danger]="item.icon?.includes('ngt-text-danger')"
            (click)="handleAction(item, $event)"
            style="display: flex !important; align-items: center !important; padding: 10px 16px !important;
                   cursor: pointer !important; gap: 12px !important; color: #333 !important;
                   font-size: 14px !important; font-weight: 500 !important; line-height: 1.2 !important;
                   border-bottom: 1px solid #f8f9fa !important;">

          <div class="grid-context-menu-icon-wrapper" style="width: 20px !important; display: flex !important; align-items: center !important; justify-content: center !important;">
            <i *ngIf="item.icon" [class]="item.icon" class="grid-context-menu-icon" style="font-size: 18px !important;"></i>
          </div>

          <span class="grid-context-menu-label" style="flex: 1 !important; white-space: nowrap !important;">{{ item.label }}</span>

          <i *ngIf="item.submenu" class="pli-arrow-right fs-xs ngt-ml-auto opacity-50"></i>
        </li>
      </ul>
    </div>
  `,
  styles: [`
    :host {
      display: block !important;
      user-select: none !important;
      z-index: 99999999 !important;
    }
    .grid-context-menu-item:hover:not(.grid-context-menu-item--disabled) {
      background-color: #f0f4ff !important;
      color: #0056b3 !important;
    }
    .grid-context-menu-item:last-child {
      border-bottom: none !important;
    }
    .grid-context-menu-item--disabled {
      opacity: 0.4 !important;
      cursor: not-allowed !important;
    }
    .grid-context-menu-item--danger {
      color: #e3342f !important;
    }
    .grid-context-menu-item--danger:hover:not(.grid-context-menu-item--disabled) {
      background-color: #fff5f5 !important;
      color: #c53030 !important;
    }
  `]
})
export class GridContextMenuComponent implements OnInit {
  @Input() menuItems: IGridContextMenu[] = [];
  @Input() row!: IGridRow;
  @Output() close = new EventEmitter<void>();

  constructor() { }

  ngOnInit() {
    console.log('GridContextMenuComponent V2 (Inline Styles) Initialized', {
      items: this.menuItems.length,
      row: this.row
    });
  }

  handleAction(item: IGridContextMenu, event: MouseEvent): void {
    event.preventDefault();
    event.stopPropagation();
    if (item.disabled && item.disabled(this.row)) {
      return;
    }
    item.action(this.row);
    this.close.emit();
  }
}

