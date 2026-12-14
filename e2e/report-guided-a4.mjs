import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { expect } from '@playwright/test';
import { checkGuidedETicket80 } from './report-guided-ticket.mjs';
import { checkFiscalServer } from './report-fiscal-server.mjs';
import { checkReportSaveConflict } from './report-save-conflicts.mjs';

export async function checkGuidedEFacturaA4(page, origin) {
  const response = (method, suffix) => page.waitForResponse(candidate =>
    candidate.request().method() === method && new URL(candidate.url()).pathname.endsWith(suffix));

  await page.goto(origin + '/templates');
  await expect(page.getByText('Cargando moldes…', { exact: true })).toBeHidden();
  await page.getByRole('button', { name: '+ Nuevo molde', exact: true }).click();
  const startingPoint = page.locator('#report-start');
  await expect(startingPoint).toHaveValue('dgi-a4');
  await page.getByLabel('Tipo de comprobante').selectOption('venta_credito');
  await expect(startingPoint).toHaveValue('dgi-a4');
  const name = 'e-Factura A4 guiada';
  await page.getByRole('textbox', { name: 'Nombre', exact: true }).fill(name);
  let pending = response('POST', '/api/templates');
  await page.getByRole('button', { name: 'Crear molde', exact: true }).click();
  let result = await pending;
  assert.equal(result.status(), 201);
  const guided = await result.json();
  const { documentType, template } = guided.template_json;
  assert.equal(documentType, 'venta_credito');
  assert.equal(template.compliance.cfeType, 111);
  assert.equal(template.metadata.fiscalOrigin.recipeVersion, 1);

  await expect(page).toHaveURL(origin + '/designer/' + guided.id);
  const scenario = page.getByLabel('Escenario de validación', { exact: true });
  await expect(scenario).toHaveValue('fiscal-single');
  await expect(page.getByRole('button', { name: 'Guardar', exact: true })).toBeDisabled();
  await page.reload();
  await page.getByRole('button', { name: 'Control DGI', exact: true }).click();
  await expect(scenario).toHaveValue('fiscal-single');
  const panel = page.locator('app-design-validation');
  await expect(panel).toContainText('Actualizado');
  await expect(panel).toContainText('Sin fallos que bloqueen la impresión');
  const server = panel.locator('.server-validation');
  await server.getByText('Dictamen del servidor', { exact: true }).click();
  pending = response('POST', '/api/fiscal/validation');
  await server.getByRole('button', { name: 'Consultar dictamen', exact: true }).click();
  const decision = await pending;
  assert.equal(decision.status(), 200);
  const submitted = decision.request().postDataJSON();
  assert.deepEqual(Object.keys(submitted).sort(), ['fiscal', 'page', 'profile', 'schemaVersion']);
  assert.deepEqual(Object.keys(submitted.fiscal).sort(), ['cfeType', 'isCfe', 'schemaVersion']);
  await expect(server).toContainText('Dimensiones declaradas de hoja · Correcto');
  await expect(server).toContainText('Representación final · Pendiente de verificar');
  await expect(panel).toContainText('Sin fallos que bloqueen la impresión');
  await expect(page.getByRole('button', { name: 'Guardar', exact: true })).toBeDisabled();

  await scenario.selectOption('fiscal-multi');
  await expect(panel).toContainText('Actualizado');
  await expect(server).not.toContainText('Dimensiones declaradas de hoja');
  await server.getByText('Dictamen del servidor', { exact: true }).click();
  const fiscalEndpoint = '**/api/fiscal/validation';
  await page.route(fiscalEndpoint, route => route.fulfill({ status: 503 }));
  await server.getByRole('button', { name: 'Consultar dictamen', exact: true }).click();
  await expect(server).toContainText('El dictamen no está disponible');
  await expect(panel).toContainText('Sin fallos que bloqueen la impresión');
  await page.unroute(fiscalEndpoint);
  await page.getByRole('button', { name: 'Vista Previa', exact: true }).click();
  await expect(page.locator('[data-print-preparation] > summary')).toContainText('carga finalizada');
  const preview = page.frameLocator('iframe[title="Vista previa"]');
  await expect(preview.locator('svg[data-qr-modules]')).toHaveCount(1);
  await expect(preview.locator('.detail-table tbody tr')).toHaveCount(5);
  const printedBody = await preview.locator('body').innerHTML();
  await page.getByRole('button', { name: 'Diseño', exact: true }).click();

  const guideControls = page.locator('app-design-canvas .dgi-guide-controls');
  await guideControls.locator('summary').click();
  await guideControls.getByLabel('Zonas de composición').check();
  await guideControls.getByLabel('Roles obligatorios').check();
  await expect(page.locator('.dgi-zone')).toHaveCount(3);
  await expect(page.locator('.dgi-element-guide').first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Guardar', exact: true })).toBeDisabled();
  await page.getByRole('button', { name: 'Vista Previa', exact: true }).click();
  await expect(page.locator('[data-print-preparation] > summary')).toContainText('carga finalizada');
  assert.equal(await preview.locator('body').innerHTML(), printedBody);
  await page.getByRole('button', { name: 'Diseño', exact: true }).click();

  const issuer = template.sections.header.elements.find(element => element.fiscalRoles?.includes('issuer.name'));
  const issuerBox = page.locator(`[data-element-id="${issuer.id}"]`);
  const x = page.locator('#element-x');
  await issuerBox.click();
  await x.fill('1');
  await x.blur();
  await expect(panel).toContainText('Actualizado');
  await panel.getByRole('button', { name: 'Revisar distribución original · Encabezado', exact: true }).click();
  await expect(panel).toContainText(issuer.name);
  await expect(x).toHaveValue('1');
  await panel.getByRole('button', { name: 'Aplicar distribución', exact: true }).click();
  await expect(x).toHaveValue('0');
  await page.getByTitle('Deshacer (Ctrl+Z)', { exact: true }).click();
  await expect(x).toHaveValue('1');
  await page.getByTitle('Rehacer (Ctrl+Y)', { exact: true }).click();
  await expect(x).toHaveValue('0');
  await expect(page.getByRole('button', { name: 'Guardar', exact: true })).toBeDisabled();

  await x.fill('-15');
  await x.blur();
  const clip = panel.locator('article').filter({ has: page.getByRole('heading', { name: 'Contenido recortado', exact: true }) });
  await expect(clip).toHaveCount(1);
  await clip.getByRole('button', { name: 'Revisar ajuste a la sección', exact: true }).click();
  await panel.getByRole('button', { name: 'Aplicar distribución', exact: true }).click();
  await expect(x).toHaveValue('0');
  await expect(clip).toHaveCount(0);

  await page.getByTitle('Volver a la lista de moldes').click();
  const card = page.locator('.mold-card').filter({ has: page.getByRole('heading', { name, exact: true }) });
  pending = response('POST', '/duplicate');
  await card.getByTitle('Duplicar', { exact: true }).click();
  result = await pending;
  assert.equal(result.status(), 201);
  const copy = await result.json();
  assert.deepEqual(copy.template_json, guided.template_json);
  assert.notEqual(copy.id, guided.id);
  await expect(page).toHaveURL(origin + '/designer/' + copy.id);
  await expect(scenario).toHaveValue('fiscal-single');
  await page.getByRole('button', { name: 'Control DGI', exact: true }).click();
  const seal = template.sections.footer.elements.find(element => element.type === 'qrCode');
  await page.locator(`[data-element-id="${seal.id}"]`).click();
  await page.keyboard.press('Delete');
  const correction = page.getByRole('button', { name: 'Restaurar sello QR', exact: true });
  await expect(correction).toBeVisible();
  pending = response('PUT', '/design');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  assert.equal((await pending).status(), 200);
  await correction.press('Enter');
  await expect(panel).toContainText('Sello restaurado en el borrador');
  await expect(panel).toContainText('Sin fallos que bloqueen la impresión');
  await page.getByTitle('Deshacer (Ctrl+Z)', { exact: true }).click();
  await expect(correction).toBeVisible();
  await page.getByTitle('Rehacer (Ctrl+Y)', { exact: true }).click();
  await expect(correction).toHaveCount(0);
  pending = response('PUT', '/design');
  await page.getByRole('button', { name: 'Guardar', exact: true }).click();
  assert.equal((await pending).status(), 200);
  await checkReportSaveConflict(page, origin, guided);
  await page.goto(origin + '/templates');
  return copy.id;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { runIsolatedApi } = await import('./price-labels/concurrency-api.mjs');
  const { checkBrowser } = await import('./mysql-a4/browser.mjs');
  const { B } = await import('./stage8/check-security.mjs');
  await runIsolatedApi({ verify: async ({ urls, users, db, root, resultsDir }) => {
    await db.query("UPDATE auth_memberships SET role = 'viewer' WHERE user_id = $1 AND company_id = $2", [users.multi.id, B]);
    await checkFiscalServer(urls[1], users.viewer);
    await checkBrowser({ root, url: urls[1], user: users.multi, company: B, directory: resultsDir,
      exercise: async ({ page, origin }) => {
        await expect(page).toHaveURL(origin + '/templates');
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await checkGuidedEFacturaA4(page, origin);
        await checkGuidedETicket80(page, origin);
        assert.deepEqual(errors, []);
      }
    });
    console.log('PASS: guided e-Factura A4 and e-Ticket 80 mm, guides, reversible layout changes, server assessment, QR restoration, PDF and conflict recovery, on PostgreSQL.');
  } });
}
