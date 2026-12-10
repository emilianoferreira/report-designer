// Local compiled app + mocked HTTP boundary; never connects to a real backend.
const { chromium, expect } = require('@playwright/test');
const fs = require('node:fs');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('dialog', dialog => dialog.accept());
    let row = { ...JSON.parse(fs.readFileSync('e2e/stage0/fixtures/report-a4.json', 'utf8')), id: 'fiscal-review', version: 1 };
    const original = structuredClone(row.template_json.template);
    let saves = 0;
    let adviceRequests = 0;
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.hostname !== 'review.test') return route.abort();
      const filename = url.pathname.split('/').pop();
      const asset = /^[a-zA-Z0-9._-]+\.(js|css|ico|png|svg)$/.test(filename) ? filename : 'index.html';
      const contentType = asset.endsWith('.js') ? 'application/javascript' : asset.endsWith('.css') ? 'text/css' : 'text/html';
      return route.fulfill({ body: fs.readFileSync(`dist/zureo-report-designer/browser/${asset}`), contentType });
    });
    await page.route('**/api/**', async route => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/api/auth/session') return route.fulfill({ json: {
        user: { id: 'review', email: 'review@example.test' }, company_id: row.company_id,
        role: 'editor', csrf_token: 'review-token', expires_at: '2099-01-01T00:00:00Z',
        companies: [{ id: row.company_id, name: 'Review', role: 'editor' }]
      } });
      if (path === '/api/templates' && route.request().method() === 'GET') return route.fulfill({ json: [row] });
      if (path === '/api/fiscal/advice') {
        if (route.request().method() === 'GET') return route.fulfill({ json: { ruleIds: ['QR-02'] } });
        assert.deepEqual(route.request().postDataJSON(), { ruleId: 'QR-02', status: 'fail' });
        assert.equal(route.request().headers()['x-csrf-token'], 'review-token');
        adviceRequests++;
        if (adviceRequests === 1) return route.fulfill({ status: 503, json: {} });
        return route.fulfill({ json: { explanation: 'Revisá la medida del símbolo y su margen.' } });
      }
      if (path === `/api/templates/${row.id}/design` && route.request().method() === 'PUT') {
        saves++;
        assert.equal(route.request().headers()['if-match'], JSON.stringify(String(row.version)));
        row = { ...row, ...route.request().postDataJSON(), version: row.version + 1 };
        return route.fulfill({ json: row });
      }
      return route.fulfill({ status: 404, json: { message: 'Unexpected review request' } });
    });

    await page.goto('http://review.test/designer/fiscal-review');
    await page.locator('app-design-canvas').waitFor();
    const save = page.getByRole('button', { name: 'Guardar', exact: true });
    await expect(save).toBeDisabled();
    await page.getByRole('button', { name: 'Perfil fiscal', exact: true }).click();
    await expect(page.getByText('Este molde no tiene un perfil fiscal declarado.', { exact: false })).toBeVisible();
    await expect(save).toBeDisabled();
    await page.getByRole('button', { name: 'Vista Previa', exact: true }).click();
    await page.getByRole('button', { name: 'HTML', exact: true }).click();
    const raw = page.locator('pre.raw-block');
    await expect(raw).toContainText('<html');
    const beforeHtml = await raw.textContent();

    await page.getByRole('button', { name: 'Perfil fiscal', exact: true }).click();
    await page.getByRole('button', { name: 'Configurar perfil fiscal', exact: true }).click();
    await page.getByLabel('Tipo CFE', { exact: true }).selectOption({ label: '111 — e-Factura' });
    await page.getByLabel('Régimen del emisor', { exact: true }).selectOption({ label: 'IVA mínimo' });
    await page.getByLabel('Soporte de impresión').selectOption({ label: 'Hoja' });
    await expect(save).toBeEnabled();
    await page.getByRole('button', { name: 'Deshacer', exact: true }).click();
    await page.getByRole('button', { name: 'Rehacer', exact: true }).click();
    await expect(page.getByLabel('Soporte de impresión')).toHaveValue('sheet');
    fs.mkdirSync('tmp', { recursive: true });
    await page.screenshot({ path: 'tmp/fiscal-profile.png' });

    await page.getByRole('button', { name: 'Diseño', exact: true }).click();
    // The historical fixture includes overlapping hit surfaces; select its field
    // through the same DOM mouse handler without moving or modifying the layout.
    const binding = page.locator('.binding-tag').filter({ hasText: /^company\.Nombre$/ });
    await binding.dispatchEvent('mousedown', { button: 0 });
    await binding.dispatchEvent('mouseup', { button: 0 });
    await page.locator('app-properties-panel').getByRole('button', { name: 'Datos', exact: true }).click();
    const roles = page.locator('app-fiscal-roles');
    const addRole = roles.getByRole('combobox', { name: 'Agregar rol' });
    await expect(roles).toContainText('Sin roles asignados');
    await roles.getByRole('button', { name: 'Asignar sugerencia' }).click();
    await expect(roles.locator('.assigned')).toHaveCount(1);
    await addRole.fill('issuer.rut');
    await addRole.press('Enter');
    await expect(roles.locator('.assigned')).toHaveCount(2);
    await roles.getByRole('button', { name: 'Quitar rol RUT del emisor' }).click();
    await addRole.fill('issuer.rut');
    await addRole.press('Enter');
    await expect(roles.locator('.assigned')).toHaveCount(2);
    await save.click();
    await expect(save).toBeDisabled();
    assert.equal(saves, 1);
    const persisted = row.template_json.template;
    assert.equal(persisted.compliance.cfeType, 111);
    assert.equal(persisted.compliance.issuerRegime, 'vat-minimum');
    assert.equal(persisted.compliance.medium, 'sheet');
    assert.equal(persisted.fiscal, undefined);
    assert.deepEqual(persisted.futureExtension, original.futureExtension);
    const field = persisted.sections.header.elements.find(e => e.type === 'dataField');
    assert.deepEqual(field.fiscalRoles, ['issuer.name', 'issuer.rut']);
    const layout = structuredClone(persisted);
    delete layout.compliance;
    for (const section of Object.values(layout.sections)) for (const element of section.elements) delete element.fiscalRoles;
    assert.deepEqual(layout, original);

    await page.reload();
    await page.locator('app-design-canvas').waitFor();
    await expect(save).toBeDisabled();
    await page.getByRole('button', { name: 'Análisis fiscal', exact: true }).click();
    const results = page.locator('app-static-fiscal-results');
    await expect(results).toContainText('Cobertura incompleta');
    await results.getByLabel('Filtrar resultados').selectOption('pass');
    await expect(results).toContainText('PAP-01');
    await expect(results).not.toContainText('QR-02');
    await results.getByLabel('Filtrar resultados').selectOption('pending');
    await expect(results).toContainText('QR-02');
    await expect(results).toContainText('CON-05.11');
    await expect(results).toContainText('REF-03.08');
    await expect(save).toBeDisabled();
    await page.getByRole('button', { name: 'Perfil fiscal', exact: true }).click();
    await expect(page.getByLabel('Régimen del emisor').locator('option:checked')).toHaveText('IVA mínimo');
    await page.getByRole('button', { name: 'Vista Previa', exact: true }).click();
    await page.getByRole('button', { name: 'HTML', exact: true }).click();
    await expect(raw).toContainText('<html');
    assert.equal(await raw.textContent(), beforeHtml);
    await page.locator('.fiscal-context summary').click();
    await expect(page.locator('.fiscal-context')).toContainText('no es un CFE');
    await expect(page.getByRole('button', { name: 'Imprimir prueba', exact: true })).toBeEnabled();
    await page.getByRole('button', { name: 'Render', exact: true }).click();
    const frame = page.frameLocator('iframe:not([aria-hidden="true"])');
    await expect(frame.locator('[data-render-element]').first()).toBeAttached();
    await expect(frame.locator('[data-render-source="invoiceLines.0"]')).toBeAttached();
    await expect(frame.locator('.element-rectangle')).toHaveCSS('position', 'absolute');
    await expect(page.locator('[data-print-preparation] > summary')).toContainText('carga finalizada', { timeout: 10000 });
    // Small single-sheet fixture isolates QR checks from pagination and unrelated artwork.
    const qr = structuredClone(original.sections.header.elements.find(element => element.type === 'qrCode'));
    qr.position = { x: 6, y: 6 };
    qr.size = { width: 20, height: 20 };
    qr.dataBinding = 'fiscal.qrPayload';
    const check = structuredClone(persisted);
    Object.assign(check.sections.header, { height: 55, elements: [qr] });
    Object.assign(check.sections.detail, { height: 20, elements: [] });
    Object.assign(check.sections.footer, { height: 0, elements: [] });
    row.template_json.template = check;
    const openFiscalPreview = async (expectQr = true) => {
      await page.reload();
      await page.getByRole('button', { name: 'Vista Previa', exact: true }).click();
      await page.getByLabel('Escenario de impresión', { exact: true }).selectOption('fiscal-single');
      await expect(frame.locator('svg[data-qr-modules]')).toHaveCount(expectQr ? 1 : 0);
      await expect(page.getByText('Validación de impresión', { exact: false })).toBeVisible();
      await page.evaluate(() => {
        window.printCalls = 0;
        document.querySelector('iframe:not([aria-hidden="true"])').contentWindow.print = () => { window.printCalls++; };
      });
    };
    await openFiscalPreview();
    const print = page.getByRole('button', { name: 'Imprimir prueba', exact: true });
    await print.click();
    await expect(page.getByRole('alert')).toContainText('QR-02');
    assert.equal(await page.evaluate(() => window.printCalls), 0);
    assert.equal(adviceRequests, 0);
    await page.getByText('Validación de impresión', { exact: false }).click();
    const explain = page.getByRole('button', { name: 'Explicar con IA', exact: true });
    await explain.click();
    await expect(page.getByText('La explicación no está disponible ahora.', { exact: false })).toBeVisible();
    await explain.click();
    await expect(page.getByText('Revisá la medida del símbolo y su margen.')).toBeVisible();
    await print.click();
    await expect(page.getByRole('alert')).toContainText('QR-02');
    assert.equal(await page.evaluate(() => window.printCalls), 0);
    qr.size = { width: 28, height: 28 };
    qr.visibility = { type: 'conditional', expression: 'invoiceLines.length === 1' };
    await openFiscalPreview();
    await print.click();
    await expect.poll(() => page.evaluate(() => window.printCalls)).toBe(1);
    await expect(print).toBeEnabled();
    // Change the input and click print before the next iframe injection finishes.
    await page.evaluate(() => {
      window.printCalls = 0;
      const buttons = Array.from(document.querySelectorAll('app-preview button'));
      const scenario = document.querySelector('#report-print-scenario');
      scenario.value = 'fiscal-multi';
      scenario.dispatchEvent(new Event('change', { bubbles: true }));
      buttons.find(button => button.textContent.trim() === 'Imprimir prueba').click();
    });
    await expect(page.getByRole('alert')).toContainText('QR-01');
    assert.equal(await page.evaluate(() => window.printCalls), 0);

    qr.visibility = { type: 'always' };
    check.sections.header.elements = [];
    const footerText = structuredClone(original.sections.header.elements.find(element => element.type === 'text'));
    footerText.content = 'Cierre exclusivo';
    footerText.position = { x: 50, y: 6 };
    Object.assign(check.sections.footer, { height: 40, elements: [qr, footerText] });
    check.sections.detail.maxRowsPerPage = 2;
    await openFiscalPreview();
    await page.getByLabel('Escenario de impresión', { exact: true }).selectOption('fiscal-multi');
    const sheets = frame.locator('[data-render-page]');
    await expect(sheets).toHaveCount(3);
    await expect(frame.locator('[data-render-page-label]')).toHaveText(['Página 1 de 3', 'Página 2 de 3', 'Página 3 de 3']);
    await expect(frame.locator('svg[data-qr-modules]')).toHaveCount(3);
    await expect(frame.locator('[data-render-source]')).toHaveCount(5);
    await expect(sheets.nth(2)).toContainText('Cierre exclusivo');
    await expect(frame.getByText('Cierre exclusivo')).toHaveCount(1);
    const printedHtml = await page.evaluate(() => document.querySelector('iframe:not([aria-hidden="true"])').contentDocument.documentElement.outerHTML);
    const pdfPage = await browser.newPage();
    await pdfPage.setContent(printedHtml);
    const pdf = await pdfPage.pdf({ preferCSSPageSize: true });
    assert.equal((pdf.toString('latin1').match(/\/Type \/Page\b/g) ?? []).length, 3);
    await pdfPage.close();

    // With no row limit, sheet height alone determines the split.
    delete check.sections.detail.maxRowsPerPage;
    check.page.height = 100;
    check.page.margins = { top: 5, bottom: 5, left: 5, right: 5 };
    check.sections.header.height = 30;
    await openFiscalPreview();
    await page.getByLabel('Escenario de impresión', { exact: true }).selectOption('fiscal-multi');
    await expect(sheets).toHaveCount(2);
    await expect(frame.locator('[data-render-source]')).toHaveCount(5);

    check.page.height = 297;
    for (const code of [181, 182]) {
      check.compliance.cfeType = code;
      await openFiscalPreview();
      await page.getByText('Validación de impresión', { exact: false }).click();
      await expect(page.getByText('QR-03 · Contenido del QR · Cumple', { exact: true })).toBeVisible();
    }
    // Designer feedback, exact selection, in-memory JSON and shared preview data.
    const overlapA = structuredClone(footerText);
    overlapA.id = 'layout-a'; overlapA.content = 'MMMM'; overlapA.position = { x: 5, y: 5 }; overlapA.size = { width: 40, height: 10 };
    overlapA.style.font = { family: 'Arial', size: 16, weight: 'normal', style: 'normal', color: '#000000' };
    const overlapB = { ...structuredClone(overlapA), id: 'layout-b' };
    check.sections.header.elements = [overlapA, overlapB];
    row.template_json.template = check;
    await page.reload();
    await page.getByRole('button', { name: 'Control DGI', exact: true }).click();
    const panel = page.locator('app-design-validation');
    await panel.getByLabel('Escenario de validación', { exact: true }).selectOption('fiscal-single');
    await expect(panel).toContainText('Contenido superpuesto', { timeout: 15000 });
    await expect(page.locator('[data-element-id="layout-a"]')).toHaveAttribute('data-validation', 'error');
    const filters = panel.getByLabel('Mostrar', { exact: true });
    await filters.selectOption('violations');
    await expect(panel.locator('[data-status="technical-risk"]')).toHaveCount(0);
    await filters.selectOption('warnings');
    await panel.getByRole('button', { name: 'Seleccionar layout-a', exact: true }).first().press('Enter');
    await expect(page.locator('[data-element-id="layout-a"]')).toHaveClass(/selected/);
    await expect(page.locator('[data-report-inspector-focus]')).toBeFocused();
    await page.getByRole('button', { name: 'Ver controles DGI del elemento' }).press('Enter');
    await expect(panel.getByRole('heading', { name: 'Control normativo DGI' })).toBeFocused();
    await expect(panel.getByLabel('Solo elementos seleccionados')).toBeChecked();
    await expect(panel.getByRole('button', { name: 'Seleccionar layout-a', exact: true }).first()).toBeVisible();

    await panel.getByLabel('Escenario de validación').selectOption('multi');
    await expect(panel.getByRole('status')).toHaveText('Evaluando el escenario…');
    await expect(panel.getByRole('button', { name: 'Seleccionar layout-a', exact: true })).toHaveCount(0);
    await panel.getByLabel('Escenario de validación').selectOption('fiscal-single');
    await expect(panel.getByRole('status')).toContainText('Actualizado');
    await panel.locator('input[type=file]').setInputFiles({ name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
    await expect(panel.getByRole('alert')).toContainText('InvoiceData');
    const imported = { invoice: {}, company: {}, invoiceLines: [], fiscal: { schemaVersion: '1.0', isCfe: true, cfeType: 182 } };
    await panel.locator('input[type=file]').setInputFiles({ name: 'scenario.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(imported)) });
    await expect(panel.getByLabel('Escenario de validación', { exact: true })).toHaveValue('json');
    await expect(save).toBeDisabled();
    await page.getByRole('button', { name: 'Vista Previa', exact: true }).click();
    await page.getByText('Validación de impresión', { exact: false }).click();
    await expect(page.getByText('Datos JSON importados en memoria.', { exact: false })).toBeVisible();
    await page.getByRole('button', { name: 'Diseño', exact: true }).click();
    await expect(page.locator('app-design-validation').getByLabel('Escenario de validación', { exact: true })).toHaveValue('json');
    // Stage 7: real technical failures block only known fiscal browser output.
    const stubPrint = async () => {
      await expect(page.locator('.renderer-context summary').filter({ hasText: 'carga finalizada' })).toBeVisible();
      await page.evaluate(() => {
        window.printCalls = 0;
        document.querySelector('iframe:not([aria-hidden="true"])').contentWindow.print = () => { window.printCalls++; };
      });
    };
    await page.getByRole('button', { name: 'Vista Previa', exact: true }).click();
    await stubPrint();
    await print.click();
    await expect(page.getByRole('alert')).toContainText('TEC-OVERLAP');
    assert.equal(await page.evaluate(() => window.printCalls), 0);
    // A browser finding never blocks export of unresolved Zureo directives.
    const [exportedZureo] = await Promise.all([page.waitForEvent('download'),
      page.getByText('Descargar o copiar', { exact: true }).click()
        .then(() => page.getByRole('button', { name: 'HTML z-code', exact: true }).first().click())]);
    assert.ok(exportedZureo.suggestedFilename().endsWith('template.html'));
    for (const fiscalState of [undefined, false]) {
      await page.getByRole('button', { name: 'Diseño', exact: true }).click();
      const data = { invoice: {}, company: {}, invoiceLines: [], fiscal: { schemaVersion: '1.0', ...(fiscalState === undefined ? {} : { isCfe: fiscalState }) } };
      await page.locator('app-design-validation input[type=file]').setInputFiles({ name: 'non-fiscal.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)) });
      await page.getByRole('button', { name: 'Vista Previa', exact: true }).click();
      await stubPrint();
      await print.click();
      await expect.poll(() => page.evaluate(() => window.printCalls)).toBe(1);
    }
    // A clipped resolved text is a distinct confirmed technical failure.
    const clipped = structuredClone(overlapA);
    clipped.id = 'clipped-text'; clipped.size = { width: 2, height: 2 }; clipped.style.overflow = 'hidden';
    check.sections.header.elements = [clipped];
    row.template_json.template = check;
    await openFiscalPreview();
    await stubPrint();
    await print.click();
    await expect(page.getByRole('alert')).toContainText('TEC-CLIP');
    assert.equal(await page.evaluate(() => window.printCalls), 0);
    const potentialCover = structuredClone(original.sections.header.elements.find(element => element.type === 'rectangle'));
    potentialCover.id = 'translucent-cover'; potentialCover.shapeType = 'rectangle';
    potentialCover.position = { x: 5, y: 5 }; potentialCover.size = { width: 40, height: 10 };
    potentialCover.fillColor = 'rgba(255,255,255,0.5)'; potentialCover.strokeColor = undefined; potentialCover.strokeWidth = 0; potentialCover.zIndex = 99;
    check.sections.header.elements = [overlapA, potentialCover];
    row.template_json.template = check;
    await openFiscalPreview();
    await stubPrint();
    await page.getByText('Validación de impresión', { exact: false }).click();
    await page.getByText('Controles pendientes', { exact: true }).click();
    await expect(page.getByText('TEC-OVERLAP', { exact: false }).first()).toBeVisible();
    await print.click();
    await expect.poll(() => page.evaluate(() => window.printCalls)).toBe(1);
    assert.deepEqual(errors, []);
    console.log('Fiscal browser regression passed: round trip, scoped print gate, overlap/clip, JSON, Zureo export and multipage PDF.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
