const {chromium} = require('playwright-core');
const assert = require('node:assert/strict');

const demoUrl = process.env.GRID_DEMO_URL || 'http://localhost:4300/';

(async () => {
  const browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? {executablePath: process.env.CHROME_PATH} : {channel: 'chrome'}),
    headless: true,
  });
  const page = await browser.newPage({viewport: {width: 1440, height: 900}});
  page.setDefaultTimeout(15000);
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.message));
  const timings = {};

  try {
    await page.goto(demoUrl);
    const grid = page.locator('grid-table').first();
    const dateCell = grid.locator('.ngt-data-row .cdk-column-inicioInscricoes').first();
    await dateCell.waitFor();

    let start = performance.now();
    await dateCell.dblclick();
    const editor = page.locator('.grid-date-editor-modal');
    await editor.waitFor();
    await editor.locator('.dp-day').first().waitFor();
    timings.openCalendarMs = Math.round(performance.now() - start);
    assert.equal(await editor.locator('.dp-day').count(), 42, 'single-month calendar should render 42 day cells');

    const originalTitle = await editor.locator('.dp-title').innerText();
    start = performance.now();
    await editor.getByRole('button', {name: 'próximo'}).click();
    await page.waitForFunction((title) => {
      const current = document.querySelector('.grid-date-editor-modal .dp-title');
      return current && current.textContent !== title;
    }, originalTitle);
    timings.navigateMonthMs = Math.round(performance.now() - start);

    const firstDay = editor.locator('.dp-day:not(.dis):not(.ot)').first();
    await firstDay.focus();
    const focusedLabel = await firstDay.getAttribute('aria-label');
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction(label =>
      document.querySelector('.grid-date-editor-modal .dp-day:focus')?.getAttribute('aria-label') !== label,
    focusedLabel);
    const nextDay = page.locator('.grid-date-editor-modal .dp-day:focus');
    assert.notEqual(await nextDay.getAttribute('aria-label'), focusedLabel, 'arrow key should move the day focus');

    start = performance.now();
    await page.keyboard.press('Enter');
    await editor.waitFor({state: 'detached'});
    timings.selectAndCloseMs = Math.round(performance.now() - start);

    await dateCell.dblclick();
    await editor.waitFor();
    await page.keyboard.press('Escape');
    await editor.waitFor({state: 'detached'});

    await dateCell.dblclick();
    await editor.waitFor();
    await page.locator('body').click({position: {x: 5, y: 5}});
    await editor.waitFor({state: 'detached'});

    assert.deepEqual(pageErrors, [], 'browser should not report runtime errors');
    console.log(JSON.stringify({
      result: 'PASS',
      checks: [
        'date editor opens',
        '42-day calendar renders',
        'month navigation updates calendar',
        'arrow keys move day focus and Enter selects the date',
        'Escape closes date editor',
        'outside click closes date editor',
        'no browser runtime errors',
      ],
      timings,
    }, null, 2));
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
