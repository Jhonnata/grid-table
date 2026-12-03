const {chromium} = require('playwright-core');

const url = process.env.GRID_DEMO_URL || 'http://localhost:4300/';
const iterations = Number(process.env.DATEPICKER_BENCHMARK_ITERATIONS || 30);

(async () => {
  const browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? {executablePath: process.env.CHROME_PATH} : {channel: 'chrome'}),
    headless: true,
  });
  try {
    const page = await browser.newPage({viewport: {width: 1440, height: 900}});
    await page.goto(url);
    await page.locator('grid-table').first().locator('.ngt-data-row .cdk-column-inicioInscricoes').first().dblclick();
    await page.locator('.grid-date-editor-modal .dp-day').first().waitFor();
    const samples = await page.evaluate(async count => {
      const title = document.querySelector('.grid-date-editor-modal .dp-title');
      const next = document.querySelector('.grid-date-editor-modal .dp-nav[aria-label="próximo"]');
      if (!title || !next) throw new Error('Datepicker editor not found');
      const samples = [];
      for (let i = 0; i < count; i++) {
        const before = title.textContent;
        const changed = new Promise((resolve, reject) => {
          const observer = new MutationObserver(() => {
            if (title.textContent !== before) {
              observer.disconnect();
              clearTimeout(timeout);
              resolve();
            }
          });
          observer.observe(title, {childList: true, characterData: true, subtree: true});
          const timeout = setTimeout(() => {
            observer.disconnect();
            reject(new Error('Calendar did not change month'));
          }, 3000);
        });
        const start = performance.now();
        next.click();
        await changed;
        samples.push(performance.now() - start);
      }
      return samples;
    }, iterations);
    const sorted = samples.slice().sort((a, b) => a - b);
    const percentile = p => Math.round(sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * p))] * 100) / 100;
    console.log(JSON.stringify({
      url,
      iterations,
      operation: 'click next month until DOM title changes (excludes editor opening)',
      medianMs: percentile(0.5),
      p95Ms: percentile(0.95),
      maxMs: percentile(1),
    }, null, 2));
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
