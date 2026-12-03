import {
  ContentChild,
  Directive,
  ElementRef,
  HostListener,
  inject,
  Input,
  input,
  output,
  TemplateRef
} from '@angular/core';
export interface GridRowExpandEvent {
  open: boolean;
  element: HTMLElement;
}


@Directive({
  selector: 'nifty-grid-column,[nifty-grid-column]',
  standalone: true
})
export class NGridColumn {
  public column = input<string>('');
  @ContentChild(TemplateRef) public template?: TemplateRef<any>;
}

@Directive({
  selector: 'nifty-subgrid-column,[nifty-subgrid-column]',
  standalone: true
})
export class NSubgridColumn {
  public column = input<string>('');
  @ContentChild(TemplateRef) public template?: TemplateRef<any>;
}


@Directive({
  selector: "ng-template.[typeTemplate]",
  standalone: true
})
export class TypeGridTemplate {
  typeTemplate = input<string>('');
  constructor(public templateRef: TemplateRef<any>) {
  }
}


@Directive({
  selector: '[gridRowExpandCollapse]',
  standalone: true,
})
export class GridRowExpandCollapseDirective {
  @Input() public gridRowExpandCollapse: any;

  constructor(private element: ElementRef) {
  }

  @HostListener('mousedown', ['$event'])
  public onMouseDown(event: any): void {
    event.stopPropagation();
  }

  @HostListener('click', ['$event'])
  public onClick(event: any): void {
    event.stopPropagation();
    event.preventDefault();
    this.gridRowExpandCollapse.open = !this.gridRowExpandCollapse.open;
    this.element.nativeElement.dispatchEvent(
      new CustomEvent('GRID_ROW_EXPAND_COLLAPSE_EVENT', {
        bubbles: true,
        detail: this.gridRowExpandCollapse
      })
    );
  }
}

