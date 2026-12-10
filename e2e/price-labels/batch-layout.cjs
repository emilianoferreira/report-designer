const assert = require('node:assert/strict');
const { chromium, expect } = require('@playwright/test');
const { access, mkdir, readdir, writeFile } = require('node:fs/promises');
const path = require('node:path');
const fixture = require('../stage0/fixtures/price-label.json');

const build = path.resolve(process.argv[2] || 'dist/zureo-report-designer/browser');
const output = path.resolve(process.argv[3] || 'tmp/ui-lotes');
const baseline = process.argv.includes('--baseline');
const origin = 'http://batch-layout.test';
const longName = 'Comprobante de distribución regional con descripción extendida y número de sucursal';
const activeMold = structuredClone(fixture);
activeMold.template_json.label.gapX = 0;
activeMold.template_json.elements = activeMold.template_json.elements.filter(element => element.type !== 'image');
activeMold.template_json.printProfiles = {
  schemaVersion: 1, thermal: { width: 55, height: 33, printableWidth: 54, offsetX: 2, offsetY: 1, media: 'gap' }
};
const molds = Array.from({ length: 100 }, (_, index) => ({
  ...activeMold, id: 'mold-' + index, nombre: longName + ' ' + index,
  version: 1, updated_at: '2026-12-01T12:00:00Z'
}));
const items = ['AX', 'REF-' + 'UR'.repeat(25) + '1', 'SIN-PRECIO'].map((code, index) => ({
  articleId: 'article-' + index, status: 'available',
  article: {
    id: 'article-' + index, code, name: ['Yerba mate', longName, 'Artículo sin precio'][index],
    barcode: '2001234500012', image: null
  },
  price: {
    status: index === 2 ? 'missing' : 'available',
    amount: index === 2 ? null : '150.50', currencyCode: 'UYU', currencySymbol: '$', taxTreatment: 'included'
  }
}));

async function mockApplication(page, requests) {
  let pageTwoFailed = false;
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    const endpoint = url.pathname;
    if (endpoint === '/api/auth/session') return route.fulfill({ json: {
      user: { id: 'editor', email: 'editor@example.test' },
      company_id: fixture.company_id, role: 'editor', csrf_token: 'review',
      companies: [{ id: fixture.company_id, name: 'Empresa de prueba', role: 'editor' }]
    } });
    if (endpoint === '/api/templates') return route.fulfill({ json: molds });
    if (endpoint.startsWith('/api/templates/')) {
      const mold = molds.find(option => endpoint.endsWith('/' + option.id));
      return mold ? route.fulfill({ json: mold }) : route.fulfill({ status: 404 });
    }
    if (endpoint === '/api/label-print/context') return route.fulfill({ json: {
      mode: 'demo', available: true, company: { name: 'Empresa de prueba' }
    } });
    if (endpoint === '/api/label-print/price-lists') {
      const offset = Number(url.searchParams.get('cursor') || 0);
      requests.push(offset);
      if (!baseline && offset === 25 && !pageTwoFailed) {
        pageTwoFailed = true;
        return route.fulfill({ status: 503 });
      }
      return route.fulfill({ json: {
        items: Array.from({ length: 25 }, (_, index) => ({
          id: 'list-' + (offset + index), name: 'Lista de venta por sucursal ' + (offset + index)
        })),
        nextCursor: offset < 75 ? String(offset + 25) : null
      } });
    }
    if (endpoint === '/api/label-print/articles') return route.fulfill({ json: { items, nextCursor: null } });
    if (endpoint === '/api/label-print/resolve') {
      const request = route.request().postDataJSON();
      return route.fulfill({ json: {
        mode: 'demo', priceListId: request.priceListId, resolvedAt: '2026-12-01T12:00:00Z',
        sourceRevision: '1', company: { name: 'Empresa de prueba' },
        items: items.filter(item => request.articleIds.includes(item.articleId))
      } });
    }
    if (endpoint.startsWith('/api/')) return route.fulfill({ status: 404 });
    const file = path.posix.basename(endpoint);
    return route.fulfill({ path: path.join(build, /^[\w.-]+\.(js|css|ico)$/.test(file) ? file : 'index.html') });
  });
}

async function configureBatch(page, requests) {
  const list = page.getByRole('combobox', { name: 'Lista de precios', exact: true });
  if (baseline) {
    for (const count of [26, 51, 76]) {
      await expect(list.locator('option')).toHaveCount(count);
      await page.getByRole('button', { name: 'Más listas', exact: true }).click();
    }
    await list.selectOption('list-99');
    return;
  }
  await list.fill('Lista de venta por sucursal 0');
  const options = page.getByRole('listbox', { name: 'Lista de precios', exact: true });
  await options.getByRole('option', { name: 'Lista de venta por sucursal 0', exact: true }).click();
  await list.fill('Sucursal 99');
  await expect(options.getByRole('option')).toHaveCount(0);
  await page.getByRole('button', { name: 'Cargar más', exact: true }).click();
  await expect(page.getByText('No se pudieron cargar las listas de precios.', { exact: true }).first()).toBeVisible();
  await expect(options.locator('..').getByText('Actual: Lista de venta por sucursal 0')).toBeVisible();
  await page.getByRole('button', { name: 'Reintentar', exact: true }).click();
  for (const cursor of [50, 75]) {
    const next = page.waitForResponse(response => new URL(response.url()).searchParams.get('cursor') === String(cursor));
    await page.getByRole('button', { name: 'Cargar más', exact: true }).click();
    await next;
  }
  await expect(options.getByRole('option', { name: 'Lista de venta por sucursal 99' })).toBeVisible();
  await expect(list).toBeFocused();
  await options.getByRole('option', { name: 'Lista de venta por sucursal 99' }).click();
  await expect(list).toHaveValue('Lista de venta por sucursal 99');
  assert.deepEqual(requests, [0, 25, 25, 50, 75]);

  await list.fill('sin coincidencias');
  await list.press('Escape');
  await expect(list).toHaveValue('Lista de venta por sucursal 99');
  const mold = page.getByRole('combobox', { name: 'Molde guardado' });
  await mold.fill('sucursal 99');
  await expect(page.getByRole('listbox', { name: 'Molde guardado' }).getByRole('option')).toHaveCount(1);
  await mold.press('Escape');
  await expect(mold).toHaveValue(longName + ' 0');
}

async function main() {
  await access(path.join(build, 'index.html'));
  await mkdir(output, { recursive: true });
  assert.equal((await readdir(output)).length, 0, 'Usá un directorio vacío para estas capturas');
  const browser = await chromium.launch({ channel: 'chrome' });
  const measurements = [];
  try {
    for (const [width, height] of [[1366, 768], [1920, 1080], [2560, 1440]]) {
      const page = await browser.newPage({ viewport: { width, height }, locale: 'es-UY', timezoneId: 'America/Montevideo' });
      const requests = [];
      await mockApplication(page, requests);
      await page.goto(origin + '/price-labels/print?templateId=mold-0');
      await configureBatch(page, requests);
      await page.getByRole('combobox', { name: 'Perfil de impresión' }).selectOption('sheet');
      const search = page.getByLabel('Buscar por nombre, código o código de barras');
      await search.fill('art');
      await search.press('Enter');
      const resultButtons = page.getByRole('button', { name: /^Agregar / });
      await expect(resultButtons).toHaveCount(3);
      const widths = await resultButtons.evaluateAll(buttons => buttons.map(button => button.getBoundingClientRect().width));
      await page.screenshot({ path: path.join(output, 'busqueda-' + width + '.png') });
      const first = page.getByRole('button', { name: 'Agregar AX', exact: true });
      await first.press('Enter');
      const added = page.getByRole('button', { name: 'Agregado AX', exact: true });
      await expect(added).toBeFocused();
      const addedWidth = (await added.boundingBox()).width;
      if (!baseline) {
        assert.ok(Math.max(...widths, addedWidth) - Math.min(...widths, addedWidth) <= 1);
        const order = await page.locator('.setup-fields select, .setup-fields input').evaluateAll(controls =>
          controls.map(control => control.labels[0].textContent.trim()));
        assert.deepEqual(order, ['Molde guardado', 'Lista de precios', 'Perfil de impresión']);
      }
      await page.getByRole('button', { name: 'Ir al lote' }).press('Enter');
      await expect(page.getByRole('heading', { name: 'Lote · 1 / 100 etiquetas' })).toBeFocused();
      const quantity = page.getByRole('spinbutton', { name: 'Cantidad de Yerba mate', exact: true });
      await quantity.fill('2');
      await quantity.press('Tab');
      await page.screenshot({ path: path.join(output, 'lote-' + width + '.png') });
      await page.getByRole('button', { name: 'Ir a revisión' }).press('Enter');
      const print = page.getByRole('button', { name: 'Imprimir', exact: true });
      await expect(print).toBeEnabled();
      await expect(page.frameLocator('iframe').locator('.label-cell')).toHaveCount(2);
      await page.screenshot({ path: path.join(output, 'revision-' + width + '.png') });
      const exportHtml = async profile => {
        const download = page.waitForEvent('download');
        await page.getByRole('button', { name: 'Exportar HTML', exact: true }).click();
        await (await download).saveAs(path.join(output, 'salida-' + profile + '-' + width + '.html'));
      };
      await exportHtml('a4');
      const profile = page.getByRole('combobox', { name: 'Perfil de impresión' });
      await profile.selectOption('thermal');
      await expect(page.frameLocator('iframe').locator('.page')).toHaveCount(2);
      await expect(print).toBeEnabled();
      await exportHtml('termica');
      await profile.selectOption('sheet');
      await page.getByRole('button', { name: 'Agregar SIN-PRECIO', exact: true }).press('Enter');
      await expect(page.locator('.blocking-summary')).toContainText('Impresión bloqueada');
      await expect(print).toBeDisabled();
      await page.getByRole('button', { name: 'Ir a revisión' }).press('Enter');
      await page.screenshot({ path: path.join(output, 'bloqueado-' + width + '.png') });
      measurements.push({ width, height, widths, addedWidth, requestedListPages: requests });
      console.log('PASS ' + width + ' × ' + height);
      await page.close();
    }
  } finally {
    await browser.close();
  }
  await writeFile(path.join(output, 'mediciones.json'), JSON.stringify(measurements, null, 2) + '\n');
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
