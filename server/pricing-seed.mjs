import {publicationSnapshot} from './pricing-domain.mjs';

export function pricingSeed() {
  const extra = [['CT', .3], ['QB', .3], ['EM', .3], ['PR1', .3], ['PR2', .25], ['IN1', .15], ['IN2', .2], ['PR40', .4], ['PR42', .41701], ['PR50', .5], ['PR60', .6], ['PR70', .7], ['PR80', .8], ['PR90', .9], ['D100', 1]];
  const agreements = [{code: 'G', name: 'Geral', discount: 0, basis: 'current', active: true},
    {code: 'V', name: 'Empresa conveniada', discount: .1, basis: 'previous', active: true},
    {code: 'A', name: 'Ex-aluno', discount: .15, basis: 'current', active: true},
    {code: 'C', name: 'Concluinte', discount: .2, basis: 'current', active: true},
    ...extra.map(([code, discount]) => ({code, name: code === 'D100' ? 'Bolsa integral' : `Convênio ${code}`, discount, basis: 'current', active: true}))];
  const plans = [[6, 6, true], [6, 9, false], [6, 18, false], [9, 15, true], [12, 15, true], [12, 18, true], [12, 20, false], [12, 24, true], [12, 30, true], [18, 18, true], [18, 24, true], [18, 30, true], [20, 24, true]]
    .map(([baseInstallments, installments, active]) => ({id: `f${baseInstallments}-${installments}`, name: `${installments}x para ${baseInstallments} parcelas-base`, baseInstallments, installments, monthlyRate: .01, active}));
  const parameters = {revision: 1, annualAdjustment: 0, grossUpRate: .587143492, agreements, plans};
  const pricingProcesses = [{id: 'p2027s1', code: 'PLS_2027S1', name: 'Pós-graduação · 1º semestre de 2027', year: 2027, period: 31, ...structuredClone(parameters)},
    {id: 'p2026s4', code: 'PLS_2026S4', name: 'Pós-graduação · 2º semestre de 2026', year: 2026, period: 34, ...structuredClone(parameters)}];
  const pricingGroups = [{id: 'capital', name: 'Capital'}, {id: 'interior', name: 'Interior'}, {id: 'associadas', name: 'Fora de sede / associadas'}, {id: 'partners', name: 'EAD_PARCEIROS'}, {id: 'all', name: 'Todas as unidades'}];
  const pricingUnits = [
    ['0168', 'Chácara Santo Antônio', 'capital'], ['0106', 'Alphaville', 'capital'], ['0113', 'Paulista', 'capital'],
    ['0117', 'Campinas', 'interior'], ['0128', 'Ribeirão Preto', 'interior'], ['0131', 'Sorocaba', 'interior'],
    ['1452', 'UNICEUNA', 'associadas'], ['1448', 'UNICEUSA', 'associadas'], ['1455', 'Unidade associada Sul', 'associadas'],
  ].map(([code, name, group]) => ({id: code, code, name, groups: [group, 'all']}));
  for (let i = 0; i < 800; i++) {
    const code = i === 0 ? '9630' : String(20000 + i);
    pricingUnits.push({id: code, code, name: i === 0 ? 'Acrelândia' : `Polo parceiro ${String(i + 1).padStart(3, '0')}`, groups: ['partners', 'all']});
  }
  const pricingCourses = [
    ['marketing', '11906', 'MBA em Marketing Digital, Growth e Performance', 'Negócios'],
    ['maturidade', '10628', 'Educação Continuada para a Maturidade', 'Educação'],
    ['psicoterapia', '11707', 'Psicoterapia Breve Operacionalizada', 'Saúde'],
    ['controladoria', '99919', 'MBA em Controladoria de Empresas', 'Negócios'],
    ['reproducao', '11619', 'Reprodução Humana', 'Saúde'],
    ['arteterapia', '11790', 'Arteterapia Junguiana', 'Saúde'],
  ].map(([id, code, name, area]) => ({id, code, name, area, status: 'draft', revision: 1}));
  const definitions = [
    ['marketing-12', 'marketing', 12, 766, 'Presencial', 'capital', ['f12-18', 'f12-24'], 'draft'],
    ['marketing-18', 'marketing', 18, 933, 'Online_AoVivo', 'partners', ['f18-24', 'f18-30'], 'in-progress'],
    ['maturidade-12', 'maturidade', 12, 590, 'Presencial', 'capital', ['f12-24'], 'published'],
    ['psicoterapia-12', 'psicoterapia', 12, 900, 'Semipresencial', 'capital', ['f12-18', 'f12-24'], 'draft'],
    ['controladoria-18', 'controladoria', 18, 304.54, 'Presencial', 'interior', ['f18-24'], 'in-progress'],
    ['reproducao-10', 'reproducao', 10, 3430, 'Online_AoVivo', 'capital', [], 'published'],
    ['arteterapia-24', 'arteterapia', 24, 732.95, 'Presencial', 'associadas', [], 'draft'],
  ];
  const pricingOffers = definitions.map(([id, courseId, durationMonths, previousGeneral, modality, group, planIds, status]) => ({id, processId: 'p2027s1', courseId,
    curriculum: `PLS2027_${durationMonths}_S1`, durationMonths, standardInstallments: durationMonths, paymentMethod: '6', modality,
    previousGeneral, planIds, status, revision: 1, publicationVersion: status === 'published' ? 1 : 0,
    groupIds: [group], unitIds: [], excludedUnitIds: [], unitOverrides: {}, agreementOverrides: {},
    treatAsPresential: id === 'psicoterapia-12', updatedAt: '2026-11-11T12:00:00Z', publishedAt: status === 'published' ? '2026-11-11T12:00:00Z' : null}));
  pricingOffers.find(offer => offer.id === 'marketing-18').unitOverrides = {'9630': {previousGeneral: 900}, '20001': {previousGeneral: 870}};
  pricingOffers.push({...structuredClone(pricingOffers[0]), id: 'marketing-2026-12', processId: 'p2026s4', curriculum: 'PLS2026_12_S4', status: 'published', publicationVersion: 1});
  for (const course of pricingCourses) {
    const offers = pricingOffers.filter(offer => offer.courseId === course.id);
    course.status = offers.length && offers.every(offer => offer.status === 'published')
      ? 'published'
      : offers.some(offer => offer.status === 'in-progress' || offer.status === 'published')
        ? 'in-progress'
        : 'draft';
  }
  const data = {pricingProcesses, pricingCourses, pricingOffers, pricingUnits, pricingGroups, pricingEvents: []};
  for (const offer of pricingOffers) {
    if (offer.status === 'published') offer.publishedSnapshot = publicationSnapshot(data, offer);
    data.pricingEvents.push({id: `seed-${offer.id}`, processId: offer.processId, offerId: offer.id, author: 'Operador demo', text: 'Configuração inicial do exemplo', kind: 'creation', createdAt: '2026-11-11T12:00:00Z'});
  }
  return data;
}
