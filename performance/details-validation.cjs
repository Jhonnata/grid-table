const {chromium} = require('playwright-core');
const assert = require('node:assert/strict');
const {mkdirSync, writeFileSync} = require('node:fs');
const {resolve} = require('node:path');

(async () => {
  const browser = await chromium.launch({channel: 'chrome', headless: true});
  const context = await browser.newContext({viewport: {width: 1440, height: 1000}});
  const page = await context.newPage();
  page.setDefaultTimeout(15000);
  const api = 'http://localhost:3000';
  const url = process.env.GRID_DEMO_URL || 'http://localhost:4300/';
  const output = resolve(process.env.GRID_ARTIFACTS || 'tmp/grid-table-validation');
  mkdirSync(output, {recursive: true});
  const errors = [];
  const records = [];
  const responses = [];
  const historyRequests = [];
  const results = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {if (/\/(gridComments|gridActivities)$/.test(new URL(request.url()).pathname)) historyRequests.push({url: request.url(), method: request.method(), body: request.postDataJSON()});});
  page.on('response', response => {
    if (response.request().method() === 'POST' && /\/(gridComments|gridActivities)$/.test(new URL(response.url()).pathname) && response.ok()) {
      responses.push(response.json().then(record => records.push({path: new URL(response.url()).pathname, record})));
    }
  });
  const post = (path, predicate = () => true) => page.waitForResponse(response => response.request().method() === 'POST' && new URL(response.url()).pathname === path && predicate(response.request().postDataJSON()));
  const edit = async (cell, text) => {
    await cell.locator('grid-text-cell').dblclick();
    await cell.locator('input').fill(text);
    await cell.locator('input').press('Enter');
  };
  const aside = page.locator('.grid-comment-editor');
  const close = () => aside.getByRole('button', {name: 'Fechar', exact: true}).click();
  const open = async row => {
    await row.locator('grid-comment-cell').click();
    await aside.waitFor();
    await aside.locator('.grid-comment-editor__sync').waitFor({state: 'hidden'});
  };
  const run = async (name, fn) => {await fn(); results.push(name); console.log('PASS', name);};
  try {
    await page.goto(url);
    const main = page.locator('grid-table').first();
    const row = main.locator(':scope > .ngt-scroll > cdk-table > .ngt-data-row').first();
    await row.waitFor();
    await run('Cell edits create activities before the aside is opened', async () => {
      const activity = post('/gridActivities', body => body.field === 'campus' && body.tableKey === 'demo-courses');
      const [response] = await Promise.all([activity, edit(row.locator('.cdk-column-campus'), 'Campus persistido em atividade')]);
      assert.equal(response.status(), 201);
      const body = await response.json();
      assert.equal(body.newValue, 'Campus persistido em atividade');
      assert.ok(body.oldValue);
      await open(row);
      await aside.getByRole('tab', {name: 'Atividades'}).click();
      await aside.locator('.grid-comment-editor__activity').filter({hasText: 'Campus persistido em atividade'}).waitFor();
      await close();
    });
    let commentId;
    await run('Comment POST, reopen and full page reload preserve comments and activities', async () => {
      await open(row);
      await aside.getByRole('textbox', {name: 'Novo comentário'}).fill('Comentário durável E2E');
      const saved = post('/gridComments');
      await aside.getByRole('button', {name: /Enviar/}).click();
      const response = await saved;
      const item = await response.json();
      commentId = item.id;
      assert.equal(item.tableKey, 'demo-courses');
      assert.match(item.createdAt, /^\d{4}-\d{2}-\d{2}T/);
      await aside.locator('.grid-comment-editor__sync').waitFor({state: 'hidden'});
      await close();
      await page.reload();
      await row.waitFor();
      await open(row);
      await aside.locator('.grid-comment-editor__item').filter({hasText: 'Comentário durável E2E'}).waitFor();
      await aside.getByRole('tab', {name: 'Atividades'}).click();
      await aside.locator('.grid-comment-editor__activity').filter({hasText: 'Campus persistido em atividade'}).waitFor();
      await aside.locator('.grid-comment-editor__activity').filter({hasText: 'Comentário durável E2E'}).waitFor();
      await close();
    });
    await run('Comment DELETE persists and leaves a deletion activity', async () => {
      await open(row);
      const removed = page.waitForResponse(response => response.request().method() === 'DELETE' && new URL(response.url()).pathname === `/gridComments/${commentId}`);
      await aside.locator('.grid-comment-editor__item').filter({hasText: 'Comentário durável E2E'}).getByRole('button').click();
      await aside.getByRole('button', {name: 'Excluir', exact: true}).click();
      assert.ok((await removed).ok());
      await aside.locator('.grid-comment-editor__sync').waitFor({state: 'hidden'});
      await close();
      await page.reload();
      await row.waitFor();
      await open(row);
      assert.equal(await aside.locator('.grid-comment-editor__item').filter({hasText: 'Comentário durável E2E'}).count(), 0);
      await aside.getByRole('tab', {name: 'Atividades'}).click();
      await aside.locator('.grid-comment-editor__activity').filter({hasText: 'excluiu um comentário'}).waitFor();
      await close();
    });
    await run('Subtable edits have their own persistent parent/child history', async () => {
      if (!await row.evaluate(row => row.classList.contains('nifty-flex-sub'))) await row.locator('.nifty-flex-collapse').click();
      const subRow = main.locator('.ngt-sub-row').first();
      await subRow.waitFor();
      const name = subRow.locator('grid-text-cell').first();
      const activity = post('/gridActivities', body => body.tableKey === 'demo-courses:sub');
      const [response] = await Promise.all([activity, (async () => {
        await name.dblclick();
        await name.locator('input').fill('Turma com histórico persistido');
        await name.locator('input').press('Enter');
      })()]);
      const item = await response.json();
      assert.ok(item.parentRowId);
      assert.ok(item.rowId);
      await open(subRow);
      await aside.getByRole('tab', {name: 'Atividades'}).click();
      await aside.locator('.grid-comment-editor__activity').filter({hasText: 'Turma com histórico persistido'}).waitFor();
      await close();
    });
    await run('API failure remains visible; retry persists the same activity once', async () => {
      const fail = route => route.request().method() === 'POST'
        ? route.fulfill({status: 503, contentType: 'application/json', body: '{"message":"Histórico indisponível"}'}) : route.continue();
      await page.route(`${api}/gridActivities`, fail);
      await edit(row.locator('.cdk-column-campus'), 'Atividade para retry');
      await row.locator('grid-comment-cell').click();
      await aside.getByRole('alert').waitFor();
      await page.unroute(`${api}/gridActivities`, fail);
      const saved = post('/gridActivities', body => body.newValue === 'Atividade para retry');
      await aside.getByRole('button', {name: 'Tentar novamente'}).click();
      assert.ok((await saved).ok());
      await aside.locator('.grid-comment-editor__sync').waitFor({state: 'hidden'});
      await aside.getByRole('tab', {name: 'Atividades'}).click();
      await aside.locator('.grid-comment-editor__activity').filter({hasText: 'Atividade para retry'}).waitFor();
      assert.equal(await aside.locator('.grid-comment-editor__activity').filter({hasText: 'Atividade para retry'}).count(), 1);
      await close();
    });
    await run('Without endpoints, localStorage restores both collections after page reload', async () => {
      await page.goto(`${url.split('?')[0]}?details=local`);
      const clean = page.locator('grid-table').last();
      const cleanRow = clean.locator('.ngt-data-row').first();
      await cleanRow.waitFor();
      await edit(cleanRow.locator('.cdk-column-curso'), 'Curso com histórico local');
      await open(cleanRow);
      await aside.getByRole('textbox', {name: 'Novo comentário'}).fill('Comentário em localStorage');
      await aside.getByRole('button', {name: /Enviar/}).click();
      await aside.locator('.grid-comment-editor__item').filter({hasText: 'Comentário em localStorage'}).waitFor();
      await close();
      const storage = await page.evaluate(() => Object.entries(localStorage).filter(([key]) => key.startsWith('ngt:row-details:')));
      assert.ok(storage.some(([key, value]) => key.includes('demo-clean') && value.includes('Curso com histórico local') && value.includes('Comentário em localStorage')));
      await page.reload();
      await cleanRow.waitFor();
      await open(cleanRow);
      await aside.locator('.grid-comment-editor__item').filter({hasText: 'Comentário em localStorage'}).waitFor();
      await aside.getByRole('tab', {name: 'Atividades'}).click();
      await aside.locator('.grid-comment-editor__activity').filter({hasText: 'Curso com histórico local'}).waitFor();
      await close();
    });
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({result: 'PASS', results}));
  } catch (error) {
    console.log(JSON.stringify({historyRequests, records, aside: await aside.innerText().catch(() => '')}, null, 2));
    await page.screenshot({path: resolve(output, 'details-failure.png'), fullPage: true});
    throw error;
  } finally {
    await Promise.all(responses);
    for (const item of records) await page.request.delete(`${api}${item.path}/${item.record.id}`);
    writeFileSync(resolve(output, 'details-results.json'), JSON.stringify({results, errors, historyRequests, records}, null, 2));
    await browser.close();
  }
})().catch(error => {console.error(error); process.exitCode = 1;});
