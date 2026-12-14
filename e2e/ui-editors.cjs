const assert = require('node:assert/strict');
const { chromium, expect } = require('@playwright/test');
const { access, mkdir, readdir, writeFile } = require('node:fs/promises');
const path = require('node:path');
const reportFixture = require('./stage0/fixtures/report-a4.json');
const labelFixture = require('./stage0/fixtures/price-label.json');

const build = path.resolve(process.argv[2] || 'dist/zureo-report-designer/browser');
const output = path.resolve(process.argv[3] || 'tmp/ui-editores');
const baseline = process.argv.includes('--baseline');
const origin = 'http://editors-layout.test';
const longName = 'Comprobante de distribución regional con descripción extendida y número de sucursal';
const report = { ...structuredClone(reportFixture), id: 'report', nombre: longName, version: 1 };
const label = { ...structuredClone(labelFixture), id: 'label', nombre: longName, version: 1 };
const header = report.template_json.template.sections.header;
const first = header.elements.find(element => element.type === 'text');
const second = header.elements.find(element => element.type === 'dataField');
first.position = { x: 3, y: 5 };
first.size = { width: 29, height: 6 };
second.position = { x: 41, y: 5 };
second.size = { width: 44, height: 9 };
header.elements = [first, second];
const labelElement = label.template_json.elements.find(element => element.type === 'text');

async function mock(page, rows = { report: structuredClone(report), label: structuredClone(label) }) {
  let pendingSave;
  await page.route('**/*', async route => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== origin) return route.abort();
    const endpoint = url.pathname;
    if (endpoint === '/api/auth/session') return route.fulfill({ json: {
      user: { id: 'test', email: 'prueba@example.test' },
      company_id: label.company_id, role: 'editor', csrf_token: 'test',
      companies: [{ id: label.company_id, name: 'Empresa de prueba', role: 'editor' }]
    } });
    if (endpoint === '/api/templates') return route.fulfill({ json: Object.values(rows) });
    if (endpoint.startsWith('/api/templates/')) {
      const id = endpoint.split('/')[3];
      if (!rows[id]) return route.fulfill({ status: 404 });
      if (request.method() === 'PUT') {
        await new Promise(resolve => { pendingSave = resolve; });
        rows[id] = { ...rows[id], ...request.postDataJSON(), version: 2 };
      }
      return route.fulfill({ json: rows[id] });
    }
    if (endpoint.startsWith('/api/')) return route.fulfill({ status: 404 });
    const file = path.posix.basename(endpoint);
    return route.fulfill({ path: path.join(build, /^[\w.-]+\.(js|css|ico)$/.test(file) ? file : 'index.html') });
  });
  return () => pendingSave?.();
}

async function pick(page, id, element) {
  const picker = page.locator('#' + id);
  if (baseline) {
    await picker.selectOption(element.id);
  } else {
    await picker.fill(element.id);
    await picker.press('Enter');
    await expect(picker).toHaveValue(element.name);
  }
}

async function headerMetrics(page, width) {
  const container = page.locator('.designer-header');
  await expect(container).toBeVisible();
  return container.evaluate((header, viewportWidth) => {
    const actions = [...header.querySelectorAll('button, summary')].filter(control => control.getBoundingClientRect().width);
    return {
      overflow: Math.max(0, header.scrollWidth - header.clientWidth),
      clipped: actions.filter(control => {
        const box = control.getBoundingClientRect();
        return box.left < 0 || box.right > viewportWidth + 1;
      }).map(control => control.textContent.trim()),
      height: header.getBoundingClientRect().height
    };
  }, width);
}

async function editor(page, kind, width, releaseSave) {
  const isReport = kind === 'reportes';
  await page.goto(origin + (isReport ? '/designer/report' : '/price-labels/label/edit'));
  const metrics = await headerMetrics(page, width);
  const shot = name => page.screenshot({ path: path.join(output, name + '-' + kind + '-' + width + '.png') });
  if (!baseline) {
    assert.ok(metrics.overflow <= 1);
    assert.deepEqual(metrics.clipped, []);
    const toolbar = page.locator('.canvas-toolbar');
    for (const name of ['Deshacer', 'Rehacer', 'Alejar', 'Acercar']) {
      const box = await toolbar.getByRole('button', { name, exact: true }).boundingBox();
      assert.deepEqual([box.width, box.height], [28, 28]);
    }
  }
  await shot('cabecera');
  if (width === 853) return metrics;

  const element = isReport ? first : labelElement;
  await pick(page, isReport ? 'report-section-element' : 'label-element-picker', element);
  const inspector = page.locator(isReport ? 'app-properties-panel' : 'app-price-label-properties');
  const name = isReport ? inspector.locator('#report-element-name') : inspector.getByRole('textbox', { name: 'Nombre', exact: true });
  await expect(name).toHaveValue(element.name);
  await shot('inspector');
  const collapse = baseline && isReport ? page.locator('.panel-right .panel-toggle') :
    page.getByRole('button', { name: 'Ocultar propiedades', exact: true });
  await collapse.click();
  const expand = baseline && isReport ? collapse : page.getByRole('button', { name: 'Mostrar propiedades', exact: true });
  if (!baseline) {
    await expect(expand).toBeFocused();
    await expect(expand).toHaveAttribute('aria-expanded', 'false');
  }
  await expect(name).toBeHidden();
  await shot('plegado');
  await expand.click();
  await expect(name).toHaveValue(element.name);

  const save = page.getByRole('button', { name: 'Guardar', exact: true });
  await name.fill('Nombre editado');
  await name.press('Tab');
  await expect(save).toBeEnabled();
  const before = await save.boundingBox();
  const request = page.waitForRequest(request => request.method() === 'PUT' && request.url().includes('/api/templates/'));
  await save.click();
  await request;
  const saving = page.getByRole('button', { name: 'Guardando…', exact: true });
  await expect(saving).toBeVisible();
  const busy = await saving.boundingBox();
  if (!baseline) assert.ok(Math.abs(before.width - busy.width) <= 1, JSON.stringify({ before, busy }));
  await shot('guardando');
  releaseSave();
  await expect(saving).toBeHidden();
  return { ...metrics, save: [before.width, before.height], saving: [busy.width, busy.height] };
}

async function multiSelection(page) {
  await mock(page);
  await page.goto(origin + '/designer/report');
  await expect(page.locator('[data-surface-inspection]')).toBeVisible();
  const elements = page.locator('.element-wrapper');
  await elements.nth(0).click();
  await elements.nth(1).click({ modifiers: ['Shift'] });
  await expect(page.getByText('2 elementos', { exact: true })).toBeVisible();
  const width = page.getByRole('spinbutton', { name: 'Ancho (mm)', exact: true });
  const height = page.getByRole('spinbutton', { name: 'Alto (mm)', exact: true });
  const save = page.getByRole('button', { name: 'Guardar', exact: true });
  await expect(width).toHaveAccessibleDescription(/Varios valores/);
  await expect(height).toHaveAccessibleDescription(/Varios valores/);
  await width.focus();
  await page.keyboard.press('Tab');
  await expect(save).toBeDisabled();
  await width.fill('33.5');
  await width.press('Tab');
  await expect(save).toBeEnabled();
  await expect(width).toHaveValue('33.5');
  await expect(height).toHaveAccessibleDescription(/Varios valores/);
}

async function searchLargeMolds(page) {
  const rows = { report: structuredClone(report), label: structuredClone(label) };
  const elements = (source, prefix) => Array.from({ length: 60 }, (_, index) => ({
    ...structuredClone(source), id: prefix + '-' + index, name: 'Texto repetido'
  }));
  rows.report.template_json.template.sections.header.elements = elements(first, 'report-text');
  rows.label.template_json.elements = elements(labelElement, 'label-text');
  await mock(page, rows);
  for (const [route, picker, label] of [
    ['/designer/report', '#report-section-element', 'Elementos'],
    ['/price-labels/label/edit', '#label-element-picker', 'Elemento del molde']
  ]) {
    await page.goto(origin + route);
    const control = page.locator(picker);
    await control.fill('Texto repetido');
    const options = page.getByRole('listbox', { name: label, exact: true });
    await expect(options.getByRole('option')).toHaveCount(60);
    await control.fill('Elemento 60');
    await expect(options.getByRole('option')).toHaveCount(1);
    await control.press('Enter');
    await expect(control).toHaveValue('Texto repetido');
  }
}

async function main() {
  await access(path.join(build, 'index.html'));
  await mkdir(output, { recursive: true });
  assert.equal((await readdir(output)).length, 0, 'Usá un directorio vacío para conservar las capturas originales');
  const browser = await chromium.launch({ channel: 'chrome' });
  const measurements = [];
  try {
    for (const [width, height] of [[1366, 768], [1920, 1080], [2560, 1440], [853, 480]]) {
      for (const kind of ['reportes', 'etiquetas']) {
        const page = await browser.newPage({ viewport: { width, height }, locale: 'es-UY', deviceScaleFactor: width === 853 ? 1.5 : 1 });
        const releaseSave = await mock(page);
        measurements.push({ kind, width, height, ...await editor(page, kind, width, releaseSave) });
        await page.close();
      }
      console.log('PASS ' + width + ' × ' + height);
    }
    if (!baseline) {
      const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
      await multiSelection(page);
      await page.close();
      const large = await browser.newPage({ viewport: { width: 1366, height: 768 } });
      await searchLargeMolds(large);
      await large.close();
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
