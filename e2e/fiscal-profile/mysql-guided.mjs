import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { expect } from '@playwright/test';
import { runMySql } from '../mysql-a4/run.mjs';
import { checkBrowser } from '../mysql-a4/browser.mjs';
import { B } from '../support/security-contract.mjs';
import { checkFiscalServer } from '../report-fiscal-server.mjs';
import { checkGuidedEFacturaA4 } from '../report-guided-a4.mjs';
import { checkGuidedETicket80 } from '../report-guided-ticket.mjs';

const output = process.argv[2];

async function demonstratePersistedRecipe(page, origin, id, paper) {
  const design = origin + '/designer/' + id;
  const endpoint = '/api/templates/' + id;
  const read = async () => {
    const response = await page.request.get(origin + endpoint);
    assert.ok(response.ok());
    return response.json();
  };
  await page.goto(design);
  const height = page.locator('#report-section-height');
  const initial = (await read()).template_json.template.sections.header.height;
  await expect(height).toHaveValue(String(initial));
  const edit = async value => {
    await height.fill(String(value));
    await height.press('Tab');
  };
  const save = async expected => {
    const pending = page.waitForResponse(response => response.request().method() === 'PUT' &&
      new URL(response.url()).pathname === endpoint + '/design');
    await page.getByRole('button', { name: 'Guardar', exact: true }).click();
    const result = await pending;
    assert.equal(result.status(), 200);
    assert.equal((await result.json()).template_json.template.sections.header.height, expected);
    await expect(page.getByRole('button', { name: 'Guardar', exact: true })).toBeDisabled();
  };
  await edit(initial + 1);
  await edit(initial + 2);
  await save(initial + 2);
  await page.reload();
  await expect(height).toHaveValue(String(initial + 2));
  await edit(initial);
  await save(initial);
  await page.reload();
  await expect(height).toHaveValue(String(initial));

  await page.getByRole('button', { name: 'Control DGI', exact: true }).click();
  const panel = page.locator('app-design-validation');
  const server = panel.locator('.server-validation');
  await server.locator('summary').click();
  const consult = server.getByRole('button', { name: 'Consultar dictamen' });
  const fiscalEndpoint = '**/api/fiscal/validation';
  const consultStatus = async expected => {
    const pending = page.waitForResponse(response => response.request().method() === 'POST' &&
      new URL(response.url()).pathname === '/api/fiscal/validation');
    await consult.click();
    assert.equal((await pending).status(), expected, paper + ' fiscal assessment HTTP status');
  };
  const unavailable = route => route.fulfill({ status: 503 });
  await page.route(fiscalEndpoint, unavailable);
  try {
    await consultStatus(503);
    await expect(server).toContainText('El dictamen no está disponible');
    await expect(panel).toContainText('Sin fallos que bloqueen la impresión');
  } finally {
    await page.unroute(fiscalEndpoint, unavailable);
  }
  await consultStatus(200);
  await expect(server).toContainText('Revisión parcial');
  await expect(server).toContainText(paper === 'a4' ? 'Dimensiones declaradas de hoja · Correcto' :
    'Ancho declarado de rollo · Correcto');
  await expect(server).toContainText('Representación final · Pendiente de verificar');
  const { template_json: { template } } = await read();
  assert.equal(template.sections.header.height, initial);
  await writeFile(path.join(output, paper + '.template.json'), JSON.stringify(template));
  console.log(paper, 'OK: dos cambios, guardado, reapertura, restauración, 503, dictamen parcial real y lectura MySQL');
}

if (output) await mkdir(output, { recursive: true });
const report = await runMySql({ wslLoopback: Boolean(output), verify: async ({ urls, users, directory }) => {
  await checkFiscalServer(urls[1], users.viewer);
  await checkBrowser({ root: process.cwd(), url: urls[1], user: users.multi, company: B, directory,
    exercise: async ({ page, origin }) => {
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      const a4 = await checkGuidedEFacturaA4(page, origin);
      const ticket = await checkGuidedETicket80(page, origin);
      if (output) {
        await demonstratePersistedRecipe(page, origin, a4, 'a4');
        await demonstratePersistedRecipe(page, origin, ticket, 'ticket-80');
      }
      assert.deepEqual(errors, []);
    }
  });
} });
assert.ok(report.passed, 'MySQL guided integration');
console.log('T-MY / T-FIX OK · MySQL ' + report.server + ' · Angular + ASP.NET · A4 + 80 mm');
