import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { expect } from '@playwright/test';
import { checkGuidedETicket80 } from './report-guided-ticket.mjs';
import { checkReportSaveConflict } from './report-save-conflicts.mjs';

export async function checkGuidedEFacturaA4(page, origin) {
  const response = (method, suffix) => page.waitForResponse(candidate =>
    candidate.request().method() === method && new URL(candidate.url()).pathname.endsWith(suffix));

  await page.goto(origin + '/templates');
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
  await expect(scenario).toHaveValue('fiscal-single');
  const panel = page.locator('app-design-validation');
  await expect(panel).toContainText('Actualizado');
  await expect(panel).toContainText('Sin fallos que bloqueen la impresión');
  await scenario.selectOption('fiscal-multi');
  await page.getByRole('button', { name: 'Vista Previa', exact: true }).click();
  await expect(page.locator('[data-print-preparation] > summary')).toContainText('carga finalizada');
  const preview = page.frameLocator('iframe[title="Vista previa"]');
  await expect(preview.locator('svg[data-qr-modules]')).toHaveCount(1);
  await expect(preview.locator('.detail-table tbody tr')).toHaveCount(5);
  await page.getByRole('button', { name: 'Diseño', exact: true }).click();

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
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { runIsolatedApi } = await import('./price-labels/concurrency-api.mjs');
  const { checkBrowser } = await import('./mysql-a4/browser.mjs');
  const { B } = await import('./stage8/check-security.mjs');
  await runIsolatedApi({ verify: async ({ urls, users, db, root, resultsDir }) => {
    await db.query("UPDATE auth_memberships SET role = 'viewer' WHERE user_id = $1 AND company_id = $2", [users.multi.id, B]);
    await checkBrowser({ root, url: urls[1], user: users.multi, company: B, directory: resultsDir,
      exercise: async ({ page, origin }) => {
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await checkGuidedEFacturaA4(page, origin);
        await checkGuidedETicket80(page, origin);
        assert.deepEqual(errors, []);
      }
    });
    console.log('PASS: guided e-Factura A4 creation, preview, duplicate and conflict recovery, plus e-Ticket 80 mm creation and PDF, on PostgreSQL.');
  } });
}
