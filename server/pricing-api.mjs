const randomUUID = () => globalThis.crypto.randomUUID();
import {STATUS, STATUS_LABEL, availablePlans, baseValues, impliedRate, linkedUnitIds, matrix, money, previewBlocks, previewPage, previewRows, publicationSnapshot, pricingContext, LY_COLUMNS} from './pricing-domain.mjs';

class ApiError extends Error { constructor(status, message) { super(message); this.status = status; } }
const fail = message => {throw new ApiError(400, message);};
const text = (value, label, max = 120) => {if (typeof value !== 'string' || !value.trim() || value.trim().length > max) fail(`${label}: informe um texto de até ${max} caracteres.`); return value.trim();};
const number = (value, label, min, max, integer = false) => {
  if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max || (integer && !Number.isInteger(value))) fail(`${label}: valor inválido (${min} a ${max}).`);
  return value;
};
const ids = (value, allowed, label) => {
  if (!Array.isArray(value) || value.length > 2000 || value.some(id => typeof id !== 'string' || !allowed.has(id))) fail(`${label}: seleção inválida.`);
  return [...new Set(value)];
};
const record = value => value && typeof value === 'object' && !Array.isArray(value);
const revision = (item, body) => {if (item.revision !== body.revision) throw new ApiError(409, 'Esta configuração foi alterada. Recarregue os dados antes de salvar.');};
const editable = offer => {if (offer.status === 'published') throw new ApiError(409, 'O currículo está publicado. Crie uma revisão para editar.');};
const paged = (items, query) => {const pageSize = Math.min(100, Math.max(1, Number(query.pageSize) || 15)); const page = Math.min(Math.max(1, Number(query.page) || 1), Math.max(1, Math.ceil(items.length / pageSize))); return {items: items.slice((page - 1) * pageSize, page * pageSize), totalItems: items.length, page, pageSize};};

export function validateParameters(body, current) {
  const annualAdjustment = number(body.annualAdjustment, 'Reajuste anual', 0, 1);
  const grossUpRate = number(body.grossUpRate, 'Acréscimo da parcela sem desconto', 0, 5);
  if (!Array.isArray(body.agreements) || body.agreements.length < 4 || body.agreements.length > 100) fail('Informe os convênios do processo.');
  const agreements = body.agreements.map(item => {
    const code = text(item.code, 'Código do convênio', 20);
    if (!/^[A-Z0-9_-]+$/.test(code)) fail('Código de convênio inválido.');
    return {code, name: text(item.name, 'Nome do convênio'), discount: number(item.discount, 'Desconto', 0, 1), basis: code === 'V' ? 'previous' : 'current', active: item.active === true};
  });
  if (new Set(agreements.map(item => item.code)).size !== agreements.length) fail('Há códigos de convênio duplicados.');
  for (const code of ['G', 'V', 'A', 'C']) if (!agreements.some(item => item.code === code && item.active)) fail(`O convênio ${code} deve permanecer ativo.`);
  if (agreements.find(item => item.code === 'G').discount !== 0) fail('Geral deve ter desconto zero.');
  if (!Array.isArray(body.plans) || body.plans.length > 60) fail('Lista de financiamentos inválida.');
  const plans = body.plans.map(plan => ({id: text(plan.id, 'ID do plano', 50), name: text(plan.name, 'Nome do plano'),
    baseInstallments: number(plan.baseInstallments, 'Parcelas-base', 1, 60, true), installments: number(plan.installments, 'Parcelas financiadas', 1, 120, true),
    monthlyRate: number(plan.monthlyRate, 'Juros mensais', 0, .2), active: plan.active === true}));
  if (plans.some(plan => plan.id === 'standard' || plan.installments < plan.baseInstallments) || new Set(plans.map(plan => plan.id)).size !== plans.length) fail('Planos duplicados ou com prazo menor que a base.');
  return {...current, annualAdjustment, grossUpRate, agreements, plans};
}

export function validateOffer(body, current, db) {
  const next = {...current};
  for (const key of ['curriculum', 'modality', 'paymentMethod']) if (key in body) next[key] = text(body[key], key, 80);
  if (!/^[A-Za-z0-9][A-Za-z0-9_.-]*$/.test(next.curriculum) || !/^\d{1,10}$/.test(next.paymentMethod)) fail('Código do currículo ou forma de pagamento inválidos.');
  if (!['Presencial', 'Semipresencial', 'Online_AoVivo', 'EAD'].includes(next.modality)) fail('Modalidade inválida.');
  for (const key of ['durationMonths', 'standardInstallments']) if (key in body) next[key] = number(body[key], key, 1, 60, true);
  if ('previousGeneral' in body) next.previousGeneral = number(body.previousGeneral, 'Geral anterior', .01, 1000000);
  if ('treatAsPresential' in body) next.treatAsPresential = body.treatAsPresential === true;
  const parameters = db.pricingProcesses.find(item => item.id === next.processId);
  if ('planIds' in body) next.planIds = ids(body.planIds, new Set(parameters.plans.filter(plan => plan.active && plan.baseInstallments === next.standardInstallments).map(plan => plan.id)), 'Planos');
  if ('groupIds' in body) next.groupIds = ids(body.groupIds, new Set(db.pricingGroups.map(group => group.id)), 'Grupos');
  for (const key of ['unitIds', 'excludedUnitIds']) if (key in body) next[key] = ids(body[key], new Set(db.pricingUnits.map(unit => unit.id)), 'Unidades');
  if ('agreementOverrides' in body) {
    if (!record(body.agreementOverrides)) fail('Exceções de convênios inválidas.');
    next.agreementOverrides = {};
    for (const [code, rate] of Object.entries(body.agreementOverrides)) {
      if (code === 'G' || !parameters.agreements.some(agreement => agreement.code === code)) fail('Convênio inválido para personalização.');
      next.agreementOverrides[code] = number(rate, 'Desconto personalizado', 0, 1);
    }
  }
  const linked = new Set(linkedUnitIds(next, db.pricingUnits));
  next.unitOverrides = Object.fromEntries(Object.entries(next.unitOverrides ?? {}).filter(([id]) => linked.has(id)));
  return next;
}

export function createPricingHandler(database) {
  let writes = Promise.resolve();
  const data = () => database.data;
  const find = (collection, id) => {const item = data()[collection].find(item => item.id === id); if (!item) throw new ApiError(404, 'Registro não encontrado.'); return item;};
  const event = (offer, kind, message, detail = '') => data().pricingEvents.push({id: randomUUID(), processId: offer.processId ?? offer.id, offerId: offer.courseId ? offer.id : null, kind, text: message, detail, author: 'Operador demo', createdAt: new Date().toISOString()});
  const update = (collection, previous, next) => {next.revision = previous.revision + 1; next.updatedAt = new Date().toISOString(); data()[collection][data()[collection].findIndex(item => item.id === previous.id)] = next; return next;};
  const decorate = offer => {
    const context = pricingContext(data(), offer);
    const base = baseValues(context.offer.previousGeneral, context.offer.standardInstallments, context.parameters);
    const units = new Set(context.unitIds);
    return {...offer, publishedSnapshot: undefined, general: money(base.general), withoutDiscount: money(base.withoutDiscount), unitCount: context.unitIds.length,
      overrideCount: context.unitIds.filter(id => context.offer.unitOverrides?.[id]).length,
      resolvedGroupIds: [...new Set(data().pricingUnits.filter(unit => units.has(unit.id)).flatMap(unit => unit.groups))],
      plansLabel: availablePlans(context.offer, context.parameters).map(plan => `${plan.installments}x`).join(' / '), statusLabel: STATUS_LABEL[offer.status]};
  };
  const publish = offer => {
    const checked = validateOffer(offer, offer, data());
    if (!linkedUnitIds(checked, data().pricingUnits).length) fail(`O currículo ${offer.curriculum} precisa de unidades vinculadas.`);
    if (offer.planIds.some(id => !availablePlans(checked, find('pricingProcesses', offer.processId)).some(plan => plan.id === id))) fail('Existem planos desativados ou incompatíveis. Revise os pagamentos.');
    const next = {...checked, status: 'published', publicationVersion: (offer.publicationVersion || 0) + 1, publishedAt: new Date().toISOString()};
    next.publishedSnapshot = publicationSnapshot(data(), next);
    return next;
  };
  const json = (res, status, body) => {res.writeHead(status, {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store'}); res.end(JSON.stringify(body));};
  const bodyOf = async req => {
    let size = 0; let raw = ''; const decoder = new TextDecoder();
    for await (const chunk of req) {size += chunk.length; if (size > 256000) throw new ApiError(413, 'A requisição excede o tamanho permitido.'); raw += typeof chunk === 'string' ? chunk : decoder.decode(chunk, {stream: true});}
    try {const body = JSON.parse(raw + decoder.decode() || '{}'); if (!record(body)) fail('Informe um objeto JSON.'); return body;} catch (error) {if (error instanceof ApiError) throw error; throw new ApiError(400, 'JSON inválido.');}
  };

  return async function handle(req, res) {
    const url = new URL(req.url, 'http://localhost');
    let path;
    try {path = decodeURIComponent(url.pathname);} catch {return false;}
    if (/^\/pricing[A-Z]/.test(path)) {json(res, 404, {message: 'Use a API /pricing para estas configurações.'}); return true;}
    if (!path.startsWith('/pricing/')) return false;
    res.setHeader('Access-Control-Allow-Origin', req.headers.origin || '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, PUT, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, X-Demo-Client');
    if (req.method === 'OPTIONS') {res.writeHead(204); res.end(); return true;}
    try {
      const segments = path.split('/').filter(Boolean);
      const [, resource, id, action] = segments;
      const query = Object.fromEntries(url.searchParams);
      if (req.method === 'GET') {
        if (resource === 'bootstrap') {
          const process = find('pricingProcesses', query.processId || data().pricingProcesses[0].id);
          const offers = data().pricingOffers.filter(offer => offer.processId === process.id).map(decorate);
          const courses = data().pricingCourses.map(course => {
            const children = offers.filter(offer => offer.courseId === course.id);
            const status = children.length && children.every(offer => offer.status === 'published') ? 'published' : children.some(offer => offer.status !== 'draft') ? 'in-progress' : 'draft';
            return {...course, offers: children, status, curriculumCount: children.length};
          });
          json(res, 200, {process, processes: data().pricingProcesses.map(({id, code, name}) => ({id, code, name})), courses,
            groups: data().pricingGroups.map(group => ({...group, count: data().pricingUnits.filter(unit => unit.groups.includes(group.id)).length})),
            stats: {offers: offers.length, draft: offers.filter(o => o.status === 'draft').length, inProgress: offers.filter(o => o.status === 'in-progress').length, published: offers.filter(o => o.status === 'published').length}});
        } else if (resource === 'offers' && id) {
          const offer = find('pricingOffers', id);
          if (action === 'units') {
            const context = pricingContext(data(), offer, query.source);
            const linked = new Set(context?.unitIds ?? []);
            const items = data().pricingUnits.filter(unit => linked.has(unit.id) && (!query.search || `${unit.code} ${unit.name}`.toLowerCase().includes(query.search.toLowerCase())))
              .map(unit => ({...unit, previousGeneral: context.offer.unitOverrides?.[unit.id]?.previousGeneral ?? context.offer.previousGeneral,
                personalized: !!context.offer.unitOverrides?.[unit.id], general: money(baseValues(context.offer.unitOverrides?.[unit.id]?.previousGeneral ?? context.offer.previousGeneral, context.offer.standardInstallments, context.parameters).general)}))
              .filter(unit => query.exceptions !== 'true' || unit.personalized);
            json(res, 200, paged(items, query));
          } else if (action === 'events') json(res, 200, data().pricingEvents.filter(item => item.offerId === id).slice(-100).reverse());
          else if (action === 'matrix') json(res, 200, matrix(data(), offer, query));
          else if (!action) json(res, 200, decorate(offer));
          else throw new ApiError(404, 'Operação não encontrada.');
        } else if (resource === 'units') {
          json(res, 200, paged(data().pricingUnits.filter(unit => !query.search || `${unit.code} ${unit.name}`.toLowerCase().includes(query.search.toLowerCase())), query));
        } else if (resource === 'preview' || resource === 'export') {
          find('pricingProcesses', query.processId);
          if (!['working', 'published', undefined].includes(query.source)) fail('Origem da prévia inválida.');
          if (resource === 'preview') json(res, 200, previewPage(data(), query));
          else {
            res.writeHead(200, {'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="LY_CUST-demo.csv"'});
            const csv = value => `"${String(value ?? '').replaceAll('"', '""')}"`;
            res.write('\uFEFF' + LY_COLUMNS.map(([, label]) => csv(label)).join(';') + '\r\n');
            for (const row of previewRows(data(), previewBlocks(data(), query))) {
              if (res.destroyed) break;
              const line = LY_COLUMNS.map(([key], index) => csv(index >= 9 ? Number(row[key]).toFixed(2).replace('.', ',') : row[key])).join(';') + '\r\n';
              if (!res.write(line)) await new Promise(resolve => {
                const done = () => {res.off('drain', done); res.off('close', done); resolve();};
                res.once('drain', done); res.once('close', done);
              });
            }
            res.end();
          }
        } else throw new ApiError(404, 'Recurso não encontrado.');
        return true;
      }
      const body = await bodyOf(req);
      if (resource === 'rate' && req.method === 'POST') {const rate = impliedRate(body.principal, body.installments, body.payment); json(res, 200, {rate, factor: body.payment * body.installments / body.principal}); return true;}
      if (resource === 'offers' && action === 'simulate' && req.method === 'POST') {
        const offer = find('pricingOffers', id);
        const draft = validateOffer(body, offer, data());
        json(res, 200, matrix(data(), draft, {unitId: body.unitId})); return true;
      }
      const transaction = writes.then(async () => {
        let response;
        if (resource === 'processes' && req.method === 'PATCH' && !action) {
          const current = find('pricingProcesses', id); revision(current, body);
          const next = validateParameters(body, current);
          update('pricingProcesses', current, next);
          event(next, 'parameters', 'Parâmetros do processo atualizados', 'Publicações anteriores preservadas; rascunhos usam os novos parâmetros.');
          response = next;
        } else if (resource === 'processes' && action === 'publish' && req.method === 'POST') {
          find('pricingProcesses', id);
          const selected = ids(body.courseIds, new Set(data().pricingCourses.map(c => c.id)), 'Cursos');
          const offers = data().pricingOffers.filter(offer => offer.processId === id && selected.includes(offer.courseId) && offer.status !== 'published');
          if (!offers.length) fail('Selecione cursos com currículos pendentes.');
          const snapshots = offers.map(publish);
          snapshots.forEach((next, i) => {update('pricingOffers', offers[i], next); event(next, 'publication', `Publicada versão ${next.publicationVersion}`);});
          response = {published: snapshots.length};
        } else if (resource === 'courses' && req.method === 'POST') {
          const code = text(body.code, 'Código do curso', 10);
          if (!/^\d+$/.test(code) || data().pricingCourses.some(course => course.code === code)) fail('Código de curso inválido ou já existente.');
          response = {id: randomUUID(), code, name: text(body.name, 'Nome do curso'), area: text(body.area || 'Pós-graduação', 'Área'), status: 'draft', revision: 1};
          data().pricingCourses.push(response);
        } else if (resource === 'courses' && id && req.method === 'PATCH' && !action) {
          const current = find('pricingCourses', id);
          revision(current, body);
          if (!STATUS.includes(body.status)) fail('Situação de curso inválida.');
          const next = update('pricingCourses', current, {...current, status: body.status});
          event(next, 'status', `Situação do curso alterada para ${STATUS_LABEL[body.status]}`);
          response = next;
        } else if (resource === 'offers' && !id && req.method === 'POST') {
          find('pricingProcesses', body.processId); find('pricingCourses', body.courseId);
          const initial = {id: randomUUID(), processId: body.processId, courseId: body.courseId, status: 'draft', revision: 0, publicationVersion: 0,
            durationMonths: 12, standardInstallments: 12, previousGeneral: 500, modality: 'Presencial', paymentMethod: '6', curriculum: 'NOVO',
            groupIds: [], unitIds: [], excludedUnitIds: [], unitOverrides: {}, agreementOverrides: {}, planIds: []};
          const next = validateOffer(body, initial, data()); next.revision = 1; next.updatedAt = new Date().toISOString();
          data().pricingOffers.push(next); event(next, 'creation', 'Currículo criado como rascunho'); response = decorate(next);
        } else if (resource === 'offers' && id) {
          const current = find('pricingOffers', id);
          if (action === 'notes' && req.method === 'POST') {event(current, 'comment', 'Observação adicionada', text(body.text, 'Observação', 2000)); response = {ok: true};}
          else {
            revision(current, body);
            let next;
            if (!action && req.method === 'PATCH') {editable(current); next = validateOffer(body, current, data()); event(current, 'update', 'Valores e pagamentos atualizados', `Geral anterior: ${current.previousGeneral} → ${next.previousGeneral}`);}
            else if (action === 'status' && req.method === 'POST') {editable(current); if (!['draft', 'in-progress'].includes(body.status)) fail('Use a operação de publicação.'); next = {...current, status: body.status}; event(current, 'status', `Status alterado para ${STATUS_LABEL[body.status]}`);}
            else if (action === 'publish' && req.method === 'POST') {editable(current); next = publish(current); event(next, 'publication', `Publicada versão ${next.publicationVersion}`);}
            else if (action === 'revision' && req.method === 'POST') {if (current.status !== 'published') fail('O currículo já está em edição.'); next = {...current, status: 'draft'}; event(current, 'revision', 'Nova revisão iniciada', 'A última publicação continua disponível na prévia.');}
            else if (action === 'units' && req.method === 'PUT') {
              editable(current); next = validateOffer(body, current, data());
              const linked = new Set(linkedUnitIds(next, data().pricingUnits));
              next.unitOverrides = Object.fromEntries(Object.entries(current.unitOverrides).filter(([unitId]) => linked.has(unitId)));
              event(current, 'units', 'Vínculos de unidades atualizados', `${linked.size} unidades únicas`);
            } else if (action === 'unit-overrides' && req.method === 'PATCH') {
              editable(current); const unitIds = ids(body.unitIds, new Set(linkedUnitIds(current, data().pricingUnits)), 'Unidades vinculadas');
              if (!unitIds.length) fail('Selecione ao menos uma unidade.');
              next = {...current, unitOverrides: {...current.unitOverrides}};
              for (const unitId of unitIds) {
                if (body.reset === true) delete next.unitOverrides[unitId];
                else next.unitOverrides[unitId] = {previousGeneral: number(body.previousGeneral, 'Geral anterior da unidade', .01, 1000000)};
              }
              event(current, 'units', body.reset ? 'Padrão restaurado nas unidades' : 'Valores de unidades personalizados', `${unitIds.length} unidade(s)`);
            } else throw new ApiError(404, 'Operação não encontrada.');
            update('pricingOffers', current, next); response = decorate(next);
          }
        } else throw new ApiError(404, 'Operação não encontrada.');
        await database.write();
        return response;
      });
      writes = transaction.catch(() => {});
      json(res, req.method === 'POST' && !id && ['courses', 'offers'].includes(resource) ? 201 : 200, await transaction);
    } catch (error) {
      if (!res.headersSent) json(res, error.status || 400, {message: error.message || 'Erro ao processar a configuração.'});
      else res.destroy();
    }
    return true;
  };
}
