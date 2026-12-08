import {CommonModule, registerLocaleData} from '@angular/common';
import localePt from '@angular/common/locales/pt';
import {CdkTrapFocus} from '@angular/cdk/a11y';
import {afterNextRender, ChangeDetectionStrategy, Component, computed, DestroyRef, ElementRef, inject, Injector, LOCALE_ID, signal, viewChild} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {FormsModule} from '@angular/forms';
import {catchError, debounceTime, firstValueFrom, of, Subject, switchMap} from 'rxjs';
import {GridRemoteConfig, GridTableComponent, IGridColumn, IGridItemChangePayload, IGridRow, NGridColumn, NSubgridColumn} from '@algures/grid-table';
import {environment} from '../../environments/environment';
import {PricingApi} from './pricing-api.service';
import {Agreement, FinancingPlan, PricingBootstrap, PricingCell, PricingCourse, PricingEvent, PricingMatrix, PricingOffer, PricingProcess, PricingStatus, PricingUnit} from './pricing.types';

registerLocaleData(localePt, 'pt-BR');

const STATUS_LIST = {name: 'Configuração', status: [
  {guid: 'draft', value: 'draft', text: 'Rascunho', style: 'background-color: #8390a2'},
  {guid: 'in-progress', value: 'in-progress', text: 'Em andamento', style: 'background-color: #d68b13'},
  {guid: 'published', value: 'published', text: 'Publicado', style: 'background-color: #168368'},
]};
const editableFields = ['curriculum', 'modality', 'durationMonths', 'standardInstallments', 'paymentMethod', 'previousGeneral', 'treatAsPresential', 'planIds', 'agreementOverrides'] as const;
const draftKey = (offer: PricingOffer | null) => JSON.stringify(offer ? Object.fromEntries(editableFields.map(key => [key, offer[key]])) : null);

@Component({
  selector: 'pricing-demo', standalone: true,
  providers: [{provide: LOCALE_ID, useValue: 'pt-BR'}],
  imports: [CommonModule, FormsModule, CdkTrapFocus, GridTableComponent, NGridColumn, NSubgridColumn],
  templateUrl: './pricing-demo.component.html', styleUrls: ['./pricing-demo.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PricingDemoComponent {
  readonly browserApi = environment.browserApi;
  private readonly api = inject(PricingApi);
  private readonly destroyRef = inject(DestroyRef);
