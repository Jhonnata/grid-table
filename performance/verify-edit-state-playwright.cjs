const assert = require('node:assert/strict');
const {chromium} = require('playwright');

(async () => {
  const browser = await chromium.launch({channel: 'chrome', headless: true});
  const results = [];
  try {
    for (const field of ['partner', 'startDate']) {
      const page = await browser.newPage({viewport: {width: 1440, height: 1000}});
      await page.goto('http://localhost:4304/turmas');
      const screen = page.locator('selection-class-formations-page');
      await screen.locator('grid-table').waitFor();
      const mainGrid = screen.locator('grid-table').first();
      assert.equal(await mainGrid.locator('.ngt-toolbar .ngt-search').count(), 1);
      assert.equal(await mainGrid.locator('.ngt-toolbar [aria-label="Recarregar tabela"]').count(), 1);
      await screen.locator('.nifty-flex-open').first().dispatchEvent('click');
      const sub = screen.locator('nifty-grid-sub-table');
      await sub.waitFor();
      const probe = await sub.evaluate(element => (element.dataset.probe = crypto.randomUUID()));
      const originalRows = await screen.evaluate(root => ng.getComponent(root).rows());
      await page.route('**/selection/class-formations/*', async route => {
        if (route.request().method() !== 'PATCH') return route.continue();
        const id = decodeURIComponent(new URL(route.request().url()).pathname.split('/').pop());
        const original = originalRows.find(row => row.id === id);
        const patch = route.request().postDataJSON();
        await route.fulfill({status: 200, contentType: 'application/json', body: JSON.stringify({...original, ...patch, revision: Number(original.revision) + 1})});
      });
      const cell = sub.locator(`.cdk-column-${field}`).nth(1);
      await cell.scrollIntoViewIfNeeded();
      const previousText = (await cell.innerText()).trim();
      await cell.dblclick();
      if (field === 'partner') {
        const editor = page.locator('.grid-person-picker');
        const nextPartner = ['Convênio CT', 'Convênio QB', 'Convênio EM', 'Parceiro PR1']
          .find(name => !previousText.includes(name));
        await editor.getByText(nextPartner, {exact: true}).click();
        await editor.getByRole('button', {name: 'Confirmar'}).click();
      } else {
        const today = new Intl.DateTimeFormat('pt-BR').format(new Date());
        const action = previousText.includes(today) ? 'Limpar' : 'Hoje';
        await page.locator('.grid-date-editor-modal').getByRole('button', {name: action}).click();
      }
      await sub.locator('.ngt-sub-row[data-edited="true"]').waitFor();
      const beforeSave = await sub.evaluate(element => {
        const component = ng.getComponent(element);
        return {
          editedRowIds: component.dataSource.store.editedRowIds(),
          editedRows: element.querySelectorAll('.ngt-sub-row[data-edited="true"]').length,
        };
      });
      assert.equal(beforeSave.editedRows, 1);
      assert.equal(beforeSave.editedRowIds.length, 1);
      await screen.getByRole('button', {name: /Salvar alterações/}).click();
      await page.waitForTimeout(500);
      const result = await screen.evaluate((root, {field, probe}) => {
        const component = ng.getComponent(root);
        const grid = ng.getComponent(root.querySelector('grid-table'));
        const group = component.groups()[0];
        const currentSub = root.querySelector('nifty-grid-sub-table');
        const subComponent = currentSub && ng.getComponent(currentSub);
        const editedRow = currentSub?.querySelector('.ngt-sub-row[data-edited="true"]');
        return {
          field,
          groupOpen: group.open,
          storeOpen: grid.dataSource.data.find(row => row.id === group.id)?.open,
          detailOpen: root.querySelector('.ngt-detail-row')?.classList.contains('ngt-detail-row--open'),
          sameSubElement: currentSub?.dataset.probe === probe,
          editedMarker: !!editedRow?.querySelector('.ngt-row-edited-indicator'),
          editedRowIds: subComponent?.dataSource?.store?.editedRowIds?.() ?? [],
        };
      }, {field, probe});
      assert.deepEqual({...result, editedRowIds: undefined}, {field, groupOpen: true, storeOpen: true, detailOpen: true, sameSubElement: true, editedMarker: true, editedRowIds: undefined});
      assert.deepEqual(result.editedRowIds, beforeSave.editedRowIds);
      results.push(result);
      await page.close();
    }
    console.log(JSON.stringify({result: 'PASS', cases: results}, null, 2));
  } finally {
    await browser.close();
  }
})().catch(error => {console.error(error); process.exitCode = 1;});
