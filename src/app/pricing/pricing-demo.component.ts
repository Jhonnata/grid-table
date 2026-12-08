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
  private readonly injector = inject(Injector);
  private readonly breakdownElement = viewChild<ElementRef<HTMLElement>>('breakdownElement');
  readonly grid = viewChild<GridTableComponent>('coursesGrid');
  readonly unitsGrid = viewChild<GridTableComponent>('unitsGrid');
  readonly previewGrid = viewChild<GridTableComponent>('pricingPreviewGrid');
  readonly data = signal<PricingBootstrap | null>(null);
  readonly loading = signal(false);
  readonly saving = signal(false);
  readonly error = signal('');
  readonly notice = signal('');
  readonly tab = signal<'courses' | 'parameters' | 'preview'>('courses');
  readonly modality = signal('');
  readonly statusFilter = signal('');
  readonly groupFilter = signal('');
  readonly selectedCourses = signal<ReadonlySet<string>>(new Set());
  readonly selectedOfferId = signal<string | null>(null);
  readonly panelTab = signal<'values' | 'units' | 'history'>('values');
  readonly draft = signal<PricingOffer | null>(null);
  readonly calculation = signal<PricingMatrix | null>(null);
  readonly calculationError = signal('');
  readonly calculating = signal(false);
  readonly breakdown = signal<PricingCell | null>(null);
  readonly priceUnit = signal<{id: string; name: string} | null>(null);
  readonly events = signal<PricingEvent[]>([]);
  readonly noteDraft = signal('');
  readonly linkGroups = signal<string[]>([]);
  readonly linkUnits = signal<string[]>([]);
  readonly excludedUnits = signal<string[]>([]);
  readonly unitSearch = signal('');
  readonly unitResults = signal<PricingUnit[]>([]);
  readonly selectedUnits = signal<ReadonlySet<string>>(new Set());
  readonly onlyExceptions = signal(false);
  readonly overridePrice = signal<number | null>(null);
  readonly parameters = signal<PricingProcess | null>(null);
  readonly previewSource = signal('working');
  readonly previewOffer = signal('');
  readonly previewUnit = signal('');
  readonly previewAgreement = signal('');
  readonly previewPlan = signal('');
  readonly creator = signal<'course' | 'offer' | null>(null);
  newCourse = {code: '', name: '', area: 'Pós-graduação'};
  newOffer = {courseId: '', curriculum: '', modality: 'Presencial', durationMonths: 12, standardInstallments: 12, previousGeneral: 766, groupId: 'capital'};
  rateForm = {monthly: 655.32, baseInstallments: 12, installments: 24, payment: 406.5};
  readonly rateResult = signal<{rate: number; factor: number} | null>(null);
  private readonly simulations = new Subject<{offer: PricingOffer; unitId?: string}>();
  private loadSequence = 0;
  private returnFocus: HTMLElement | null = null;

  readonly offers = computed(() => this.data()?.courses.flatMap(course => course.offers) ?? []);
  readonly selectedOffer = computed(() => this.offers().find(offer => offer.id === this.selectedOfferId()) ?? null);
  readonly selectedCourse = computed(() => this.data()?.courses.find(course => course.id === this.selectedOffer()?.courseId));
  readonly published = computed(() => this.selectedOffer()?.status === 'published');
  readonly dirty = computed(() => draftKey(this.draft()) !== draftKey(this.selectedOffer()));
  readonly parametersDirty = computed(() => JSON.stringify(this.parameters()) !== JSON.stringify(this.data()?.process ?? null));
  readonly linksDirty = computed(() => JSON.stringify([this.linkGroups(), this.linkUnits(), this.excludedUnits()]) !== JSON.stringify([this.selectedOffer()?.groupIds ?? [], this.selectedOffer()?.unitIds ?? [], this.selectedOffer()?.excludedUnitIds ?? []]));
  readonly eligiblePlans = computed(() => this.published()
    ? (this.calculation()?.plans ?? []).filter(plan => !plan.standard)
    : (this.data()?.process.plans ?? []).filter(plan => plan.active && plan.baseInstallments === this.draft()?.standardInstallments));
  readonly filteredCourses = computed(() => {
    const modality = this.modality(), status = this.statusFilter(), group = this.groupFilter();
    return (this.data()?.courses ?? []).map(course => ({...course, offers: course.offers.filter(offer => (!modality || offer.modality === modality) && (!status || offer.status === status) && (!group || (offer.resolvedGroupIds ?? offer.groupIds).includes(group)))}))
      .filter(course => course.offers.length || (!modality && !status && !group));
  });
  readonly allCoursesSelected = computed(() => this.filteredCourses().length > 0 && this.filteredCourses().every(course => this.selectedCourses().has(course.id)));
  readonly unitsRemote = computed<GridRemoteConfig | null>(() => {
    const offer = this.selectedOffer();
    if (!offer) return null;
    const exceptions = this.onlyExceptions();
    return {endpoint: `${this.api.base}/offers/${offer.id}/units`, queryBuilder: query => ({page: query.page, pageSize: query.pageSize, search: query.filter, exceptions})};
  });
  readonly previewFilters = computed(() => ({processId: this.data()?.process.id ?? '', source: this.previewSource(),
    courseIds: [...this.selectedCourses()].join(','), offerId: this.previewOffer(), unitId: this.previewUnit(), agreement: this.previewAgreement(), planId: this.previewPlan()}));
  readonly previewRemote = computed<GridRemoteConfig>(() => {
    const filters = this.previewFilters();
    return {endpoint: `${this.api.base}/preview`, queryBuilder: query => ({...filters, page: query.page, pageSize: query.pageSize, search: query.filter})};
  });

  readonly courseColumns: IGridColumn[] = [
    {columnDef: 'course', field: 'name', text: 'Curso', type: 'text', minWidth: 320, sticky: true},
    {columnDef: 'area', field: 'area', text: 'Área', type: 'text', width: '130px'},
    {columnDef: 'count', field: 'curriculumCount', text: 'Currículos', type: 'text', width: '100px', align: 'center'},
    {columnDef: 'status', field: 'status', text: 'Situação', type: 'status', editable: true, width: '150px', list: STATUS_LIST, options: {statusStorageKey: 'value'}},
    {columnDef: 'actions', field: 'id', text: 'Configuração', type: 'text', width: '180px'},
  ];
  readonly offerColumns: IGridColumn[] = [
    {columnDef: 'curriculum', field: 'curriculum', text: 'Currículo', type: 'text', width: '220px', sticky: true},
    {columnDef: 'duration', field: 'durationMonths', text: 'Meses', type: 'text', width: '75px', align: 'center'},
    {columnDef: 'modality', field: 'modality', text: 'Modalidade', type: 'text', width: '145px'},
    {columnDef: 'previous', field: 'previousGeneral', text: 'Geral anterior', type: 'currency', editable: true, width: '135px', options: {inline: true}},
    {columnDef: 'general', field: 'general', text: 'Geral atual', type: 'currency', editable: false, width: '130px', headerDescription: 'Calculado pela API a partir do Geral anterior e dos parâmetros do processo.'},
    {columnDef: 'plans', field: 'plansLabel', text: 'Pagamentos', type: 'text', width: '145px'},
    {columnDef: 'units', field: 'unitCount', text: 'Unidades', type: 'text', width: '140px'},
    {columnDef: 'status', field: 'status', text: 'Situação', type: 'status', width: '140px', list: STATUS_LIST},
    {columnDef: 'manage', field: 'id', text: 'Detalhes', type: 'text', width: '110px'},
  ];
  readonly unitColumns: IGridColumn[] = [
    {columnDef: 'pick', field: 'id', text: '', type: 'text', width: '56px', resizable: false},
    {columnDef: 'unit', field: 'name', text: 'Unidade', type: 'text', minWidth: 220},
    {columnDef: 'origin', field: 'personalized', text: 'Origem do valor', type: 'text', width: '155px'},
    {columnDef: 'previous', field: 'previousGeneral', text: 'Geral anterior', type: 'currency', width: '130px'},
    {columnDef: 'general', field: 'general', text: 'Geral atual', type: 'currency', width: '125px'},
    {columnDef: 'view', field: 'id', text: 'Ações', type: 'text', width: '180px'},
  ];
  readonly previewColumns: IGridColumn[] = [
    ['year', 'Ano', 'text', '75px'], ['period', 'Período', 'text', '85px'], ['process', 'Concurso', 'text', '155px'], ['unitCode', 'Unidade', 'text', '100px'],
    ['courseCode', 'Curso', 'text', '90px'], ['curriculum', 'Currículo', 'text', '180px'], ['duration', 'Meses', 'text', '75px'], ['installments', 'Parcelas', 'text', '85px'],
    ['agreement', 'Tipo / convênio', 'text', '135px'], ['semester', 'Semestre (J)', 'currency', '140px'], ['grossInstallment', 'Sem desconto (K)', 'currency', '160px'],
    ['unitDiscount', 'Desc. unidade (L)', 'currency', '150px'], ['specialDiscount', 'Desc. especial (M)', 'currency', '150px'], ['finalInstallment', 'Parcela final (N)', 'currency', '150px'],
    ['financingGrant', 'Bolsa financ. (O)', 'currency', '150px'], ['serviceS', 'Serviço S (P)', 'currency', '140px'], ['serviceM', 'Serviço M (Q)', 'currency', '140px'],
  ].map(([field, text, type, width]) => ({field, columnDef: field, text, type: type as 'text' | 'currency', width}));

  constructor() {
    this.simulations.pipe(debounceTime(180), switchMap(({offer, unitId}) => this.api.simulate(offer, unitId).pipe(catchError(error => {
      this.calculationError.set(this.message(error)); this.calculating.set(false); return of(null);
    }))), takeUntilDestroyed(this.destroyRef)).subscribe(result => {
      if (result && result.offerId === this.selectedOfferId()) {this.calculation.set(result); this.calculationError.set(''); this.calculating.set(false);}
    });
    void this.load();
  }
  money(value: number | null | undefined): string {return value == null ? '—' : value.toLocaleString('pt-BR', {style: 'currency', currency: 'BRL'});}
  percent(value: number): number {return Number((value * 100).toFixed(8));}
  statusName(value: string): string {return ({draft: 'Rascunho', 'in-progress': 'Em andamento', published: 'Publicado'} as Record<string, string>)[value] ?? value;}
  modalityName(value: string): string {return value === 'Online_AoVivo' ? 'On-line / ao vivo' : value;}
  date(value: string): string {return new Date(value).toLocaleString('pt-BR', {dateStyle: 'short', timeStyle: 'short'});}
  private message(error: any): string {return error?.error?.message || error?.message || 'Não foi possível acessar a API. Inicie o JSON Server.';}

  async load(processId = this.data()?.process.id): Promise<void> {
    const sequence = ++this.loadSequence;
    this.loading.set(true); this.error.set('');
    const open = new Set(this.grid()?.dataSource.data.filter(row => row.open).map(row => row.id));
    try {
      const result = await firstValueFrom(this.api.bootstrap(processId));
      if (sequence !== this.loadSequence || this.destroyRef.destroyed) return;
      result.courses = result.courses.map((course, index) => ({...course, open: open.size ? open.has(course.id) : index === 0}));
      this.data.set(result); this.parameters.set(structuredClone(result.process));
      if (this.selectedOffer()) {this.resetDraft(); await this.loadEvents();}
    } catch (error) {if (sequence === this.loadSequence) this.error.set(this.message(error));}
    finally {if (sequence === this.loadSequence) this.loading.set(false);}
  }
  changeProcess(id: string): void {this.selectedCourses.set(new Set()); this.previewOffer.set(''); this.previewUnit.set(''); this.notice.set(''); void this.load(id);}
  selectTab(tab: 'courses' | 'parameters' | 'preview'): void {this.tab.set(tab);}
  toggleCourse(id: string, checked: boolean): void {const next = new Set(this.selectedCourses()); checked ? next.add(id) : next.delete(id); this.selectedCourses.set(next);}
  toggleAllCourses(checked: boolean): void {this.selectedCourses.set(checked ? new Set(this.filteredCourses().map(course => course.id)) : new Set());}
  async publishSelected(): Promise<void> {
    const process = this.data()?.process;
    if (!process) return;
    await this.mutate(async () => {const result = await firstValueFrom(this.api.publishCourses(process.id, [...this.selectedCourses()])); return `${result.published} currículo(s) publicado(s).`;});
  }
  async onPricingItemChanged(payload: IGridItemChangePayload): Promise<void> {
    const field = payload.column?.field;
    if (field === 'status' && Array.isArray(payload.element?.offers)) {
      const course = payload.element as PricingCourse;
      const status = String(payload.newValue) as PricingStatus;
      if (!['draft', 'in-progress', 'published'].includes(status)) return;
      await this.mutate(async () => {
        await firstValueFrom(this.api.saveCourseStatus(course, status));
        return `Situação do curso alterada para ${this.statusName(status)}.`;
      });
      return;
    }
    if (field === 'previousGeneral' && payload.element?.courseId) {
      const offer = this.offers().find(item => item.id === payload.element.id);
      const previousGeneral = Number(payload.newValue);
      if (!offer || !Number.isFinite(previousGeneral) || previousGeneral <= 0) {
        void this.load();
        this.error.set('Geral Anterior deve ser um valor maior que zero.');
        return;
      }
      await this.mutate(async () => {
        await firstValueFrom(this.api.saveOffer({...offer, previousGeneral}));
        return 'Geral Anterior salvo. Geral Atual foi recalculado pela API.';
      });
    }
  }
  openOffer(offer: PricingOffer, event?: Event): void {
    this.returnFocus = event?.currentTarget as HTMLElement ?? document.activeElement as HTMLElement;
    this.selectedOfferId.set(offer.id); this.panelTab.set('values'); this.priceUnit.set(null); this.error.set(''); this.notice.set(''); this.resetDraft(); void this.loadEvents();
  }
  private resetDraft(): void {
    const offer = this.selectedOffer(); if (!offer) return;
    this.draft.set(structuredClone(offer)); this.linkGroups.set([...offer.groupIds]); this.linkUnits.set([...offer.unitIds]); this.excludedUnits.set([...offer.excludedUnitIds]);
    this.selectedUnits.set(new Set()); this.unitResults.set([]); this.breakdown.set(null); this.queueSimulation();
  }
  closeOffer(): void {
    if (this.saving()) return;
    if ((this.dirty() || this.linksDirty()) && !window.confirm('Descartar as alterações ainda não salvas?')) return;
    this.selectedOfferId.set(null); this.draft.set(null); this.calculation.set(null); this.calculating.set(false); this.error.set('');
    queueMicrotask(() => this.returnFocus?.focus());
  }
  reloadPanel(): void {
    if ((this.dirty() || this.linksDirty()) && !window.confirm('Recarregar e descartar as alterações ainda não salvas?')) return;
    void this.load();
  }
  patchDraft(patch: Partial<PricingOffer>): void {this.draft.update(offer => offer ? {...offer, ...patch} : offer); this.queueSimulation();}
  changeBaseInstallments(value: number): void {this.patchDraft({standardInstallments: value, planIds: []});}
  togglePlan(id: string, checked: boolean): void {const ids = new Set(this.draft()?.planIds ?? []); checked ? ids.add(id) : ids.delete(id); this.patchDraft({planIds: [...ids]});}
  customizeAgreement(code: string, value: number | null): void {
    const overrides = {...this.draft()?.agreementOverrides};
    if (value == null) delete overrides[code]; else overrides[code] = value;
    this.patchDraft({agreementOverrides: overrides});
  }
  private queueSimulation(): void {const offer = this.draft(); if (!offer) return; this.calculating.set(true); this.breakdown.set(null); this.simulations.next({offer, unitId: this.priceUnit()?.id});}
  useUnit(unit: PricingUnit | null): void {this.priceUnit.set(unit ? {id: unit.id, name: unit.name} : null); this.panelTab.set('values'); this.queueSimulation();}
  showBreakdown(cell: PricingCell): void {
    this.breakdown.set(cell);
    afterNextRender(() => {const element = this.breakdownElement()?.nativeElement; element?.scrollIntoView({block: 'nearest'}); element?.focus({preventScroll: true});}, {injector: this.injector});
  }
  async saveOffer(): Promise<void> {
    const offer = this.draft();
    if (offer) await this.mutate(async () => {await firstValueFrom(this.api.saveOffer({...offer, groupIds: this.linkGroups(), unitIds: this.linkUnits(), excludedUnitIds: this.excludedUnits()})); return 'Valores, planos e vínculos salvos na API.';});
  }
  async transition(action: 'status' | 'publish' | 'revision', status?: PricingStatus): Promise<void> {
    const offer = this.selectedOffer(); if (!offer) return;
    await this.mutate(async () => {await firstValueFrom(this.api.transition(offer, action, status)); return action === 'publish' ? 'Currículo publicado. Valores e unidades desta versão foram preservados.' : action === 'revision' ? 'Nova revisão em rascunho. A última publicação continua disponível.' : `Status: ${this.statusName(status!)}.`;});
  }
  toggleGroup(id: string, checked: boolean): void {this.linkGroups.update(groups => checked ? [...new Set([...groups, id])] : groups.filter(group => group !== id));}
  addUnit(unit: PricingUnit): void {this.linkUnits.update(units => [...new Set([...units, unit.id])]); this.excludedUnits.update(units => units.filter(id => id !== unit.id)); this.unitResults.set([]); this.unitSearch.set('');}
  removeDirectUnit(id: string): void {this.linkUnits.update(units => units.filter(unit => unit !== id));}
  toggleExcludedUnit(id: string): void {this.excludedUnits.update(units => units.includes(id) ? units.filter(unit => unit !== id) : [...units, id]);}
  async findUnits(): Promise<void> {try {this.unitResults.set((await firstValueFrom(this.api.findUnits(this.unitSearch()))).items);} catch (error) {this.error.set(this.message(error));}}
  async saveLinks(): Promise<void> {const offer = this.selectedOffer(); if (offer) await this.mutate(async () => {await firstValueFrom(this.api.saveLinks(offer, this.linkGroups(), this.linkUnits(), this.excludedUnits())); this.priceUnit.set(null); return 'Vínculos salvos. Unidades repetidas entre grupos foram unificadas.';});}
  toggleUnit(id: string, checked: boolean): void {const next = new Set(this.selectedUnits()); checked ? next.add(id) : next.delete(id); this.selectedUnits.set(next);}
  selectUnitPage(): void {const next = new Set(this.selectedUnits()); for (const unit of this.unitsGrid()?.renderedRows() ?? []) next.add(String(unit.id)); this.selectedUnits.set(next);}
  async applyUnitPrice(reset = false): Promise<void> {
    const offer = this.selectedOffer(); if (!offer) return;
    await this.mutate(async () => {await firstValueFrom(this.api.overrideUnits(offer, [...this.selectedUnits()], this.overridePrice() ?? undefined, reset)); this.priceUnit.set(null); return reset ? 'Unidades voltaram a herdar o padrão.' : 'Exceções de valores salvas.';});
  }
  async loadEvents(): Promise<void> {
    const id = this.selectedOfferId(); if (!id) return;
    try {const events = await firstValueFrom(this.api.events(id)); if (id === this.selectedOfferId()) this.events.set(events);}
    catch (error) {if (id === this.selectedOfferId()) this.error.set(this.message(error));}
  }
  async addNote(): Promise<void> {
    const id = this.selectedOfferId(); if (!id || !this.noteDraft().trim()) return;
    this.saving.set(true); try {await firstValueFrom(this.api.note(id, this.noteDraft())); this.noteDraft.set(''); await this.loadEvents();} catch (error) {this.error.set(this.message(error));} finally {this.saving.set(false);}
  }
  changeParameter(field: 'annualAdjustment' | 'grossUpRate', percentage: number): void {this.parameters.update(params => params ? {...params, [field]: percentage / 100} : params);}
  changeAgreement(index: number, patch: Partial<Agreement>): void {this.parameters.update(params => params ? {...params, agreements: params.agreements.map((item, i) => i === index ? {...item, ...patch} : item)} : params);}
  changeFinancing(index: number, patch: Partial<FinancingPlan>): void {this.parameters.update(params => params ? {...params, plans: params.plans.map((item, i) => i === index ? {...item, ...patch} : item)} : params);}
  addAgreement(): void {this.parameters.update(params => params ? {...params, agreements: [...params.agreements, {code: `NOVO${params.agreements.length}`, name: 'Novo convênio', discount: 0, basis: 'current', active: true}]} : params);}
  addFinancing(): void {this.parameters.update(params => params ? {...params, plans: [...params.plans, {id: crypto.randomUUID(), name: 'Novo financiamento', baseInstallments: 12, installments: 24, monthlyRate: .01, active: true}]} : params);}
  async saveParameters(): Promise<void> {const params = this.parameters(); if (params) await this.mutate(async () => {await firstValueFrom(this.api.saveParameters(params)); return 'Parâmetros salvos. As últimas publicações foram preservadas.';});}
  async calculateRate(): Promise<void> {try {this.rateResult.set(await firstValueFrom(this.api.rate(this.rateForm.monthly * this.rateForm.baseInstallments, this.rateForm.installments, this.rateForm.payment)));} catch (error) {this.error.set(this.message(error));}}
  openCreator(kind: 'course' | 'offer', courseId = ''): void {
    this.error.set(''); this.creator.set(kind); this.newCourse = {code: '', name: '', area: 'Pós-graduação'};
    this.newOffer = {courseId, curriculum: `PLS${this.data()?.process.year}_12_NOVO`, modality: 'Presencial', durationMonths: 12, standardInstallments: 12, previousGeneral: 766, groupId: 'capital'};
  }
  async create(): Promise<void> {
    await this.mutate(async () => {
      if (this.creator() === 'course') await firstValueFrom(this.api.createCourse(this.newCourse));
      else await firstValueFrom(this.api.createOffer({...this.newOffer, processId: this.data()!.process.id, paymentMethod: '6', groupIds: [this.newOffer.groupId], planIds: []}));
      this.creator.set(null); this.modality.set(''); this.statusFilter.set(''); this.groupFilter.set(''); return 'Registro criado como configuração de demonstração.';
    });
  }
  async exportCsv(): Promise<void> {
    this.saving.set(true); this.error.set('');
    try {const blob = await firstValueFrom(this.api.export(this.previewFilters())); const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = `LY_CUST-${this.data()?.process.code}-${this.previewSource()}.csv`; anchor.click(); setTimeout(() => URL.revokeObjectURL(url), 1000);}
    catch (error) {this.error.set(this.message(error));} finally {this.saving.set(false);}
  }
  private async mutate(action: () => Promise<string>): Promise<void> {
    if (this.saving()) return;
    this.saving.set(true); this.error.set(''); this.notice.set('');
    try {const message = await action(); await this.load(); this.notice.set(message);}
    catch (error) {this.error.set(this.message(error));} finally {this.saving.set(false);}
  }
}
