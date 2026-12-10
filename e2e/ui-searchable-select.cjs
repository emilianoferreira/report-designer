const { chromium, expect } = require('@playwright/test');
const { mkdir } = require('node:fs/promises');
const path = require('node:path');
const reportFixture = require('./stage0/fixtures/report-a4.json');
const labelFixture = require('./stage0/fixtures/price-label.json');

const build = path.resolve(process.argv[2] || 'dist/zureo-report-designer/browser');
const output = path.resolve(process.argv[3] || 'tmp/ui-selector');
const origin = 'http://ui-selector.test';
const report = { ...reportFixture, id: 'report', version: 1, updated_at: '2026-12-01T12:00:00Z' };
const label = { ...labelFixture, id: 'label', version: 1, updated_at: report.updated_at };
const reportField = report.template_json.template.sections.header.elements.find(element => element.type === 'dataField');

async function mockApplication(page) {
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/api/auth/session') return route.fulfill({ json: {
      user: { id: 'editor', email: 'editor@example.test' },
      company_id: report.company_id, role: 'editor', csrf_token: 'review',
      companies: [{ id: report.company_id, name: 'Empresa de prueba', role: 'editor' }]
    } });
    if (url.pathname === '/api/templates') return route.fulfill({ json: [report, label] });
    if (url.pathname === '/api/templates/report') return route.fulfill({ json: report });
    if (url.pathname.startsWith('/api/')) return route.fulfill({ status: 404 });
    const file = path.posix.basename(url.pathname);
    return route.fulfill({ path: path.join(build, /^[\w.-]+\.(js|css|ico)$/.test(file) ? file : 'index.html') });
  });
}

async function withinViewport(panel) {
  await expect(panel).toBeVisible();
  await expect.poll(() => panel.evaluate(element => {
    const bounds = element.getBoundingClientRect();
    const viewport = document.documentElement;
    const fits = bounds.top >= 0 && bounds.left >= 0 &&
      bounds.bottom <= viewport.clientHeight + 1 && bounds.right <= viewport.clientWidth + 1;
    return fits || { top: bounds.top, left: bounds.left, bottom: bounds.bottom, right: bounds.right };
  })).toBe(true);
}

async function checkDisclosure(page, trigger, panel, name, width) {
  await trigger.press('Enter');
  await withinViewport(panel);
  await page.screenshot({ path: path.join(output, name + '-' + width + '.png') });
  await page.keyboard.press('Tab');
  await expect(panel.locator(':focus')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
  await expect(panel).toBeHidden();
  await trigger.press('Enter');
  await expect(panel).toBeVisible();
  await page.mouse.click(2, 2);
  await expect(panel).toBeHidden();
}

async function main() {
  await mkdir(output, { recursive: true });
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    for (const [width, height] of [[1366, 768], [1920, 1080], [2560, 1440]]) {
      const page = await browser.newPage({ viewport: { width, height }, locale: 'es-UY' });
      await mockApplication(page);
      await page.goto(origin + '/templates/labels');
      await checkDisclosure(page, page.locator('.calibration summary'), page.locator('.calibration-options'), 'calibracion', width);
      await page.goto(origin + '/designer/report');
      const elements = page.locator('#report-section-element');
      if (await elements.evaluate(control => control instanceof HTMLSelectElement)) {
        await elements.selectOption(reportField.id);
      } else {
        await elements.fill(reportField.id);
        await elements.press('Enter');
      }
      await page.locator('app-properties-panel').getByRole('button', { name: 'Datos', exact: true }).press('Enter');

      const source = page.getByRole('combobox', { name: 'Origen de datos' });
      const save = page.getByRole('button', { name: 'Guardar', exact: true });
      await expect(source).toHaveValue(reportField.binding.source);
      await source.press('ArrowDown');
      const fields = page.getByRole('listbox', { name: 'Origen de datos' });
      await withinViewport(fields.locator('..'));
      await expect(fields.getByRole('group', { name: 'Empresa', exact: true })).toBeVisible();
      await page.screenshot({ path: path.join(output, 'campos-' + width + '.png') });
      await source.fill('sin-coincidencia');
      await expect(fields.locator('..').getByText('No hay campos que coincidan.')).toBeVisible();
      await expect(page.getByText('Actual: ' + reportField.binding.source)).toBeVisible();
      await source.press('Escape');
      await expect(source).toHaveValue(reportField.binding.source);
      await expect(source).toBeFocused();
      await expect(save).toBeDisabled();
      await source.fill('razon social');
      await expect(fields.getByRole('option', { name: /^Razón Social/ })).toBeVisible();
      await source.fill('invoice.Empresa.Parametros.EFA_Emisor_Nombre');
      await expect(fields.getByRole('option')).toHaveCount(1);
      await source.press('Enter');
      await expect(source).toHaveValue('Razón Social');
      await expect(fields).toBeHidden();
      await expect(save).toBeEnabled();

      const roles = page.getByRole('combobox', { name: 'Agregar rol' });
      await roles.fill('issuer.rut');
      const role = page.getByRole('option', { name: /^RUT del emisor/ });
      await expect(role).toBeVisible();
      await page.screenshot({ path: path.join(output, 'roles-' + width + '.png') });
      await roles.press('Enter');
      await expect(roles).toHaveValue('');
      await roles.fill('issuer.rut');
      await expect(role).toHaveAttribute('aria-disabled', 'true');
      await roles.press('Enter');
      await expect(page.getByRole('button', { name: 'Quitar rol RUT del emisor' })).toHaveCount(1);
      await roles.press('Tab');
      await expect(role).toBeHidden();

      await page.getByRole('button', { name: 'Vista Previa', exact: true }).press('Enter');
      await expect(page.locator('[data-print-preparation] summary')).toContainText('carga finalizada');
      await checkDisclosure(page, page.locator('.output-options summary'), page.locator('.output-menu'), 'exportacion', width);
      console.log('PASS ' + width + ' × ' + height);
      await page.close();
    }
  } finally {
    await browser.close();
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
