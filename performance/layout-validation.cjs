const {chromium} = require('playwright-core');
const assert = require('node:assert/strict');
const {mkdirSync, writeFileSync} = require('node:fs');
const {resolve} = require('node:path');

(async () => {
  const artifacts = resolve(process.env.GRID_ARTIFACTS || 'tmp/grid-table-validation');
  mkdirSync(artifacts, {recursive: true});
  const browser = await chromium.launch({...(process.env.CHROME_PATH ? {executablePath: process.env.CHROME_PATH} : {channel: 'chrome'}), headless: true});
  const results = [];
  try {
    for (const width of [1440, 768, 390]) {
      const page = await browser.newPage({viewport: {width, height: 1000}, deviceScaleFactor: 1.25, reducedMotion: 'reduce'});
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await page.goto((process.env.GRID_DEMO_URL || 'http://localhost:4300/').split('?')[0]);
      const grid = page.locator('grid-table').first();
      const firstRow = grid.locator(':scope > .ngt-scroll > cdk-table > .ngt-data-row').first();
      await firstRow.waitFor();
      for (const style of ['Board', 'Com bordas', 'Limpa', 'Listrada', 'Compacta', 'Confortável']) {
        await page.locator('.demo-table-style-options button').filter({hasText: style}).click();
        if (!await firstRow.evaluate(row => row.classList.contains('nifty-flex-sub'))) await firstRow.locator('.nifty-flex-collapse').click();
        await grid.locator('.ngt-sub-row').first().waitFor();
        // Let Angular's detail animation complete before measuring its descendants.
        await grid.evaluate(async root => {await Promise.all(root.getAnimations({subtree: true}).filter(a => a.effect?.getTiming().iterations !== Infinity).map(a => a.finished.catch(() => {})));});
        const issues = await grid.evaluate(root => {
          const issues = [];
          const close = (a, b) => Math.abs(a - b) < 1;
          for (const table of root.querySelectorAll('cdk-table')) {
            const header = table.querySelector(':scope > .ngt-header-row');
            const headers = [...header.children];
            const rows = table.querySelectorAll(':scope > .ngt-data-row');
            for (const row of rows) {
              const rect = row.getBoundingClientRect();
              [...row.children].forEach((cell, index) => {
                const r = cell.getBoundingClientRect();
                const h = headers[index].getBoundingClientRect();
                if (!close(r.height, rect.height) || !close(r.y, rect.y)) issues.push(`uneven row: ${cell.className}`);
                if (!close(r.x, h.x) || !close(r.width, h.width)) issues.push(`misaligned column: ${cell.className}`);
                if (cell.classList.contains('ngt-status-cell')) {
                  const label = cell.querySelector('.nifty-flex-cell-inner');
                  if (label) {
                    const s = getComputedStyle(cell);
                    const content = label.getBoundingClientRect();
                    if (!close(content.y, r.y) || !close(content.height, r.height - parseFloat(s.borderBottomWidth))) issues.push(`status horizontal seam: ${content.height}/${r.height}`);
                    if (!close(content.width, r.width - parseFloat(s.borderLeftWidth) - parseFloat(s.borderRightWidth))) issues.push('status vertical seam');
                  }
                }
              });
            }
          }
          const detail = root.querySelector('.ngt-detail-inner').getBoundingClientRect();
          const scroll = root.querySelector('.ngt-scroll').getBoundingClientRect();
          if (detail.width > scroll.width + 1) issues.push('detail wider than viewport');
          return issues;
        });
        assert.deepEqual(issues, [], `${width}px ${style}`);
        if (['Board', 'Com bordas', 'Compacta'].includes(style)) await grid.screenshot({path: resolve(artifacts, `layout-${width}-${style.replace(' ', '-')}.png`), animations: 'disabled'});
        results.push({width, style, result: 'PASS'});
      }
      assert.deepEqual(errors, []);
      await page.close();
    }
    console.log(JSON.stringify({result: 'PASS', cases: results.length, results}, null, 2));
  } finally {
    writeFileSync(resolve(artifacts, 'layout-results.json'), JSON.stringify(results, null, 2));
    await browser.close();
  }
})().catch(error => {console.error(error); process.exitCode = 1;});
