const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {chromium} = require('playwright');

const css = readFileSync(join(__dirname, '../src/lib/styles/grid-table.layout.css'), 'utf8');

async function measure(page) {
  return page.evaluate(() => {
    const scroll = document.querySelector('.ngt-scroll');
    const table = document.querySelector('.ngt-table');
    const header = document.querySelector('.ngt-header-row');
    const body = document.querySelector('.ngt-data-row');
    const footer = document.querySelector('.ngt-footer-row');
    const right = element => element.getBoundingClientRect().right;
    return {
      viewportRight: right(scroll),
      tableRight: right(table),
      headerRight: right(header.lastElementChild),
      bodyRight: right(body.lastElementChild),
      footerRight: right(footer.lastElementChild),
      scrollWidth: scroll.scrollWidth,
      clientWidth: scroll.clientWidth,
      widths: [...header.children].map(cell => cell.getBoundingClientRect().width),
    };
  });
}

function assertAligned(result, label) {
  assert.ok(Math.abs(result.headerRight - result.bodyRight) < 1, `${label}: header/body mismatch: ${JSON.stringify(result)}`);
  assert.ok(Math.abs(result.headerRight - result.footerRight) < 1, `${label}: footer ends apart from columns: ${JSON.stringify(result)}`);
  assert.ok(Math.abs(result.headerRight - result.tableRight) < 1, `${label}: columns do not fill table: ${JSON.stringify(result)}`);
}

(async () => {
  const browser = await chromium.launch({channel: 'chrome', headless: true});
  try {
    const page = await browser.newPage({viewport: {width: 1280, height: 800}});
    await page.setContent(`
      <style>${css}</style>
      <div class="ngt-root" style="width: 900px">
        <div class="ngt-scroll">
          <cdk-table class="ngt-table grid-table" data-ngt-column-layout="fixed"
                     style="min-width: max(100%, calc(260px + 180px + 140px))">
            <cdk-header-row class="ngt-row ngt-header-row">
              <cdk-header-cell class="ngt-cell ngt-header-cell ngt-column-sized" style="--ngt-column-width: 260px">Candidato</cdk-header-cell>
              <cdk-header-cell class="ngt-cell ngt-header-cell ngt-column-sized" style="--ngt-column-width: 180px">Inscrição</cdk-header-cell>
              <cdk-header-cell class="ngt-cell ngt-header-cell ngt-column-sized" style="--ngt-column-width: 140px">Situação</cdk-header-cell>
            </cdk-header-row>
            <cdk-row class="ngt-row ngt-data-row">
              <cdk-cell class="ngt-cell ngt-data-cell ngt-column-sized" style="--ngt-column-width: 260px">Ana</cdk-cell>
              <cdk-cell class="ngt-cell ngt-data-cell ngt-column-sized" style="--ngt-column-width: 180px">2026</cdk-cell>
              <cdk-cell class="ngt-cell ngt-data-cell ngt-column-sized" style="--ngt-column-width: 140px">Ativa</cdk-cell>
            </cdk-row>
            <cdk-footer-row class="ngt-row ngt-footer-row">
              <cdk-footer-cell class="ngt-cell ngt-footer-cell ngt-copyright-footer-cell">Copyright</cdk-footer-cell>
            </cdk-footer-row>
          </cdk-table>
        </div>
      </div>
    `);

    let result = await measure(page);
    assertAligned(result, 'initial fixed widths');
    assert.ok(Math.abs(result.headerRight - result.viewportRight) < 1, 'initial columns should fill container');

    await page.evaluate(() => {
      for (const cell of document.querySelectorAll('.ngt-row > .ngt-cell:nth-child(2)')) {
        cell.style.setProperty('--ngt-column-width', '110px');
      }
      document.querySelector('.ngt-table').style.minWidth = 'max(100%, calc(260px + 110px + 140px))';
    });
    result = await measure(page);
    assertAligned(result, 'after shrinking a column');
    assert.ok(Math.abs(result.headerRight - result.viewportRight) < 1, 'shrunk columns should fill container');

    await page.evaluate(() => {
      for (const cell of document.querySelectorAll('.ngt-row > .ngt-cell:nth-child(2)')) {
        cell.style.setProperty('--ngt-column-width', '750px');
      }
      document.querySelector('.ngt-table').style.minWidth = 'max(100%, calc(260px + 750px + 140px))';
    });
    result = await measure(page);
    assertAligned(result, 'after growing beyond container');
    assert.ok(result.scrollWidth > result.clientWidth, 'wide columns should scroll horizontally');

    await page.evaluate(() => {
      document.querySelector('.ngt-root').style.width = '1200px';
    });
    result = await measure(page);
    assertAligned(result, 'after container grows');
    assert.ok(Math.abs(result.headerRight - result.viewportRight) < 1, 'columns should fill a wider container');

    await page.evaluate(() => {
      document.querySelector('.ngt-root').style.width = '650px';
    });
    result = await measure(page);
    assertAligned(result, 'after container shrinks');
    assert.ok(result.scrollWidth > result.clientWidth, 'shrinking the container should retain horizontal scrolling');

    await page.evaluate(() => {
      const table = document.querySelector('.ngt-table');
      const header = document.querySelector('.ngt-header-row');
      const body = document.querySelector('.ngt-data-row');
      document.querySelector('.ngt-root').style.width = '900px';
      table.style.minWidth = 'max(100%, calc(250px + 180px + 150px))';
      for (const row of [header, body]) {
        [...row.children].forEach((cell, index) => {
          cell.classList.remove('ngt-column-sized');
          cell.classList.add(['nft-w250', 'nft-w180', 'nft-w150'][index]);
          cell.style.removeProperty('--ngt-column-width');
        });
      }
      const footer = document.querySelector('.ngt-footer-row');
      footer.replaceChildren(...[250, 180, 150].map(width => {
        const cell = document.createElement('cdk-footer-cell');
        cell.className = `ngt-cell ngt-footer-cell nft-w${width}`;
        return cell;
      }));
    });
    result = await measure(page);
    assertAligned(result, 'legacy width classes and per-column footer');
    assert.ok(Math.abs(result.headerRight - result.viewportRight) < 1, 'legacy widths should fill container');

    console.log(JSON.stringify({result: 'PASS', final: result}, null, 2));
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
