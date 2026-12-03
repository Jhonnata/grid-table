import {ChangeDetectionStrategy, Component, EventEmitter, model, Output} from '@angular/core';

@Component({
  selector: 'nifty-grid-bulk-switcher-options',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="ngt-bulk-switcher" role="dialog" aria-label="Aplicar valor a todas as linhas">
      <header class="ngt-bulk-switcher__header">
        <strong>Aplicar em todas as linhas</strong>
        <button type="button" class="ngt-bulk-switcher__close" aria-label="Fechar" (click)="close.emit()">×</button>
      </header>

      <label class="ngt-bulk-switcher__field">
        <span>Novo valor</span>
        <select aria-label="Novo valor" [value]="checkedValue() ? 'true' : 'false'" (change)="setValue($event)">
          <option value="true">Ativo</option>
          <option value="false">Inativo</option>
        </select>
      </label>

      <div class="ngt-bulk-switcher__actions" aria-label="Onde aplicar">
        <button type="button" (click)="selectScope('screen')">
          <svg viewBox="0 0 20 20" aria-hidden="true"><rect x="2.5" y="3.5" width="15" height="10" rx="1.5"/><path d="M7 17h6M10 13.5V17"/></svg>
          <span><strong>Linhas visíveis</strong><small>Aplica aos itens exibidos no grid</small></span>
        </button>
        <button type="button" (click)="selectScope('server')">
          <svg viewBox="0 0 20 20" aria-hidden="true"><ellipse cx="10" cy="4.5" rx="7" ry="2.5"/><path d="M3 4.5v5c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-5M3 9.5v5c0 1.4 3.1 2.5 7 2.5s7-1.1 7-2.5v-5"/></svg>
          <span><strong>Todos os registros</strong><small>Solicita a aplicação no servidor</small></span>
        </button>
      </div>
    </section>
  `,
  styles: [`
    :host { display: block; font-family: 'Poppins', Arial, sans-serif; color: #323338; }
    *, *::before, *::after { box-sizing: border-box; }
    .ngt-bulk-switcher { width: 270px; overflow: hidden; border: 1px solid #d0d4e4; border-radius: 8px; background: #fff; box-shadow: 0 14px 36px #00000029, 0 4px 12px #00000014; }
    .ngt-bulk-switcher__header { display: flex; align-items: center; gap: 8px; padding: 10px 12px; border-bottom: 1px solid #e6e9f0; }
    .ngt-bulk-switcher__header strong { flex: 1; font-size: 12px; font-weight: 600; }
    .ngt-bulk-switcher__close { display: inline-flex; width: 22px; height: 22px; align-items: center; justify-content: center; padding: 0; border: 0; border-radius: 4px; background: transparent; color: #676879; font-size: 17px; cursor: pointer; }
    .ngt-bulk-switcher__close:hover { background: #edf0f5; color: #323338; }
    .ngt-bulk-switcher__field { display: grid; grid-template-columns: 78px 1fr; align-items: center; gap: 8px; padding: 10px 12px; border-bottom: 1px solid #e6e9f0; color: #676879; font-size: 11px; }
    .ngt-bulk-switcher__field select { width: 100%; height: 30px; padding: 3px 28px 3px 8px; border: 1px solid #c8cfdd; border-radius: 5px; background: #fff; color: #323338; font-family: inherit; font-size: 12px; font-weight: 500; line-height: 1.2; outline: none; cursor: pointer; }
    .ngt-bulk-switcher__field select:focus { border-color: #0073ea; box-shadow: 0 0 0 2px #0073ea1f; }
    .ngt-bulk-switcher__actions { display: flex; flex-direction: column; padding: 4px; }
    .ngt-bulk-switcher__actions button { display: flex; width: 100%; align-items: center; gap: 9px; padding: 8px; border: 0; border-radius: 5px; background: transparent; color: inherit; text-align: left; cursor: pointer; }
    .ngt-bulk-switcher__actions button:hover, .ngt-bulk-switcher__actions button:focus-visible { background: #f2f6fb; outline: none; }
    .ngt-bulk-switcher__actions svg { flex: 0 0 18px; width: 18px; height: 18px; fill: none; stroke: #52627a; stroke-width: 1.4; }
    .ngt-bulk-switcher__actions span { display: flex; min-width: 0; flex-direction: column; gap: 1px; }
    .ngt-bulk-switcher__actions strong { color: #323338; font-size: 12px; font-weight: 500; }
    .ngt-bulk-switcher__actions small { color: #676879; font-size: 10px; line-height: 1.35; }
  `],
})
export class GridBulkSwitcherOptionsComponent {
  readonly checkedValue = model(false);
  @Output() readonly scopeSelected = new EventEmitter<{scope: 'screen' | 'server'; value: boolean}>();
  @Output() readonly close = new EventEmitter<void>();

  setValue(event: Event): void {
    this.checkedValue.set((event.target as HTMLSelectElement).value === 'true');
  }

  selectScope(scope: 'screen' | 'server'): void {
    this.scopeSelected.emit({scope, value: this.checkedValue()});
    this.close.emit();
  }
}
