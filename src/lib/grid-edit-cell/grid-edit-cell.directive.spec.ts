import {Component} from '@angular/core';
import {TestBed} from '@angular/core/testing';
import {OverlayModule} from '@angular/cdk/overlay';
import {provideNoopAnimations} from '@angular/platform-browser/animations';
import {Subject} from 'rxjs';
import {vi} from 'vitest';
import {GridCellEditorService} from './grid-cell-editor.service';
import {GridEditCellDirective} from './grid-edit-cell.directive';

@Component({
  standalone: true,
  imports: [GridEditCellDirective],
  template: `
    <div [niftyGridEditCell]="cell"
         [cell]="cell"
         [xPosition]="xPosition"
         [yPosition]="yPosition"></div>
  `,
})
class GridEditCellHost {
  cell: any = {element: {id: 1, name: 'Row'}, column: {field: 'name', type: 'currency'}};
  xPosition: 'start' | 'end' = 'start';
  yPosition: 'above' | 'below' = 'below';
}

describe('GridEditCellDirective inputs', () => {
  it('opens and closes the editor when the opened input changes', () => {
    const result = new Subject<any>();
    const editor = {open: vi.fn(() => result.asObservable()), close: vi.fn()};
    TestBed.configureTestingModule({
      imports: [GridEditCellHost, OverlayModule],
      providers: [
        provideNoopAnimations(),
        {provide: GridCellEditorService, useValue: editor},
      ],
    });
    const fixture = TestBed.createComponent(GridEditCellHost);

    fixture.detectChanges();
    const directive = fixture.debugElement.children[0].injector.get(GridEditCellDirective);
    directive.openedInput = true;
    directive.ngOnChanges({opened: {
      previousValue: false,
      currentValue: true,
      firstChange: false,
      isFirstChange: () => false,
    }});
    expect(editor.open).toHaveBeenCalledOnce();
    expect(directive.opened).toBe(true);

    directive.openedInput = false;
    expect(directive.opened).toBe(false);
    expect(editor.close).toHaveBeenCalled();
    fixture.destroy();
  });

  it('passes the requested overlay positions to the editor service', () => {
    const result = new Subject<any>();
    const editor = {open: vi.fn(() => result.asObservable()), close: vi.fn()};
    TestBed.configureTestingModule({
      imports: [GridEditCellHost, OverlayModule],
      providers: [
        provideNoopAnimations(),
        {provide: GridCellEditorService, useValue: editor},
      ],
    });
    const fixture = TestBed.createComponent(GridEditCellHost);
    fixture.componentInstance.xPosition = 'end';
    fixture.componentInstance.yPosition = 'above';
    fixture.detectChanges();
    fixture.debugElement.children[0].injector.get(GridEditCellDirective).open();

    expect(editor.open).toHaveBeenCalledWith(expect.objectContaining({
      xPosition: 'end',
      yPosition: 'above',
    }));
    fixture.destroy();
  });
});
