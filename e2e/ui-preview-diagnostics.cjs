const assert = require('node:assert/strict');
const { access, mkdir, readdir, readFile, writeFile } = require('node:fs/promises');
const path = require('node:path');
const { chromium, expect } = require('@playwright/test');
const reportFixture = require('./stage0/fixtures/report-a4.json');
const ticketFixture = require('./stage0/fixtures/report-ticket-80.json');
const labelFixture = require('./stage0/fixtures/price-label.json');

const build = path.resolve(process.argv[2] || 'dist/zureo-report-designer/browser');
const output = path.resolve(process.argv[3] || 'tmp/ui-vistas-previas');
const baseline = process.argv.includes('--baseline');
const origin = 'http://preview-layout.test';

async function mock(page) {
  const rows = [
    { ...structuredClone(reportFixture), id: 'report', version: 1 },
    { ...structuredClone(ticketFixture), id: 'ticket', version: 1 },
    { ...structuredClone(labelFixture), id: 'label', version: 1 }
  ];
  rows[2].template_json.printProfiles = {
    schemaVersion: 1, thermal: { width: 50, height: 30, printableWidth: 50, offsetX: 0, offsetY: 0, media: 'gap' }
  };
  await page.route('**/*', route => {
    const request = route.request();
    const { origin: host, pathname } = new URL(request.url());
    if (host !== origin) return route.abort();
    if (pathname === '/api/auth/session') return route.fulfill({ json: {
      user: { id: 'test', email: 'prueba@example.test' }, company_id: reportFixture.company_id,
      role: 'editor', csrf_token: 'test', expires_at: '2099-01-01T00:00:00Z',
      companies: [{ id: reportFixture.company_id, name: 'Empresa de prueba', role: 'editor' }]
    } });
    if (pathname === '/api/templates' && request.method() === 'POST') {
      const recipe = { ...structuredClone(reportFixture), ...request.postDataJSON(), id: 'recipe', version: 1 };
      rows.push(recipe);
      return route.fulfill({ status: 201, json: recipe });
    }
    if (pathname === '/api/templates') return route.fulfill({ json: rows });
    if (pathname.startsWith('/api/templates/')) {
      const row = rows.find(row => row.id === pathname.split('/')[3]);
      return route.fulfill(row ? { json: row } : { status: 404 });
    }
    if (pathname === '/api/fiscal/validation') return route.fulfill({ status: 503, json: {} });
    if (pathname.startsWith('/api/')) return route.fulfill({ status: 404, json: {} });
    const asset = path.posix.basename(pathname);
    return route.fulfill({ path: path.join(build, /^[\w.-]+\.(js|css|ico|png|svg)$/.test(asset) ? asset : 'index.html') });
  });
  return () => rows.find(row => row.id === 'recipe');
}

const button = (page, name) => page.getByRole('button', { name, exact: true });

async function measure(preview, width) {
  const toolbar = preview.locator('.preview-toolbar');
  const result = await toolbar.evaluate((el, vw) => ({
    overflow: Math.max(0, el.scrollWidth - el.clientWidth),
    controlHeights: [...new Set([...el.querySelectorAll('button, select, input, summary')]
      .map(control => control.getBoundingClientRect().height).filter(Boolean))],
    clipped: [...el.querySelectorAll('button, select, input, summary')].filter(control => {
      const box = control.getBoundingClientRect();
      return box.width && (box.left < 0 || box.right > vw + 1);
    }).map(control => control.textContent.trim())
  }), width);
  if (!baseline) {
    assert.equal(result.overflow, 0);
    assert.deepEqual(result.clipped, []);
    assert.ok(result.controlHeights.every(height => height >= 28));
  }
  return result;
}

async function reportPreview(page, id) {
  await page.goto(origin + '/designer/' + id);
  await button(page, 'Vista Previa').click();
  return page.locator('app-preview');
}

async function labelPreview(page) {
  await page.goto(origin + '/price-labels/label/edit');
  await button(page, 'Vista previa').click();
  const preview = page.locator('app-price-label-preview');
  await expect(button(preview, 'Imprimir')).toBeEnabled();
  return preview;
}

async function exportOutput(preview, name, control, browser) {
  const pending = preview.page().waitForEvent('download');
  await control.click();
  const download = await pending;
  const htmlPath = path.join(output, name + '.html');
  await download.saveAs(htmlPath);
  const html = await readFile(htmlPath, 'utf8');
  assert.match(html, /<html/i);
  const paper = await browser.newPage();
  try {
    await paper.setContent(html);
    await paper.evaluate(() => document.fonts.ready);
    await paper.pdf({ path: path.join(output, name + '.pdf'), preferCSSPageSize: true });
  } finally { await paper.close(); }
}

async function exportReport(preview, name, browser) {
  await preview.locator('.output-options summary').click();
  const html = preview.getByTitle('Descargar HTML con datos resueltos', { exact: true });
  await expect(html).toBeEnabled();
  await exportOutput(preview, name, html, browser);
  await preview.page().keyboard.press('Escape');
}

async function diagnoseReport(page, getRecipe, shot) {
  await page.goto(origin + '/templates');
  await button(page, '+ Nuevo molde').click();
  await page.locator('#report-start').selectOption('dgi-a4');
  await page.getByRole('textbox', { name: 'Nombre', exact: true }).fill('e-Factura de prueba');
  await button(page, 'Crear molde').click();
  const header = page.getByRole('button', { name: /^DGI ·/ });
  await header.press('Enter');
  const panel = page.locator('app-design-validation');
  const heading = panel.getByRole('heading', { name: 'Control normativo DGI' });
  await expect(heading).toBeFocused();
  await expect(panel).toContainText('Sin fallos que bloqueen', { timeout: 15000 });
  await expect(panel.locator('.counts li')).toHaveCount(4);
  await shot('dgi-evaluado');

  const qr = getRecipe().template_json.template.sections.footer.elements.find(el => el.type === 'qrCode');
  await page.locator('[data-element-id="' + qr.id + '"]').click();
  await page.keyboard.press('Delete');
  await expect(panel.locator('[data-print-blockers]')).toContainText('QR-01');
  await expect(header).toContainText('incumplimiento');
  await heading.focus();
  await heading.scrollIntoViewIfNeeded();
  await shot('dgi-incumplimiento');
  await button(page, 'Ocultar panel izquierdo').click();
  await expect(panel).toBeHidden();
  await expect(header).toContainText('incumplimiento');
  await shot('dgi-plegado');
  await button(page, 'Vista Previa').click();
  const summary = page.locator('.print-validation > summary');
  await expect(summary).toContainText('Impresión bloqueada (1)');
  await summary.press('Enter');
  await expect(page.locator('app-preview [data-print-blockers]')).toContainText('QR-01');
  await shot('reportes-bloqueo');
}

async function compareViewport(browser, width, height) {
  const page = await browser.newPage({ viewport: { width, height }, locale: 'es-UY' });
  const getRecipe = await mock(page);
  const shot = name => page.screenshot({ path: path.join(output, name + '-' + width + '.png') });
  try {
    const report = await reportPreview(page, 'report');
    await expect(report.locator('#report-output-summary')).toContainText(/\d+ páginas?/);
    const reportMetrics = await measure(report, width);
    await shot('reportes-vista-previa');
    if (width === 1366) {
      await exportReport(report, 'reporte-a4', browser);
      await exportReport(await reportPreview(page, 'ticket'), 'reporte-ticket', browser);
    }
    await diagnoseReport(page, getRecipe, shot);

    const label = await labelPreview(page);
    const labelMetrics = await measure(label, width);
    await shot('etiquetas-hoja');
    const exportLabel = name => exportOutput(label, name, button(label, 'Exportar HTML'), browser);
    if (width === 1366) await exportLabel('etiqueta-a4');
    await label.getByLabel('Perfil de impresión').selectOption('thermal');
    await expect(button(label, 'Imprimir')).toBeEnabled();
    await expect(label.getByRole('navigation')).toContainText('de 4');
    await shot('etiquetas-termica');
    if (width === 1366) await exportLabel('etiqueta-termica');

    await page.getByLabel('Datos ficticios de diseño').selectOption({ label: 'Código ausente' });
    await expect(button(label, 'Imprimir')).toBeDisabled();
    const diagnostics = label.locator('.editor-diagnostics');
    await expect(diagnostics).toBeVisible();
    if (!baseline) {
      const summary = diagnostics.locator('summary');
      await expect(summary).toContainText('Impresión bloqueada');
      await expect(diagnostics).toHaveAttribute('open', '');
      await summary.press('Enter');
      await expect(diagnostics).not.toHaveAttribute('open', '');
      await summary.press('Enter');
      await expect(diagnostics).toHaveAttribute('open', '');
    }
    await shot('etiquetas-diagnostico');
    await diagnostics.getByRole('button', { name: /^Volver a/ }).first().click();
    await expect(label).toBeHidden();
    return { width, height, report: reportMetrics, label: labelMetrics };
  } finally { await page.close(); }
}

async function main() {
  await access(path.join(build, 'index.html'));
  await mkdir(output, { recursive: true });
  assert.equal((await readdir(output)).length, 0, 'Usá un directorio vacío para conservar las capturas originales');
  const browser = await chromium.launch({ channel: 'chrome' });
  const measurements = [];
  try {
    for (const [width, height] of [[1366, 768], [1920, 1080], [2560, 1440]]) {
      measurements.push(await compareViewport(browser, width, height));
      console.log('PASS ' + width + ' × ' + height);
    }
  } finally { await browser.close(); }
  await writeFile(path.join(output, 'mediciones.json'), JSON.stringify(measurements, null, 2) + '\n');
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
