import {Component, Inject, InjectionToken, Injector, TemplateRef, Type, ViewEncapsulation, inject, Injectable} from '@angular/core';
import {CommonModule, NgComponentOutlet, NgTemplateOutlet} from '@angular/common';
import {MAT_DIALOG_DATA, MatDialog, MatDialogConfig, MatDialogModule, MatDialogRef} from '@angular/material/dialog';

export const MODAL_DATA = new InjectionToken<any>('MODAL_DATA');

export interface ModalConfig {
  title?: string;
  showCloseButton?: boolean;
  panelClass?: string | string[];
}

export interface ModalOpenConfig extends ModalConfig {
  footerTemplate?: TemplateRef<any>;
  disableClose?: boolean;
  centered?: boolean;
  scrollable?: boolean;
  fullscreen?: boolean;
  width?: string;
  maxWidth?: string;
  minWidth?: string;
  height?: string;
  maxHeight?: string;
  minHeight?: string;
  data?: any;
}

@Component({
  selector: 'nifty-modal, grid-modal',
  standalone: true,
  imports: [CommonModule, MatDialogModule, NgComponentOutlet, NgTemplateOutlet],
  encapsulation: ViewEncapsulation.None,
  host: {
    class: 'ngt-modal-backdrop',
  },
  template: `
    <div [class]="dialogClasses">
      <div class="ngt-modal-content">
        @if (config.title || config.showCloseButton !== false) {
          <div class="ngt-modal-header">
            <h5 class="ngt-modal-title">{{ config.title || 'Detalhes' }}</h5>
            @if (config.showCloseButton !== false) {
              <button type="button" class="ngt-modal-close" (click)="close()" aria-label="Fechar">×</button>
            }
          </div>
        }
        <div class="ngt-modal-body">
          @if (data?.component) {
            <ng-container *ngComponentOutlet="data.component; injector: data.injector"></ng-container>
          }
          @if (data?.template) {
            <ng-container [ngTemplateOutlet]="data.template" [ngTemplateOutletContext]="{$implicit: data.data, close: close.bind(this)}"></ng-container>
          }
        </div>
        @if (data?.footerTemplate) {
          <div class="ngt-modal-footer">
            <ng-container [ngTemplateOutlet]="data.footerTemplate" [ngTemplateOutletContext]="{$implicit: data.data, close: close.bind(this)}"></ng-container>
          </div>
        }
      </div>
    </div>
  `,
  styles: [`
    .ngt-modal-backdrop {
      display: flex;
      align-items: center;
      justify-content: center;
      width: 100%;
      height: 100%;
      padding: 16px;
      box-sizing: border-box;
      background: rgba(11, 20, 30, 0.45);
    }
    .ngt-modal-dialog {
      width: 100%;
      max-width: 560px;
      margin: auto;
    }
    .ngt-modal-dialog--fullscreen {
      max-width: 100vw;
      height: 100vh;
    }
    .ngt-modal-content {
      display: flex;
      flex-direction: column;
      width: 100%;
      background: #fff;
      color: #323338;
      border: 1px solid #d0d4e4;
      border-radius: 10px;
      box-shadow: 0 18px 44px rgba(0, 0, 0, 0.18), 0 4px 12px rgba(0, 0, 0, 0.1);
      overflow: hidden;
    }
    .ngt-modal-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 12px 16px;
      border-bottom: 1px solid #e6e9f0;
      background: #f8f9fb;
    }
    .ngt-modal-title {
      margin: 0;
      font-size: 15px;
      font-weight: 600;
      color: #323338;
    }
    .ngt-modal-body {
      padding: 16px;
      max-height: 75vh;
      overflow-y: auto;
    }
    .ngt-modal-footer {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 8px;
      padding: 10px 16px;
      border-top: 1px solid #e6e9f0;
      background: #f8f9fb;
    }
  `],
})
export class ModalComponent {
  constructor(
    public dialogRef: MatDialogRef<ModalComponent>,
    @Inject(MAT_DIALOG_DATA) public data: any,
  ) {}

  get config(): ModalConfig {
    return this.data?.config || {};
  }

  get dialogClasses(): string {
    const classes = ['ngt-modal-dialog'];
    if (this.data?.config?.fullscreen) classes.push('ngt-modal-dialog--fullscreen');
    return classes.join(' ');
  }

  close(result?: any): void {
    this.dialogRef.close(result);
  }
}

@Injectable({
  providedIn: 'root',
})
export class ModalService {
  private readonly dialog = inject(MatDialog);
  private readonly injector = inject(Injector);

  open<T>(componentOrTemplate: Type<T> | TemplateRef<T>, config: ModalOpenConfig = {}): MatDialogRef<ModalComponent> {
    const isTemplate = componentOrTemplate instanceof TemplateRef;
    const dialogConfig: MatDialogConfig = {
      width: config.width || '100vw',
      maxWidth: config.maxWidth || '100vw',
      height: config.height || '100vh',
      maxHeight: config.maxHeight || '100vh',
      disableClose: config.disableClose || false,
      panelClass: ['nifty-modal-panel'],
      data: {
        component: isTemplate ? null : componentOrTemplate,
        template: isTemplate ? componentOrTemplate : null,
        data: config.data,
        config,
        footerTemplate: config.footerTemplate,
        injector: Injector.create({
          providers: [{provide: MODAL_DATA, useValue: config.data}],
          parent: this.injector,
        }),
      },
    };
    return this.dialog.open(ModalComponent, dialogConfig);
  }

  close(result?: any): void {
    const openDialogs = this.dialog.openDialogs;
    const last = openDialogs[openDialogs.length - 1];
    last?.close(result);
  }
}
