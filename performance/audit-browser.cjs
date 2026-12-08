const {chromium} = require('playwright-core');
const assert = require('node:assert/strict');
const {mkdirSync, writeFileSync} = require('node:fs');
const {resolve} = require('node:path');

(async () => {
  const artifacts = resolve(process.env.GRID_ARTIFACTS || 'tmp/grid-table-validation');
  mkdirSync(artifacts, {recursive: true});
  const baseline = process.env.GRID_AUDIT_BASELINE === '1';
  const browser = await chromium.launch({channel: 'chrome', headless: true});
  const page = await browser.newPage({viewport: {width: 1440, height: 1000}});
  page.setDefaultTimeout(15000);
  const cdp = await page.context().newCDPSession(page);
  const errors = [];
  const metrics = {};
  const checks = [];
  const payload = '<img data-grid-xss="true" src="x" onerror="window.__gridAuditXss=1">';
  const activityCount = 2000;
  page.on('pageerror', error => errors.push(error.message));
  // Read-only run: mutations and hostile fixtures are confined to this browser context.
  await page.route('http://localhost:3000/**', async route => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() !== 'GET') return route.fulfill({status: 200, json: {...request.postDataJSON(), id: 'audit-local'}});
    if (path === '/gridPreferences/demo-user__courses') {
      const response = await route.fetch();
      const preferences = await response.json();
      preferences.visibleColumns = [
        'comments', 'name', 'campus', 'owner', 'status', 'installment', 'duration',
        'active', 'modality', 'shift', 'startDate', 'notes', 'total', 'actions',
      ];
      return route.fulfill({response, json: preferences});
    }
    if (path === '/gridActivities') return route.fulfill({json: Array.from({length: activityCount}, (_, index) => ({id: `audit-${index}`, rowId: '1', tableKey: 'courses', parentRowId: '', author: 'Auditoria', type: 'update', text: `${payload} Atividade ${index}`, detail: 'Antes → Depois', createdAt: new Date(1700000000000 + index * 1000).toISOString()}))});
    if (path === '/gridComments') return route.fulfill({json: [{id: 'audit-comment', rowId: '1', tableKey: 'courses', parentRowId: '', author: payload, text: payload, createdAt: '2026-01-01T00:00:00Z'}]});
    if (path === '/courses') {
      const response = await route.fetch();
      const body = await response.json();
      const rows = body.data ?? body.items;
      if (Array.isArray(rows) && rows.length) rows[0].name = payload;
      return route.fulfill({response, json: body});
    }
    return route.continue();
  });
  try {
    const start = performance.now();
    await page.goto(process.env.GRID_DEMO_URL || 'http://localhost:4300/?api=json-server');
    const grid = page.locator('grid-table[data-demo="remote"]');
    const root = grid.locator(':scope > .ngt-scroll > cdk-table');
    const row = root.locator(':scope > .ngt-data-row').first();
    await row.waitFor();
    metrics.initialInteractiveMs = Math.round(performance.now() - start);
    metrics.remoteDomRows = await root.locator(':scope > .ngt-data-row').count();
    assert.equal(metrics.remoteDomRows, 20);
    assert.match(await row.locator('.cdk-column-name').innerText(), /<img/);
    assert.equal(await row.locator('[data-grid-xss]').count(), 0);
    checks.push('API text is escaped in cells');

    await root.focus();
    await root.press('Tab');
    assert.equal(await root.evaluate(el => document.activeElement === el), false, 'Tab must not be trapped by the grid');
    checks.push('Native Tab navigation');

    const expand = row.getByRole('button', {name: 'Expandir sub-table', exact: true});
    await expand.focus();
    await expand.press('Enter');
    const collapse = row.getByRole('button', {name: 'Recolher sub-table', exact: true});
    await collapse.waitFor();
    const detailId = await collapse.getAttribute('aria-controls');
    assert.ok(await page.locator(`[id="${detailId}"]`).isVisible());
    const sub = grid.locator('nifty-grid-sub-table').first();
    await sub.locator('.ngt-sub-row').first().waitFor();
    const filtered = page.waitForResponse(response => new URL(response.url()).pathname === '/classes' && response.url().includes('audit-no-match'));
    await sub.getByRole('textbox', {name: 'Pesquisar na sub-table'}).fill('audit-no-match');
    await filtered;
    await sub.locator('.ngt-empty-row').waitFor();
    await collapse.focus();
    await collapse.press('Space');
    await row.getByRole('button', {name: 'Expandir sub-table'}).waitFor();
    checks.push('Keyboard expansion/collapse and input-only filtering');

    await row.locator('grid-comment-cell').click();
    const aside = page.locator('.grid-comment-editor');
    await aside.locator('.grid-comment-editor__item').waitFor();
    assert.equal(await aside.locator('[data-grid-xss]').count(), 0);
    assert.match(await aside.locator('.grid-comment-editor__text').innerText(), /<img/);
    const historyStart = performance.now();
    await aside.getByRole('tab', {name: 'Atividades'}).click();
    await aside.locator('.grid-comment-editor__activity').first().waitFor();
    metrics.historyOpenMs = Math.round(performance.now() - historyStart);
    metrics.historyItems = activityCount;
    metrics.renderedActivities = await aside.locator('.grid-comment-editor__activity').count();
    assert.equal(await aside.locator('[data-grid-xss]').count(), 0);
    assert.equal(await page.evaluate(() => window.__gridAuditXss), undefined);
    checks.push('Stored XSS fixtures are rendered as text in comments and activities');
    await aside.screenshot({path: resolve(artifacts, baseline ? 'audit-history-before.png' : 'audit-history.png')});
    if (!baseline) {
      assert.ok(metrics.renderedActivities <= 100, 'Large histories must not render all entries at once');
      const more = aside.getByRole('button', {name: /Mostrar mais atividades/});
      await more.click();
      await aside.locator('.grid-comment-editor__activity').nth(199).waitFor();
    }
    await aside.getByRole('button', {name: 'Fechar', exact: true}).click();
    await aside.waitFor({state: 'hidden'});
    await cdp.send('HeapProfiler.collectGarbage');
    metrics.heapBeforeCycles = (await cdp.send('Runtime.getHeapUsage')).usedSize;
    for (let index = 0; index < 20; index++) {
      await row.locator('grid-comment-cell').click();
      await aside.waitFor();
      await page.keyboard.press('Escape');
      await aside.waitFor({state: 'hidden'});
    }
    await cdp.send('HeapProfiler.collectGarbage');
    metrics.heapAfterCycles = (await cdp.send('Runtime.getHeapUsage')).usedSize;
    metrics.heapDeltaBytes = metrics.heapAfterCycles - metrics.heapBeforeCycles;
    metrics.asideOverlaysAfterClose = await page.locator('.grid-edit-cell-aside, .cdk-overlay-backdrop').count();
    assert.equal(metrics.asideOverlaysAfterClose, 0);
    assert.deepEqual(errors, []);
    checks.push('20 editor cycles remove panels and backdrops');
    console.log(JSON.stringify({result: 'PASS', baseline, metrics, checks}, null, 2));
  } catch (error) {
    await page.screenshot({path: resolve(artifacts, 'audit-failure.png'), fullPage: true});
    throw error;
  } finally {
    writeFileSync(resolve(artifacts, baseline ? 'audit-browser-before.json' : 'audit-browser.json'), JSON.stringify({metrics, checks, errors}, null, 2));
    await browser.close();
  }
})().catch(error => {console.error(error); process.exitCode = 1;});
