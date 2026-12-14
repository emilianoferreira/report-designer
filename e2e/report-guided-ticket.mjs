import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { expect } from '@playwright/test';

export async function checkGuidedETicket80(page, origin) {
  await page.goto(origin + '/templates');
  await expect(page.getByText('Cargando moldes…', { exact: true })).toBeHidden();
  await page.getByRole('button', { name: '+ Nuevo molde', exact: true }).click();
  const start = page.locator('#report-start');
  await start.selectOption('dgi-ticket-80');
  await expect(page.getByText('CFE 101 · Rollo de 80 mm · Largo variable')).toBeVisible();
  await page.getByRole('textbox', { name: 'Nombre', exact: true }).fill('e-Ticket 80 mm guiado');
  const response = page.waitForResponse(result => result.request().method() === 'POST' &&
    new URL(result.url()).pathname === '/api/templates');
  await page.getByRole('button', { name: 'Crear molde', exact: true }).click();
  const created = await response;
  assert.equal(created.status(), 201);
  const mold = await created.json();
  assert.equal(mold.template_json.template.compliance.cfeType, 101);
  assert.equal(mold.template_json.template.metadata.fiscalOrigin.profile, 'uy-eticket-80');
  await expect(page).toHaveURL(origin + '/designer/' + mold.id);
  await page.reload();
  await page.getByRole('button', { name: 'Control DGI', exact: true }).click();
  await expect(page.getByLabel('Escenario de validación', { exact: true })).toHaveValue('fiscal-single');
  await expect(page.locator('app-design-validation')).toContainText('Sin fallos que bloqueen la impresión');
  await page.getByRole('button', { name: 'Vista Previa', exact: true }).click();

  const preview = page.frameLocator('iframe[title="Vista previa"]');
  const paperHeight = async count => {
    await expect(preview.locator('.ticket-item')).toHaveCount(count);
    await expect(preview.locator('svg[data-qr-modules]')).toHaveCount(1);
    const options = page.locator('app-preview .output-options');
    if (await options.getAttribute('open') === null) await options.locator('summary').click();
    const download = page.waitForEvent('download');
    await page.getByTitle('Descargar HTML con datos resueltos').click();
    const html = await readFile(await (await download).path(), 'utf8');
    const pdfPage = await page.context().newPage();
    try {
      await pdfPage.setContent(html);
      const pdf = (await pdfPage.pdf({ preferCSSPageSize: true })).toString('latin1');
      const boxes = [...pdf.matchAll(/\/MediaBox\s*\[0 0 ([\d.]+) ([\d.]+)\]/g)];
      assert.equal(boxes.length, 1);
      assert.ok(Math.abs(Number(boxes[0][1]) * 25.4 / 72 - 80) < 0.6);
      return Number(boxes[0][2]);
    } finally {
      await pdfPage.close();
    }
  };
  const first = await paperHeight(1);
  await page.locator('#report-print-scenario').selectOption('fiscal-multi');
  assert.ok(await paperHeight(5) > first);
  await page.getByRole('button', { name: 'Diseño', exact: true }).click();
  const seal = mold.template_json.template.sections.footer.elements.find(element => element.type === 'qrCode');
  await page.locator(`[data-element-id="${seal.id}"]`).click();
  await page.keyboard.press('Delete');
  const correction = page.getByRole('button', { name: 'Restaurar sello QR', exact: true });
  await correction.click();
  await expect(page.locator('app-design-validation')).toContainText('Sello restaurado en el borrador');
  await page.getByTitle('Deshacer (Ctrl+Z)', { exact: true }).click();
  await expect(correction).toBeVisible();
  await page.getByTitle('Rehacer (Ctrl+Y)', { exact: true }).click();
  await expect(correction).toHaveCount(0);
  await page.goto(origin + '/templates');
  return mold.id;
}
