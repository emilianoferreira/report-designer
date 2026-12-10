const { chromium, expect } = require('@playwright/test');
const assert = require('node:assert/strict');
const { access, mkdir, readdir, readFile, writeFile } = require('node:fs/promises');
const path = require('node:path');
const reportFixture = require('./stage0/fixtures/report-a4.json');
const labelFixture = require('./stage0/fixtures/price-label.json');

const root = path.resolve(__dirname, '..');
const build = path.resolve(root, process.argv[2] || 'dist/zureo-report-designer/browser');
const output = path.resolve(root, process.argv[3] || 'tmp/ui-baseline');
const verifyCatalogs = process.argv.includes('--verify-catalogs');
const reviewCatalogs = verifyCatalogs || process.argv.includes('--review-catalogs');
const verifyPilot = verifyCatalogs || process.argv.includes('--verify-pilot');
const pilotOnly = reviewCatalogs || verifyPilot || process.argv.includes('--pilot');
const origin = 'http://ui-baseline.test';
const longName = 'Comprobante de distribución regional con descripción extendida y número de sucursal';
const updatedAt = '2026-12-01T12:00:00Z';
const report = {
  ...reportFixture, id: 'report', nombre: longName, version: 1, updated_at: updatedAt,
  descripcion: 'Reporte A4 para comparar la presentación de metadatos con una descripción extensa. Incluye datos ficticios y un desglose de artículos por sucursal.'
};
const labels = Array.from({ length: 100 }, (_, index) => ({
  ...labelFixture, id: 'label-' + index, nombre: longName + ' ' + index, version: 1, updated_at: updatedAt
}));
const molds = [report, ...labels];
const articles = ['AX', 'REF-' + 'UR'.repeat(25) + '1'].map((code, index) => ({
  articleId: 'article-' + index,
  status: 'available',
  article: {
    id: 'article-' + index, code, name: index ? longName : 'Yerba mate',
    barcode: '2001234500012', image: null
  },
  price: {
    status: 'available', amount: '150.50', currencyCode: 'UYU',
    currencySymbol: '$', taxTreatment: 'unknown'
  }
}));

async function mockApplication(page, scenario = {}) {
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();

    const endpoint = url.pathname;
    if (endpoint === '/api/auth/session') {
      return route.fulfill({ json: {
        user: { id: 'test', email: 'prueba@example.test' },
        company_id: report.company_id, role: scenario.role || 'editor', csrf_token: 'test',
        companies: [{ id: report.company_id, name: 'Empresa', role: scenario.role || 'editor' }]
      } });
    }
    if (endpoint === '/api/templates') {
      await scenario.catalogReady;
      return route.fulfill({ json: scenario.empty ? [] : molds.filter(mold => mold.id !== scenario.deleted), status: scenario.unavailable ? 503 : 200 });
    }
    if (endpoint.startsWith('/api/templates/')) {
      const mold = molds.find(item => item.id === endpoint.split('/')[3]);
      if (route.request().method() === 'DELETE' && scenario.deleteResponse) {
        const status = await scenario.deleteResponse;
        if (status === 204) scenario.deleted = mold.id;
        return route.fulfill({ status });
      }
      return mold ? route.fulfill({ json: mold }) : route.fulfill({ status: 404 });
    }
    if (endpoint === '/api/label-print/context') {
      return route.fulfill({ json: { mode: 'demo', available: true, company: { name: 'Prueba' } } });
    }
    if (endpoint === '/api/label-print/price-lists') {
      const offset = Number(url.searchParams.get('cursor') || 0);
      const items = Array.from({ length: 25 }, (_, index) => ({
        id: 'price-' + (offset + index), name: 'Lista de venta por sucursal ' + (offset + index)
      }));
      return route.fulfill({ json: { items, nextCursor: offset < 75 ? String(offset + 25) : null } });
    }
    if (endpoint === '/api/label-print/articles') {
      return route.fulfill({ json: { items: articles, nextCursor: null } });
    }
    if (endpoint.startsWith('/api/')) return route.fulfill({ status: 503 });

    const file = path.posix.basename(endpoint);
    const asset = /^[\w.-]+\.(js|css|ico)$/.test(file) ? file : 'index.html';
    return route.fulfill({ path: path.join(build, asset) });
  });
}

async function measure(page, locator) {
  return page.locator(locator).evaluateAll(elements => elements.map(element => {
    const { x, y, width, height } = element.getBoundingClientRect();
    return { text: element.textContent.trim(), x, y, width, height,
      overflow: element.scrollWidth - element.clientWidth };
  }));
}

async function captureDialog(page, trigger, dialog, initialFocus, name, width) {
  await trigger.press('Enter');
  await expect(dialog).toBeVisible();
  await expect(initialFocus).toBeFocused();
  if (verifyPilot) {
    const controls = dialog.locator('input, select, .form-actions button');
    for (const control of await controls.all()) {
      const box = await control.boundingBox();
      assert.ok(box && Math.abs(box.height - 36) <= 1, await control.evaluate(element => element.outerHTML));
    }
  }
  await page.screenshot({ path: path.join(output, name + '-' + width + '.png') });
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await expect(trigger).toBeFocused();
}

async function capturePilot(browser, measurements) {
  for (const [width, height] of [[1366, 768], [1920, 1080], [2560, 1440]]) {
    const page = await browser.newPage({ viewport: { width, height }, locale: 'es-UY', timezoneId: 'America/Montevideo' });
    const scenario = {};
    await mockApplication(page, scenario);
    const snapshot = { width, height };
    for (const [surface, route, kind] of [
      ['reportes', '/templates', 'reporte'], ['etiquetas', '/templates/labels', 'etiqueta']
    ]) {
      await page.goto(origin + route);
      const firstCard = page.locator('.mold-card').first();
      await expect(firstCard).toBeVisible();
      await page.screenshot({ path: path.join(output, surface + '-' + width + '.png') });
      const headingActions = await measure(page, '.list-header :is(button, a)');
      const iconActions = await measure(page, '.mold-card:first-child .card-action');
      const rowActions = await measure(page, '.mold-card:first-child .card-footer :is(button, a)');
      snapshot[surface] = { headingActions, iconActions, rowActions };

      const confirm = page.getByRole('dialog', { name: 'Eliminar molde' });
      const remove = firstCard.getByRole('button', { name: 'Eliminar ' + kind, exact: true });
      await remove.press('Enter');
      const cancel = confirm.getByRole('button', { name: 'Cancelar' });
      await expect(cancel).toBeFocused();
      await page.keyboard.press('Shift+Tab');
      await expect(confirm.getByRole('button', { name: 'Eliminar', exact: true })).toBeFocused();
      await page.keyboard.press('Tab');
      await expect(cancel).toBeFocused();
      await page.screenshot({ path: path.join(output, 'eliminar-' + surface + '-' + width + '.png') });
      snapshot[surface].confirmActions = await measure(page, '.delete-actions button');
      if (verifyPilot) {
        await expect(confirm).toHaveAccessibleDescription(/Comprobante de distribución regional/);
        for (const action of [...headingActions, ...snapshot[surface].confirmActions]) {
          assert.ok(Math.abs(action.height - 36) <= 1, JSON.stringify(action));
          assert.ok(action.x >= 0 && action.x + action.width <= width + 1, JSON.stringify(action));
        }
        for (const action of iconActions) {
          assert.ok(Math.abs(action.height - 28) <= 1 && Math.abs(action.width - 28) <= 1, JSON.stringify(action));
        }
        for (const action of rowActions) assert.ok(Math.abs(action.height - 32) <= 1, JSON.stringify(action));
      }
      await page.keyboard.press('Escape');
      await expect(confirm).toBeHidden();
      await expect(remove).toBeFocused();
      if (reviewCatalogs && kind === 'etiqueta') {
        await captureDeleteRequest(page, scenario, confirm, remove, width);
      }

      if (kind === 'reporte') {
        const create = page.getByRole('button', { name: '+ Nuevo molde', exact: true });
        const createDialog = page.getByRole('dialog', { name: 'Nuevo molde de impresión' });
        await captureDialog(page, create, createDialog, createDialog.getByLabel('Nombre'), 'nuevo-reporte', width);
        const edit = firstCard.getByRole('button', { name: 'Editar metadatos del reporte' });
        const editDialog = page.getByRole('dialog', { name: 'Editar molde' });
        await captureDialog(page, edit, editDialog, editDialog.getByLabel('Nombre'), 'editar-reporte', width);
      } else {
        await page.locator('.calibration summary').press('Enter');
        await expect(page.getByRole('group', { name: 'Moldes de calibración' }).getByRole('link')).toHaveCount(4);
        await page.screenshot({ path: path.join(output, 'calibracion-' + width + '.png') });
        if (reviewCatalogs) {
          await page.keyboard.press('Escape');
          await captureLabelSetup(page, width);
          await captureCalibration(page, browser, width);
        }
      }
    }
    measurements.pilot.push(snapshot);
    await page.close();
  }

  for (const [name, scenario, selector] of [
    ['lector', { role: 'viewer' }, '.mold-card'],
    ['vacio', { empty: true }, '.empty-state'],
    ['error', { unavailable: true }, '.catalog-state.error'],
    ['carga', {}, '.catalog-state.loading']
  ]) {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, locale: 'es-UY' });
    await mockApplication(page, scenario);
    for (const [surface, route] of [['reportes', '/templates'], ['etiquetas', '/templates/labels']]) {
      if (name === 'carga') {
        const { promise, resolve } = Promise.withResolvers();
        scenario.catalogReady = promise;
        await page.goto(origin + route);
        try {
          await expect(page.locator(selector)).toBeVisible();
          await page.screenshot({ path: path.join(output, surface + '-carga-1366.png') });
        } finally {
          resolve();
        }
        await expect(page.locator('.mold-card').first()).toBeVisible();
        continue;
      }
      await page.goto(origin + route);
      await expect(page.locator(selector).first()).toBeVisible();
      if (scenario.role === 'viewer') {
        await expect(page.locator('.btn-new, .card-menu')).toHaveCount(0);
      }
      await page.screenshot({ path: path.join(output, surface + '-' + name + '-1366.png') });
    }
    await page.close();
  }
}

async function captureDeleteRequest(page, scenario, confirm, remove, width) {
  const { promise, resolve } = Promise.withResolvers();
  scenario.deleteResponse = promise;
  await remove.press('Enter');
  if (verifyCatalogs) {
    await expect(confirm).toHaveJSProperty('open', true);
    await page.locator('.catalog-link[aria-current]').evaluate(link => link.focus());
    await expect(confirm.getByRole('button', { name: 'Cancelar' })).toBeFocused();
  }
  const request = page.waitForRequest(request => request.method() === 'DELETE');
  try {
    await confirm.getByRole('button', { name: 'Eliminar', exact: true }).click();
    await request;
    if (verifyCatalogs) {
      await expect(confirm.getByRole('status')).toHaveText('Eliminando molde…');
      await expect(confirm.getByRole('button', { name: 'Eliminar', exact: true })).toBeDisabled();
      await page.keyboard.press('Escape');
      await expect(confirm).toBeVisible();
    }
    await page.screenshot({ path: path.join(output, 'eliminar-etiqueta-en-curso-' + width + '.png') });
  } finally { resolve(500); }
  await expect(confirm).toBeHidden();
  if (verifyCatalogs) await expect(remove).toBeFocused();
  await expect(page.getByRole('main').getByRole('alert')).toContainText('No se pudo eliminar');

  if (verifyCatalogs) {
    scenario.deleteResponse = Promise.resolve(204);
    await remove.press('Enter');
    await confirm.getByRole('button', { name: 'Eliminar', exact: true }).click();
    const deleted = page.getByRole('article', { name: longName + ' 0', exact: true });
    await expect(deleted).toHaveCount(0);
    await expect(page.locator('.catalog-link[aria-current]')).toBeFocused();
  }
}

async function captureLabelSetup(page, width) {
  await page.getByRole('link', { name: '+ Nuevo molde', exact: true }).press('Enter');
  const name = page.getByRole('textbox', { name: 'Nombre del molde', exact: true });
  await expect(name).toBeFocused();
  await page.screenshot({ path: path.join(output, 'nueva-etiqueta-' + width + '.png') });
  await name.fill('Etiqueta de prueba');
  await page.getByLabel('Tamaño de la etiqueta').selectOption('custom');
  const dimension = page.getByLabel('Ancho (mm)', { exact: true });
  await dimension.fill('220');
  await page.getByRole('button', { name: 'Continuar al editor' }).click();
  const error = page.getByRole('alert');
  await expect(error).toBeVisible();
  await expect(dimension).toBeFocused();
  if (verifyCatalogs) await expect(dimension).toHaveAccessibleDescription(await error.innerText());
  await page.screenshot({ path: path.join(output, 'nueva-etiqueta-error-' + width + '.png') });
}

async function captureCalibration(page, browser, width) {
  const patterns = [
    ['a4-control', 'Calibración A4 · hoja de control', 1, 1, '210 × 297 mm'],
    ['a4-grid', 'Calibración A4 · plancha 4 × 8', 1, 32, '210 × 297 mm'],
    ['thermal-50x30', 'Calibración térmica · 50 × 30 mm', 12, 12, '50 × 30 mm'],
    ['thermal-60x40', 'Calibración térmica · 60 × 40 mm', 12, 12, '60 × 40 mm']
  ];
  for (const [id, name, pages, cells, size] of patterns) {
    await page.goto(origin + '/templates/labels');
    await page.locator('.calibration summary').press('Enter');
    const link = page.getByRole('link', { name, exact: true });
    if (verifyCatalogs) {
      const group = page.getByRole('group', { name: pages === 12 ? 'Rollo térmico' : 'Hoja A4', exact: true });
      await expect(group.getByRole('link', { name, exact: true })).toBeVisible();
    }
    await link.press('Enter');
    const print = page.getByRole('button', { name: 'Imprimir', exact: true });
    await expect(print).toBeEnabled();
    const frame = page.frameLocator('iframe[title="Vista previa de etiquetas"]');
    await expect(frame.locator('.page')).toHaveCount(pages);
    await expect(frame.locator('.label-cell')).toHaveCount(cells);
    if (verifyCatalogs) await expect(print).toHaveAccessibleDescription(new RegExp(size + '.*100 %'));
    await page.screenshot({ path: path.join(output, id + '-' + width + '.png') });
    if (width !== 1366) continue;
    const exported = page.waitForEvent('download');
    await page.getByRole('button', { name: 'Exportar HTML', exact: true }).click();
    const saved = path.join(output, id + '.html');
    await (await exported).saveAs(saved);
    const pdfPage = await browser.newPage();
    try {
      await pdfPage.setContent(await readFile(saved, 'utf8'));
      const pdf = await pdfPage.pdf({ path: path.join(output, id + '.pdf'), preferCSSPageSize: true });
      assert.equal((pdf.toString('latin1').match(/\/Type \/Page\b/g) || []).length, pages);
    } finally { await pdfPage.close(); }
  }
}

async function main() {
  await access(path.join(build, 'index.html'));
  await mkdir(output, { recursive: true });
  if ((await readdir(output)).length) {
    throw new Error('Elegí un directorio vacío para conservar la evidencia anterior: ' + output);
  }
  const browser = await chromium.launch({ channel: 'chrome' });
  const measurements = { chrome: browser.version(), pilot: [], critical: {} };
  try {
    if (pilotOnly) await capturePilot(browser, measurements);
    else await captureAudit(browser, measurements);
  } finally {
    await browser.close();
  }

  await writeFile(path.join(output, 'mediciones.json'), JSON.stringify(measurements, null, 2) + '\n');
  console.log('Línea base registrada en ' + output);
}

async function captureAudit(browser, measurements) {
  for (const [width, height] of [[1366, 768], [1920, 1080], [2560, 1440]]) {
    const page = await browser.newPage({ viewport: { width, height }, locale: 'es-UY' });
    await mockApplication(page);
    for (const [surface, route] of [['reportes', '/templates'], ['etiquetas', '/templates/labels']]) {
      await page.goto(origin + route);
      await expect(page.locator('.mold-card').first()).toBeVisible();
      await page.screenshot({ path: path.join(output, surface + '-' + width + '.png') });
    }
    await page.goto(origin + '/templates');
    await page.getByRole('button', { name: 'Eliminar reporte', exact: true }).click();
    await expect(page.getByRole('button', { name: 'Cancelar', exact: true })).toBeFocused();
    measurements.pilot.push({ width, height, confirmationFocus: 'Cancelar' });
    await page.keyboard.press('Escape');
    await page.close();
  }

  const narrow = await browser.newPage({
    viewport: { width: 853, height: 480 }, deviceScaleFactor: 1.5, locale: 'es-UY'
  });
  await mockApplication(narrow);
  await narrow.goto(origin + '/designer/report');
  await expect(narrow.locator('.designer-header')).toBeVisible();
  measurements.critical.reportHeader = await measure(narrow, '.designer-header, .template-name, .save-btn, .info-btn');
  await narrow.screenshot({ path: path.join(output, 'reporte-853-css.png') });
  await narrow.close();

  const batch = await browser.newPage({ viewport: { width: 1366, height: 768 }, locale: 'es-UY' });
  await mockApplication(batch);
  await batch.goto(origin + '/price-labels/print?templateId=label-0');
  const list = batch.getByRole('combobox', { name: 'Lista de precios', exact: true });
  await expect(list).toBeVisible();
  if (await list.evaluate(control => control instanceof HTMLInputElement)) {
    await list.fill('price-99');
    for (const cursor of [25, 50, 75]) {
      const nextPage = batch.waitForResponse(response => new URL(response.url()).searchParams.get('cursor') === String(cursor));
      await batch.getByRole('button', { name: 'Cargar más', exact: true }).click();
      await nextPage;
    }
    await batch.getByRole('option', { name: 'Lista de venta por sucursal 99', exact: true }).click();
    await expect(list).toHaveValue('Lista de venta por sucursal 99');
  } else {
    for (const count of [26, 51, 76]) {
      await expect(list.locator('option')).toHaveCount(count);
      await batch.getByRole('button', { name: 'Más listas', exact: true }).click();
    }
    await expect(list.locator('option')).toHaveCount(101);
    await list.selectOption('price-99');
  }
  const search = batch.getByLabel('Buscar por nombre, código o código de barras');
  await search.fill('REF');
  await batch.getByRole('button', { name: 'Buscar', exact: true }).click();
  await expect(batch.locator('.search-results li, .search-results tbody tr')).toHaveCount(2);
  measurements.critical.priceLists = { loaded: 100, selected: await list.inputValue() };
  measurements.critical.addButtons = await measure(batch, '.search-results li button');
  await batch.screenshot({ path: path.join(output, 'articulos-1366.png') });
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
