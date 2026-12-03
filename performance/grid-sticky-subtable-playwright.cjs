const assert = require('node:assert/strict');
const {chromium} = require('playwright');

(async () => {
  const browser = await chromium.launch({channel: 'chrome', headless: true});
  const page = await browser.newPage({viewport: {width: 1280, height: 900}});
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));

  try {
    await page.goto(process.env.GRID_DEMO_URL || 'http://127.0.0.1:4300/');
    await page.locator('grid-table').first().waitFor();
    await page.evaluate(() => {
      localStorage.clear();
      const app = ng.getComponent(document.querySelector('app-root'));
      app.columns = [
        {field: 'unit', columnDef: 'unit', text: 'Unidade', type: 'text', sticky: true, minWidth: 180},
        {field: 'course', columnDef: 'course', text: 'Curso', type: 'text', sticky: true, minWidth: 120},
        {field: 'statusText', columnDef: 'statusText', text: 'Situação', type: 'text', minWidth: 100},
      ];
      app.subColumns = app.columns.map(column => ({...column}));
      app.showSubSelection?.set(false);
      app.showSubComments?.set(false);
      app.rows = [{
        id: 'sticky-regression', unit: 'Campus A', course: 'Engenharia', statusText: 'Ativa', open: true,
        turmas: [{id: 'sticky-regression-child', unit: 'Campus A', course: 'Engenharia', statusText: 'Ativa'}],
      }];
      ng.applyChanges(app);
    });

    const grid = page.locator('grid-table').first();
    await grid.locator('nifty-grid-sub-table').waitFor();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await page.waitForTimeout(500);

    const result = await grid.evaluate(root => {
      const measurements = [];
      for (const table of root.querySelectorAll('cdk-table.grid-table, cdk-table.grid-sub-table')) {
        const header = table.querySelector(':scope > .ngt-header-row');
        const unit = header.querySelector('[data-column-def="unit"]');
        const course = header.querySelector('[data-column-def="course"]');
        const connector = header.querySelector('.ngt-connector-cell');
        const precedingSticky = [...header.children]
          .slice(0, [...header.children].indexOf(course))
          .filter(cell => cell.classList.contains('sticky-feature'));
        const expectedLeft = precedingSticky.reduce((total, cell) => total + cell.getBoundingClientRect().width, 0);
        measurements.push({
          table: table.classList.contains('grid-sub-table') ? 'subtable' : 'main',
          unitWidth: unit.getBoundingClientRect().width,
          connectorWidth: connector?.getBoundingClientRect().width ?? 0,
          stickyLeft: Number.parseFloat(course.style.left),
          expectedLeft,
        });
      }
      return measurements;
    });

    assert.equal(result.length, 2);
    for (const measurement of result) {
      assert.ok(measurement.unitWidth >= 180, `${measurement.table}: minWidth was not respected`);
      assert.ok(
        Math.abs(measurement.stickyLeft - measurement.expectedLeft) < 1,
        `${measurement.table}: sticky left ${measurement.stickyLeft} differs from rendered offset ${measurement.expectedLeft}`,
      );
    }
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({result: 'PASS', measurements: result}, null, 2));
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
