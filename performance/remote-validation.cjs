const {chromium} = require('playwright-core');
const assert = require('node:assert/strict');
const {mkdirSync, writeFileSync} = require('node:fs');
const {resolve} = require('node:path');

const demoUrl = process.env.GRID_DEMO_URL || 'http://localhost:4300/?api=json-server';
const api = 'http://localhost:3000';
const artifacts = resolve(process.env.GRID_ARTIFACTS || 'tmp/grid-table-validation');
const mainRows = ':scope > .ngt-scroll > cdk-table > .ngt-data-row';
const reports = [];

(async () => {
  mkdirSync(artifacts, {recursive: true});
  const browser = await chromium.launch({...(process.env.CHROME_PATH ? {executablePath: process.env.CHROME_PATH} : {channel: 'chrome'}), headless: true});
  const page = await browser.newPage({viewport: {width: 1440, height: 1000}});
  page.setDefaultTimeout(15000);
  const errors = [];
  const requests = [];
  const createdDetails = [];
  const detailResponses = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {if (request.url().startsWith(api)) requests.push({method: request.method(), url: request.url()});});
  page.on('response', response => {
    if (response.request().method() === 'POST' && /\/(gridComments|gridActivities)$/.test(new URL(response.url()).pathname) && response.ok()) {
      detailResponses.push(response.json().then(item => createdDetails.push(`${new URL(response.url()).pathname}/${item.id}`)));
    }
  });
  const grid = page.locator('grid-table[data-demo="remote"]');
  const original = new Map();
  const restore = async () => {
    for (const [path, body] of original) {
      const response = await page.request.put(`${api}/${path}`, {data: body});
      assert.ok(response.ok(), `Restore ${path}: ${response.status()}`);
    }
  };
  const remember = async path => {
    if (!original.has(path)) {
      const response = await page.request.get(`${api}/${path}`);
      assert.ok(response.ok(), `API fixture missing: ${path}`);
      original.set(path, await response.json());
      writeFileSync(resolve(artifacts, 'fixtures-before.json'), JSON.stringify(Object.fromEntries(original), null, 2));
    }
  };
  const step = async (name, action) => {
    const start = performance.now();
    await action();
    const result = {name, ms: Math.round(performance.now() - start)};
    reports.push(result);
    console.log('PASS', JSON.stringify(result));
  };
  const waitPatch = async (path, field, action, expected) => {
    const responsePromise = page.waitForResponse(response => response.request().method() === 'PATCH' && new URL(response.url()).pathname === `/${path}`);
    const [response] = await Promise.all([responsePromise, action()]);
    assert.ok(response.ok(), `PATCH ${path}: ${response.status()}`);
    const body = response.request().postDataJSON();
    assert.ok(Object.hasOwn(body, field), JSON.stringify(body));
    if (expected !== undefined) assert.deepEqual(body[field], expected);
    const saved = await (await page.request.get(`${api}/${path}`)).json();
    assert.deepEqual(saved[field], body[field], `Persisted ${field}`);
    return body[field];
  };
  const editInline = async (cell, value) => {
    await cell.locator('grid-text-cell').dblclick();
    await cell.locator('input').fill(value);
    await cell.locator('input').press('Enter');
  };
  const loadRequest = (resource, action, predicate = () => true) => {
    const response = page.waitForResponse(r => r.request().method() === 'GET' && new URL(r.url()).pathname === `/${resource}` && predicate(new URL(r.url())));
    return Promise.all([response, action()]).then(([r]) => {assert.ok(r.ok()); return r;});
  };
  try {
    // Keep the remote UI deterministic even when a developer's saved column
    // preferences intentionally hide columns used by this validation.
    await remember('courses/1');
    await remember('classes/1-1');
    await remember('gridPreferences/demo-user__courses');
    for (const path of ['courses/1', 'classes/1-1']) {
      if (original.get(path).modality !== 'Presencial') {
        const response = await page.request.patch(`${api}/${path}`, {data: {modality: 'Presencial'}});
        assert.ok(response.ok(), `Prepare ${path}: ${response.status()}`);
      }
    }
    const preferences = original.get('gridPreferences/demo-user__courses');
    const validationColumns = [
      'comments', 'name', 'campus', 'owner', 'status', 'installment', 'duration',
      'active', 'modality', 'shift', 'startDate', 'notes', 'total', 'actions',
    ];
    if (JSON.stringify(preferences.visibleColumns) !== JSON.stringify(validationColumns)) {
      const response = await page.request.patch(`${api}/gridPreferences/demo-user__courses`, {
        data: {visibleColumns: validationColumns},
      });
      assert.ok(response.ok(), `PATCH gridPreferences: ${response.status()}`);
    }
    await step('REST: initial load and lazy children', async () => {
      const start = performance.now();
      await page.goto(demoUrl, {waitUntil: 'domcontentloaded'});
      await grid.locator(mainRows).first().waitFor();
      const count = await grid.locator(mainRows).count();
      assert.equal(count, 20);
      assert.equal(requests.filter(r => new URL(r.url).pathname === '/classes').length, 0);
      reports.push({initialInteractiveMs: Math.round(performance.now() - start), domRows: count, domCells: await grid.locator(`${mainRows} > cdk-cell`).count()});
    });
    const row = grid.locator(`${mainRows}[data-row-id="1"]`);
    await step('Remote-only subtable: load, selection and paging', async () => {
      await loadRequest('classes', () => row.locator('.nifty-flex-collapse').click());
      const sub = grid.locator('nifty-grid-sub-table').first();
      await sub.locator('.ngt-sub-row').first().waitFor();
      assert.equal(await sub.locator('.ngt-sub-row').count(), 10);
      const ids = await sub.locator('.ngt-sub-row').evaluateAll(rows => rows.map(row => row.dataset.rowId));
      assert.ok(ids.every(id => id.startsWith('1-')), JSON.stringify(ids));
      await sub.getByRole('checkbox', {name: 'Selecionar todas as linhas visíveis'}).check();
      await sub.locator('.ngt-sub-row .ngt-selection-checkbox:checked').nth(9).waitFor();
      assert.equal(await sub.locator('.ngt-sub-row .ngt-selection-checkbox:checked').count(), 10);
      await loadRequest('classes', () => sub.locator('.pagination-next a').click(), url => url.searchParams.get('_page') === '2');
      await sub.locator('[data-row-id="1-11"]').waitFor();
      await loadRequest('classes', () => sub.locator('.pagination-prev a').click(), url => url.searchParams.get('_page') === '1');
      await sub.locator('[data-row-id="1-1"]').waitFor();
    });

    for (const target of process.env.GRID_TARGET ? [process.env.GRID_TARGET] : ['main', 'sub']) {
      const root = target === 'main' ? grid : grid.locator('nifty-grid-sub-table').first();
      const record = target === 'main' ? row : root.locator('.ngt-sub-row[data-row-id="1-1"]');
      const path = target === 'main' ? 'courses/1' : 'classes/1-1';
      const cell = column => record.locator(`.cdk-column-${column}`);
      await step(`${target}: text inline and calculated value`, async () => {
        await waitPatch(path, 'name', () => editInline(cell('name'), `Validação ${target}`), `Validação ${target}`);
        await waitPatch(path, 'duration', () => editInline(cell('duration'), '30'));
      });
      await step(`${target}: currency, including invalid draft`, async () => {
        await cell('installment').dblclick();
        const editor = page.locator('.grid-currency-editor');
        await editor.getByRole('textbox').fill('inválido');
        await editor.locator('button[type="submit"]:disabled').waitFor();
        assert.equal(await editor.getByRole('button', {name: 'Salvar'}).isDisabled(), true);
        await editor.getByRole('textbox').fill('80,15');
        await waitPatch(path, 'installment', () => editor.getByRole('button', {name: 'Salvar'}).click(), 80.15);
        assert.match(await cell('total').innerText(), /2[.\s]?404,50/);
      });
      await step(`${target}: remote person catalog`, async () => {
        await cell('owner').dblclick();
        const editor = page.locator('.grid-person-picker');
        await editor.getByRole('searchbox').fill('Bruno');
        await editor.locator('.grid-person-picker__option').filter({hasText: 'Bruno Lima'}).click();
        await waitPatch(path, 'ownerId', () => editor.getByRole('button', {name: 'Confirmar'}).click(), 'u2');
      });
      await step(`${target}: remote status catalog`, async () => {
        await cell('status').dblclick();
        await waitPatch(path, 'status', () => page.locator('.grid-status-menu__option').filter({hasText: 'Suspenso'}).click(), 'SUSPENDED');
      });
      await step(`${target}: select inline and select2 popup`, async () => {
        await cell('modality').dblclick();
        await waitPatch(path, 'modality', () => page.getByRole('option', {name: 'Hibrido', exact: true}).click(), 'Hibrido');
        await cell('shift').dblclick();
        await page.locator('.grid-select-editor .unip-select-trigger').click();
        await waitPatch(path, 'shift', () => page.getByRole('option', {name: 'Noturno', exact: true}).click(), 'Noturno');
      });
      await step(`${target}: date and multiline text`, async () => {
        await cell('startDate').dblclick();
        const dateEditor = page.locator('.grid-date-editor-modal');
        await dateEditor.waitFor();
        const dateButton = dateEditor.locator('.dp-day:not(.dis):not(.ot):not([aria-pressed="true"])').first();
        const selectedDate = await dateButton.getAttribute('aria-label');
        assert.ok(selectedDate, 'calendar should expose an available date');
        await waitPatch(path, 'startDate', () => dateButton.click(), selectedDate);
        await cell('notes').dblclick();
        const editor = page.locator('.grid-edit-cell-content-container').filter({has: page.locator('textarea')});
        await editor.locator('textarea').fill('Linha um\nLinha dois');
        await waitPatch(path, 'notes', () => editor.getByRole('button', {name: 'Salvar'}).click(), 'Linha um\nLinha dois');
      });
      await step(`${target}: switch and comments aside`, async () => {
        await waitPatch(path, 'active', () => cell('active').getByRole('switch').click(), false);
        const comment = record.locator('grid-comment-cell');
        await comment.click();
        const aside = page.locator('.grid-comment-editor');
        await aside.getByRole('textbox', {name: 'Novo comentário'}).fill('Comentário remoto de validação');
        const posted = page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === '/gridComments');
        const [commentResponse] = await Promise.all([posted, aside.getByRole('button', {name: /Enviar/}).click()]);
        assert.ok(commentResponse.ok());
        const commentRecord = await commentResponse.json();
        assert.equal(commentRecord.rowId, target === 'main' ? '1' : '1-1');
        assert.equal(commentRecord.parentRowId, target === 'main' ? '' : '1');
        assert.equal(await aside.isVisible(), true);
        await aside.getByRole('tab', {name: 'Atividades'}).click();
        assert.match(await aside.innerText(), /Comentário/);
        await aside.getByRole('button', {name: 'Fechar', exact: true}).click();
      });
    }
    if (!process.env.GRID_TARGET) await step('Bulk switch: visible main and child rows', async () => {
      const apply = async (root, path) => {
        await root.getByRole('button', {name: 'Opções de atualização em massa', exact: true}).last().click();
        const popup = page.locator('.ngt-bulk-switcher');
        await popup.getByRole('combobox', {name: 'Novo valor'}).selectOption('true');
        await waitPatch(path, 'active', () => popup.getByRole('button', {name: /Linhas visíveis/}).click(), true);
      };
      await apply(grid.locator('nifty-grid-sub-table').first(), 'classes/1-1');
      const search = grid.getByRole('textbox', {name: 'Pesquisar na tabela'});
      await loadRequest('courses', async () => {await search.fill('Validação main'); await search.press('Enter');});
      await page.waitForFunction(() => document.querySelectorAll('grid-table[data-demo="remote"] > .ngt-scroll > cdk-table > .ngt-data-row').length === 1);
      await apply(grid, 'courses/1');
      await loadRequest('courses', async () => {await search.fill(''); await search.press('Enter');});
      await row.locator('.nifty-flex-collapse').click();
      await grid.locator('.ngt-sub-row').first().waitFor();
    });
    await step('Main and child read failures: visible errors and retry', async () => {
      for (const target of ['courses', 'classes']) {
        const root = target === 'courses' ? grid : grid.locator('nifty-grid-sub-table').first();
        const intercept = route => route.fulfill({status: 503, contentType: 'application/json', body: JSON.stringify({message: 'Falha temporária de teste'})});
        await page.route(`${api}/${target}?*`, intercept);
        await root.getByRole('button', {name: target === 'courses' ? 'Recarregar tabela' : 'Recarregar sub-table', exact: true}).click();
        await root.locator(':scope > .ngt-load-error').waitFor();
        await page.unroute(`${api}/${target}?*`, intercept);
        await loadRequest(target, () => root.locator(':scope > .ngt-load-error button').click());
        await root.locator(':scope > .ngt-load-error').waitFor({state: 'hidden'});
        if (target === 'courses') {
          await row.locator('.nifty-flex-collapse').click();
          await grid.locator('.ngt-sub-row').first().waitFor();
        }
      }
    });
    await step('Persistence failure preserves draft and allows the next edit', async () => {
      const intercept = route => route.request().method() === 'PATCH'
        ? route.fulfill({status: 403, contentType: 'application/json', body: '{"message":"Sem permissão"}'}) : route.continue();
      for (const target of ['main', 'sub']) {
        const record = target === 'main' ? row : grid.locator('.ngt-sub-row[data-row-id="1-1"]');
        const path = target === 'main' ? 'courses/1' : 'classes/1-1';
        await page.route(`${api}/${path}`, intercept);
        await editInline(record.locator('.cdk-column-campus'), 'Valor com falha');
        await record.locator('.cdk-column-campus.nifty-cell-error').waitFor();
        assert.match(await record.locator('.cdk-column-campus').innerText(), /Valor com falha/);
        await page.unroute(`${api}/${path}`, intercept);
        await waitPatch(path, 'campus', () => editInline(record.locator('.cdk-column-campus'), 'Recuperado'), 'Recuperado');
        await record.locator('.cdk-column-campus.nifty-cell-error').waitFor({state: 'hidden'});
      }
    });
    await step('Remote filter, empty results and pagination', async () => {
      const search = grid.getByRole('textbox', {name: 'Pesquisar na tabela'});
      await loadRequest('courses', async () => {await search.fill('sem-resultado-xyz'); await search.press('Enter');});
      await grid.locator(':scope > .ngt-scroll .ngt-empty-row').waitFor();
      assert.equal(await grid.locator(mainRows).count(), 0);
      await loadRequest('courses', async () => {await search.fill(''); await search.press('Enter');});
      await grid.locator(mainRows).first().waitFor();
      await loadRequest('courses', () => grid.locator(':scope > .ngt-pagination .pagination-next a').click(), url => url.searchParams.get('_page') === '2');
      await grid.locator(`${mainRows}[data-row-id="21"]`).waitFor();
    });
    await step('Custom adapter, schema, bootstrap and local switching', async () => {
      for (const mode of ['DataSource próprio', 'Schema remoto', 'Bootstrap', 'Dados locais', 'Endpoint REST']) {
        const resource = {'DataSource próprio': 'courses', 'Schema remoto': 'gridDefinitions/courses', Bootstrap: 'gridBootstrap/courses', 'Endpoint REST': 'courses'}[mode];
        const click = () => page.locator('.data-source-demo__options button').filter({hasText: mode}).click();
        if (resource) await loadRequest(resource, click); else await click();
        await grid.locator(mainRows).first().waitFor();
        if (mode === 'Bootstrap') {
          await grid.locator(':scope > .ngt-pagination .pagination-page.active a').filter({hasText: /^\s*1\s*$/}).waitFor();
          await grid.locator(`${mainRows}[data-row-id="1"]`).waitFor();
        }
        if (mode === 'Schema remoto' || mode === 'Bootstrap') {
          await grid.locator(`${mainRows} .cdk-column-name`).first().waitFor();
          await grid.locator(`${mainRows} .cdk-column-status`).first().waitFor();
        } else {
          await grid.locator(`${mainRows} grid-comment-cell`).first().waitFor();
          await grid.locator(`${mainRows} .cdk-column-notes`).first().waitFor();
        }
        assert.equal(await grid.locator('.ngt-load-error').count(), 0);
      }
    });
    await step('Remote page size and sort', async () => {
      await grid.locator(':scope > .ngt-pagination .unip-select-trigger').click();
      await loadRequest('courses', () => page.getByRole('option', {name: '50', exact: true}).click(), url => url.searchParams.get('_per_page') === '50');
      await page.waitForFunction(() => document.querySelectorAll('grid-table[data-demo="remote"] > .ngt-scroll > cdk-table > .ngt-data-row').length === 50);
      const header = grid.locator(':scope > .ngt-scroll > cdk-table > .ngt-header-row [data-column-def="name"]');
      await loadRequest('courses', () => header.locator('.nifty-cell-header').click(), url => url.searchParams.get('_sort') === 'name');
      await loadRequest('courses', () => header.locator('.nifty-cell-header').click(), url => url.searchParams.get('_sort') === '-name');
      await loadRequest('courses', () => header.locator('.nifty-cell-header').click(), url => !url.searchParams.get('_sort'));
    });
    await step('Keyboard resize and persisted preferences', async () => {
      const header = grid.locator(':scope > .ngt-scroll > cdk-table > .ngt-header-row [data-column-def="name"]');
      const before = (await header.boundingBox()).width;
      await waitPatch('gridPreferences/demo-user__courses', 'columnWidths', () => header.getByRole('separator').press('ArrowRight'));
      assert.equal(Math.round((await header.boundingBox()).width), Math.round(before + 10));
      assert.equal(Math.round((await grid.locator(`${mainRows} > .cdk-column-name`).first().boundingBox()).width), Math.round(before + 10));
    });
    await step('Writable remote catalog: create and delete a label', async () => {
      await remember('statusLists/course-status');
      await grid.locator(`${mainRows} > .cdk-column-status`).first().dblclick();
      await page.getByRole('button', {name: 'Criar nova etiqueta', exact: true}).click();
      await page.getByRole('textbox', {name: 'Nome da etiqueta', exact: true}).fill('Etiqueta de teste remoto');
      await page.getByRole('textbox', {name: 'Valor salvo da etiqueta', exact: true}).fill('E2E_LABEL');
      await waitPatch('statusLists/course-status', 'status', () => page.locator('.grid-status-editor').getByRole('button', {name: 'Salvar', exact: true}).click());
      await page.getByRole('button', {name: 'Gerenciar etiquetas', exact: true}).click();
      await page.getByRole('button', {name: 'Editar etiqueta Etiqueta de teste remoto', exact: true}).click();
      await page.locator('.grid-status-editor').getByRole('button', {name: 'Excluir', exact: true}).click();
      await waitPatch('statusLists/course-status', 'status', () => page.getByRole('button', {name: 'Confirmar exclusão', exact: true}).click());
      await page.locator('.grid-status-picker-header').getByRole('button', {name: 'Fechar', exact: true}).click();
    });
    await step('Create and delete through REST with projected action', async () => {
      const responsePromise = page.waitForResponse(r => r.request().method() === 'POST' && new URL(r.url()).pathname === '/courses');
      const [createdResponse] = await Promise.all([responsePromise, grid.getByRole('button', {name: '+ Criar via API', exact: true}).click()]);
      assert.ok(createdResponse.ok());
      const created = await createdResponse.json();
      try {
        const search = grid.getByRole('textbox', {name: 'Pesquisar na tabela'});
        await loadRequest('courses', async () => {await search.fill(created.name); await search.press('Enter');});
        const createdRow = grid.locator(`${mainRows}[data-row-id="${created.id}"]`);
        await createdRow.waitFor();
        const deleted = page.waitForResponse(r => r.request().method() === 'DELETE' && new URL(r.url()).pathname === `/courses/${created.id}`);
        const [response] = await Promise.all([deleted, createdRow.getByRole('button', {name: 'Excluir curso via API'}).click()]);
        assert.ok(response.ok());
        assert.equal((await page.request.get(`${api}/courses/${created.id}`)).status(), 404);
      } finally {
        await page.request.delete(`${api}/courses/${created.id}`);
      }
    });
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({result: 'PASS', reports, apiRequests: requests.length}, null, 2));
  } catch (error) {
    console.log('EDITOR', await page.evaluate(() => {
      const node = document.querySelector('grid-currency-cell-editor');
      const component = node && window.ng?.getComponent(node);
      return {input: node?.querySelector('input')?.value, draft: component?.draft(), invalid: component?.invalid(), connected: node?.isConnected};
    }));
    await page.screenshot({path: resolve(artifacts, 'failure.png'), fullPage: true});
    writeFileSync(resolve(artifacts, 'failure.txt'), `${error.stack}\n${await page.locator('body').innerText()}`);
    throw error;
  } finally {
    writeFileSync(resolve(artifacts, 'remote-results.json'), JSON.stringify({reports, errors, requests}, null, 2));
    await restore();
    await Promise.all(detailResponses);
    for (const path of createdDetails) await page.request.delete(`${api}${path}`);
    await browser.close();
  }
})().catch(error => {console.error(error); process.exitCode = 1;});
