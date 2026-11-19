/** Equivalents of the supplied workbook formulas. Keep full precision until output. */
export const STATUS = ['draft', 'in-progress', 'published'];
export const STATUS_LABEL = {'draft': 'Rascunho', 'in-progress': 'Em andamento', 'published': 'Publicado'};

export function money(value) {
  const sign = Math.sign(value);
  const scaled = Math.abs(value) * 100;
  const floor = Math.floor(scaled);
  const fraction = scaled - floor;
  const rounded = Math.abs(fraction - .5) < 1e-8 ? floor + (floor % 2) : Math.round(scaled);
  return rounded === 0 ? 0 : sign * rounded / 100;
}

export function pmt(rate, installments, principal) {
  if (!Number.isFinite(principal) || principal < 0 || !Number.isFinite(rate) || rate < 0 || !Number.isInteger(installments) || installments <= 0) throw new Error('Condição de financiamento inválida.');
  if (rate === 0) return principal / installments;
  return principal * rate / -Math.expm1(-installments * Math.log1p(rate));
}

export function impliedRate(principal, installments, payment) {
  if (!Number.isFinite(principal) || !(principal > 0) || !Number.isInteger(installments) || installments < 1 || !Number.isFinite(payment) || !(payment > 0)) throw new Error('Informe principal, parcelas e prestação válidos.');
  if (payment < principal / installments - 1e-9) throw new Error('A prestação informada implica juros negativos.');
  let low = 0, high = 1;
  while (pmt(high, installments, principal) < payment && high < 1024) high *= 2;
  if (pmt(high, installments, principal) < payment) throw new Error('Prestação fora do intervalo de cálculo da taxa.');
  for (let i = 0; i < 100; i++) {
    const mid = (low + high) / 2;
    if (pmt(mid, installments, principal) > payment) high = mid; else low = mid;
  }
  return (low + high) / 2;
}

export function baseValues(previousGeneral, standardInstallments, parameters) {
  const withoutDiscount = previousGeneral * (1 + parameters.grossUpRate); // F = I + I * B5
  const general = previousGeneral * (1 + parameters.annualAdjustment); // H = I + I * B4
  return {previousGeneral, general, withoutDiscount, unitDiscount: withoutDiscount - previousGeneral, grossTotal: withoutDiscount * standardInstallments};
}

export function availablePlans(offer, parameters) {
  return [{id: 'standard', name: `Padrão ${offer.standardInstallments}x`, installments: offer.standardInstallments, monthlyRate: 0, standard: true},
    ...parameters.plans.filter(plan => plan.active && offer.planIds.includes(plan.id) && plan.baseInstallments === offer.standardInstallments)];
}

export function calculate(offer, parameters, agreement, plan, previousGeneral = offer.previousGeneral) {
  const base = baseValues(previousGeneral, offer.standardInstallments, parameters);
  const rate = offer.agreementOverrides?.[agreement.code] ?? agreement.discount;
  // Empresa: J = I * B8; the other discounts are based on H (current Geral).
  const discountBase = agreement.basis === 'previous' ? previousGeneral : base.general;
  const specialDiscount = agreement.code === 'G' ? 0 : discountBase * rate;
  const categoryMonthly = base.general - specialDiscount;
  if (categoryMonthly < -1e-9) throw new Error(`O desconto de ${agreement.name} produz valor negativo.`);
  const principal = Math.max(0, categoryMonthly) * offer.standardInstallments;
  const finalInstallment = plan.standard ? Math.max(0, categoryMonthly) : pmt(plan.monthlyRate, plan.installments, principal);
  const financed = !plan.standard;
  // Gerador.java (LY_CUST, linhas 973–1008): K = L + M + N; Q = K * parcelas / duração.
  const grossInstallment = base.unitDiscount + specialDiscount + finalInstallment;
  const semesterFactor = !offer.treatAsPresential && offer.modality === 'EAD' && offer.durationMonths === 10 ? 4 : 5;
  const serviceM = financed ? grossInstallment * plan.installments / offer.durationMonths : grossInstallment;
  const raw = {...base, discountBase, rate, specialDiscount, categoryMonthly, principal, finalInstallment,
    financedTotal: finalInstallment * plan.installments, interestTotal: finalInstallment * plan.installments - principal,
    grossInstallment, semester: grossInstallment * semesterFactor, serviceM, serviceS: serviceM * semesterFactor,
    financingGrant: financed ? serviceM - grossInstallment : 0};
  const rounded = Object.fromEntries(Object.entries(raw).map(([key, value]) => [key, key === 'rate' ? value : money(value)]));
  return {...rounded, raw, agreementCode: agreement.code, agreementName: agreement.name, planId: plan.id,
    installments: plan.installments, monthlyRate: plan.monthlyRate, inheritedDiscount: offer.agreementOverrides?.[agreement.code] == null};
}

export function linkedUnitIds(offer, units) {
  const groups = new Set(offer.groupIds);
  const included = new Set(offer.unitIds);
  const excluded = new Set(offer.excludedUnitIds);
  return units.filter(unit => !excluded.has(unit.id) && (included.has(unit.id) || unit.groups.some(group => groups.has(group)))).map(unit => unit.id);
}

export function pricingContext(db, offer, source = 'working') {
  const snapshot = (source === 'published' || offer.status === 'published') ? offer.publishedSnapshot : null;
  if (source === 'published' && !snapshot) return null;
  const configuration = snapshot?.configuration ?? offer;
  const parameters = snapshot?.parameters ?? db.pricingProcesses.find(item => item.id === offer.processId);
  return {offer: configuration, parameters, course: db.pricingCourses.find(item => item.id === offer.courseId),
    unitIds: snapshot?.unitIds ?? linkedUnitIds(configuration, db.pricingUnits)};
}

export function matrix(db, offer, {source = 'working', unitId} = {}) {
  const context = pricingContext(db, offer, source);
  if (!context) return null;
  const {offer: configuration, parameters} = context;
  if (unitId && !context.unitIds.includes(unitId)) throw new Error('Unidade não vinculada ao currículo.');
  const previous = unitId ? configuration.unitOverrides?.[unitId]?.previousGeneral ?? configuration.previousGeneral : configuration.previousGeneral;
  const plans = availablePlans(configuration, parameters);
  return {offerId: offer.id, source, unitId: unitId || null, previousGeneral: previous,
    origin: unitId && configuration.unitOverrides?.[unitId] ? 'Personalizado' : 'Padrão do currículo',
    base: baseValues(previous, configuration.standardInstallments, parameters), plans,
    rows: parameters.agreements.filter(item => item.active).map(agreement => ({id: agreement.code, code: agreement.code, name: agreement.name,
      basis: agreement.basis, discount: configuration.agreementOverrides?.[agreement.code] ?? agreement.discount,
      inherited: configuration.agreementOverrides?.[agreement.code] == null,
      cells: plans.map(plan => calculate(configuration, parameters, agreement, plan, previous))}))};
}

export const LY_COLUMNS = [
  ['year', 'ANO'], ['period', 'PERÍODO'], ['process', 'CONCURSO'], ['unitCode', 'GRUPO UNIDADE'], ['courseCode', 'CURSO'],
  ['curriculum', 'CURRICULO'], ['duration', 'NÚMERO DE MESES DE DURAÇÃO CURSO'], ['installments', 'NÚMERO DE PARCELAS FINANCIAMENTO'],
  ['agreement', 'TIPO_FUNC'], ['semester', 'VALOR SEMESTRE EM 5 PARCELAS'], ['grossInstallment', 'VALOR PARCELA SEM DESCONTO UNIDADE'],
  ['unitDiscount', 'VALOR DO DESCONTO UNIDADE'], ['specialDiscount', 'VALOR DO DESCONTO ESPECIAL'], ['finalInstallment', 'VALOR FINAL DA PARCELA'],
  ['financingGrant', 'VALOR BOLSA FINANCIAMENTO'], ['serviceS', 'VALOR SEMESTRE SERVICO S'], ['serviceM', 'VALOR MATRICULA SERVICO M'],
];

export function previewBlocks(db, filter) {
  const courseIds = filter.courseIds ? new Set(filter.courseIds.split(',')) : null;
  return db.pricingOffers.filter(offer => offer.processId === filter.processId && (!courseIds || courseIds.has(offer.courseId)) && (!filter.offerId || offer.id === filter.offerId))
    .filter(offer => {const course = db.pricingCourses.find(item => item.id === offer.courseId); return !filter.search || `${course.code} ${course.name} ${offer.curriculum}`.toLowerCase().includes(filter.search.toLowerCase());})
    .map(offer => pricingContext(db, offer, filter.source)).filter(Boolean).map(context => ({...context,
      unitIds: context.unitIds.filter(id => !filter.unitId || id === filter.unitId),
      agreements: context.parameters.agreements.filter(item => item.active && (!filter.agreement || item.code === filter.agreement)),
      plans: availablePlans(context.offer, context.parameters).filter(item => !filter.planId || item.id === filter.planId),
    }));
}

export function* previewRows(db, blocks) {
  const units = new Map(db.pricingUnits.map(unit => [unit.id, unit]));
  for (const block of blocks) {
    const {offer, parameters, course} = block;
    for (const unitId of block.unitIds) for (const plan of block.plans) for (const agreement of block.agreements) {
      const values = calculate(offer, parameters, agreement, plan, offer.unitOverrides?.[unitId]?.previousGeneral ?? offer.previousGeneral);
      yield {id: `${offer.id}:${unitId}:${plan.id}:${agreement.code}`, year: parameters.year, period: parameters.period.toFixed(1), process: parameters.code,
        unitCode: units.get(unitId).code, courseCode: course.code, curriculum: offer.curriculum, duration: offer.durationMonths,
        ...values, agreement: agreement.code};
    }
  }
}

export function previewPage(db, filter) {
  const blocks = previewBlocks(db, filter);
  const totalItems = blocks.reduce((total, block) => total + block.unitIds.length * block.plans.length * block.agreements.length, 0);
  const pageSize = Math.max(1, Math.min(100, Number(filter.pageSize) || 20));
  const page = Math.min(Math.max(1, Number(filter.page) || 1), Math.max(1, Math.ceil(totalItems / pageSize)));
  const offset = (page - 1) * pageSize;
  const items = [];
  let index = 0;
  for (const row of previewRows(db, blocks)) {
    if (index++ < offset) continue;
    items.push(row);
    if (items.length === pageSize) break;
  }
  return {items, totalItems, page, pageSize};
}

export function publicationSnapshot(db, offer) {
  const {publishedSnapshot, ...configuration} = offer;
  return structuredClone({configuration, parameters: db.pricingProcesses.find(item => item.id === offer.processId), unitIds: linkedUnitIds(offer, db.pricingUnits)});
}
