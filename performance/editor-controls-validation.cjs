const {chromium} = require('playwright-core');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({
    ...(process.env.CHROME_PATH ? {executablePath: process.env.CHROME_PATH} : {channel: 'chrome'}),
    headless: true,
  });
  const page = await browser.newPage({viewport: {width: 2400, height: 1000}});
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));

  try {
    await page.goto(process.env.GRID_DEMO_URL || 'http://localhost:4300/');
    const grid = page.locator('grid-table').first();
    const editorAnchor = grid.locator('.cdk-column-mensalidade .ngt-grid-edit-wrapper').first();
    await editorAnchor.waitFor();

    const position = await editorAnchor.evaluate(async element => {
      const angular = (window).ng;
      const directive = angular?.getDirectives?.(element)
        ?.find(instance => 'openedInput' in instance && typeof instance.open === 'function');
      if (!directive) throw new Error('Angular debug API did not expose GridEditCellDirective.');

      directive.xPosition = 'end';
      directive.yPosition = 'above';
      directive.openedInput = true;
      directive.ngOnChanges({
        opened: {
          previousValue: false,
          currentValue: true,
          firstChange: false,
          isFirstChange: () => false,
        },
      });
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));

      const panel = document.querySelector('.cdk-overlay-pane.ngt-anchored-editor');
      if (!panel) throw new Error('The anchored editor did not open.');
      const panelRect = panel.getBoundingClientRect();
      const anchorRect = element.getBoundingClientRect();
      return {
        panelLeft: panelRect.left,
        panelRight: panelRect.right,
        panelTop: panelRect.top,
        panelBottom: panelRect.bottom,
        anchorLeft: anchorRect.left,
        anchorRight: anchorRect.right,
        anchorTop: anchorRect.top,
      };
    });

    assert.ok(Math.abs(position.panelRight - position.anchorRight) < 2, `end alignment must align right edges: ${JSON.stringify(position)}`);
    assert.ok(position.panelBottom < position.anchorTop, `above positioning must place the editor above its cell: ${JSON.stringify(position)}`);

    await editorAnchor.evaluate(element => {
      const directive = window.ng.getDirectives(element)
        .find(instance => 'openedInput' in instance && typeof instance.open === 'function');
      directive.openedInput = false;
    });
    await page.locator('.cdk-overlay-pane.ngt-anchored-editor').waitFor({state: 'detached'});
    assert.deepEqual(errors, []);
    console.log(JSON.stringify({result: 'PASS', checks: ['opened input opens/closes editor', 'end alignment', 'above positioning']}, null, 2));
  } finally {
    await browser.close();
  }
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
