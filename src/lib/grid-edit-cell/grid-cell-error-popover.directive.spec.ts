import {Component} from '@angular/core';
import {TestBed} from '@angular/core/testing';
import {OverlayModule} from '@angular/cdk/overlay';
import {GridCellErrorPopoverDirective} from './grid-cell-error-popover.directive';

@Component({
  standalone: true,
  imports: [GridCellErrorPopoverDirective],
  template: `
    <span [gridCellErrorPopover]="message"
          gridCellErrorPopoverTitle="Erro ao salvar"
          [gridCellErrorPopoverDelay]="0">!</span>
  `,
})
class GridCellErrorPopoverHost {
  message = 'Falha ao salvar a célula';
}

describe('GridCellErrorPopoverDirective', () => {
  it('shows the error content on hover and disposes it on leave', async () => {
    TestBed.configureTestingModule({imports: [GridCellErrorPopoverHost, OverlayModule]});
    const fixture = TestBed.createComponent(GridCellErrorPopoverHost);
    fixture.detectChanges();
    const trigger = fixture.nativeElement.querySelector('span') as HTMLElement;

    trigger.dispatchEvent(new MouseEvent('mouseenter'));
    await new Promise(resolve => setTimeout(resolve, 10));

    const popover = document.querySelector('.ngt-cell-error-popover');
    expect(popover?.textContent).toContain('Erro ao salvar');
    expect(popover?.textContent).toContain('Falha ao salvar a célula');

    trigger.dispatchEvent(new MouseEvent('mouseleave'));
    expect(document.querySelector('.ngt-cell-error-popover')).toBeNull();
    fixture.destroy();
  });
});
