import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { OverlayModule } from '@angular/cdk/overlay';
import { SelectBox } from './select-box.component';

describe('SelectBox', () => {
  let fixture: ComponentFixture<SelectBox>;
  let component: SelectBox;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SelectBox, OverlayModule],
      providers: [provideHttpClient()],
    })
      .overrideComponent(SelectBox, {
        set: { template: '' },
      })
      .compileComponents();

    fixture = TestBed.createComponent(SelectBox);
    component = fixture.componentInstance;
  });

  it('preserva zeros a esquerda quando aplica token sem item carregado', () => {
    (component as any).internalData.set([]);
    (component as any).applyTokenAsValue('0168');

    expect(component.value()).toBe('0168');
  });

  it('mantem tipo original quando item existe no dataset', () => {
    (component as any).internalData.set([{ id: 168, nome: 'Campus' }]);
    (component as any).applyTokenAsValue('168');

    expect(component.value()).toBe(168);
  });
});

