// Exercise the compiled designer. Template storage is in memory and the assessment returns HTTP 503.
const { chromium, expect } = require('@playwright/test');
const assert = require('node:assert/strict');
const fixture = require('../stage0/fixtures/report-a4.json');

async function main() {
  const manual = process.argv.includes('--manual');
  const browser = await chromium.launch({ channel: 'chrome', headless: !manual });
  try {
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
    const rows = [];
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', route => {
      const { hostname, pathname } = new URL(route.request().url());
      if (hostname !== 'guide.test') return route.abort();
      if (pathname === '/api/auth/session') return route.fulfill({ json: {
        user: { id: 'editor', email: 'editor@example.test' }, company_id: fixture.company_id,
        role: 'editor', csrf_token: 'test', expires_at: '2099-01-01T00:00:00Z',
        companies: [{ id: fixture.company_id, name: 'Test', role: 'editor' }]
      } });
      if (pathname === '/api/templates') {
        if (route.request().method() === 'POST') {
          const row = { ...fixture, ...route.request().postDataJSON(), id: 'recipe-' + rows.length };
          rows.push(row);
          return route.fulfill({ status: 201, json: row });
        }
        return route.fulfill({ json: rows });
      }
      if (pathname === '/api/fiscal/validation') return route.fulfill({ status: 503, json: {} });
      if (pathname.startsWith('/api/')) return route.fulfill({ status: 404, json: {} });
      const filename = pathname.split('/').pop();
      const asset = /^[\w.-]+\.(?:js|css|ico|png|svg)$/.test(filename) ? filename : 'index.html';
      return route.fulfill({ path: 'dist/zureo-report-designer/browser/' + asset });
    });
    if (manual) {
      await page.goto('http://guide.test/templates');
      console.log('Sesión R-07 lista. Los moldes son sintéticos y se descartan al cerrar Chrome.');
      await page.waitForEvent('close', { timeout: 0 });
      return;
    }
    for (const [recipe, type] of [['dgi-a4', 111], ['dgi-ticket-80', 101]]) {
      await page.goto('http://guide.test/templates');
      await page.getByRole('button', { name: '+ Nuevo molde', exact: true }).click();
      await page.locator('#report-start').selectOption(recipe);
      await page.getByRole('textbox', { name: 'Nombre', exact: true }).fill(recipe);
      await page.getByRole('button', { name: 'Crear molde', exact: true }).click();
      const tools = page.getByRole('button', { name: 'Herramientas', exact: true });
      const dgiStatus = page.getByRole('button', { name: /^DGI ·/ });
      await expect(tools).toHaveAttribute('aria-pressed', 'true');
      await expect(page.getByRole('button', { name: 'Texto', exact: true })).toBeInViewport();
      await page.getByRole('button', { name: 'Control DGI', exact: true }).click();
      const panel = page.locator('app-design-validation');
      await expect(panel).toContainText('Sin fallos que bloqueen', { timeout: 15000 });
      const cards = panel.locator('.counts li');
      await expect(cards).toHaveCount(4);
      for (const card of await cards.all()) {
        assert.ok(await card.evaluate(el => {
          const label = document.createRange();
          label.selectNodeContents(el.lastChild);
          return label.getClientRects().length === 1 && el.scrollWidth <= el.clientWidth;
        }), 'La etiqueta debe caber entera en su tarjeta');
      }
      const template = rows.at(-1).template_json.template;
      assert.equal(template.compliance.cfeType, type);
      const physical = panel.locator('[data-physical-review]');
      await physical.locator('summary').click();
      await expect(physical.getByText(/tamaño real/)).toBeVisible();
      const server = panel.locator('.server-validation');
      await server.locator('summary').click();
      await server.getByRole('button', { name: 'Consultar dictamen' }).click();
      await expect(server).toContainText('El dictamen no está disponible');
      const qr = template.sections.footer.elements.find(el => el.type === 'qrCode');
      await page.locator('[data-element-id="' + qr.id + '"]').click();
      const info = page.getByRole('button', { name: 'Info', exact: true });
      await info.press('Enter');
      const help = page.getByRole('dialog', { name: 'Documentación' });
      const closeHelp = help.getByRole('button', { name: 'Cerrar ayuda' });
      await expect(closeHelp).toBeFocused();
      await page.keyboard.press('Delete');
      await expect(page.locator('[data-element-id="' + qr.id + '"]')).toHaveClass(/selected/);
      await page.keyboard.press('Tab');
      await expect(info).not.toBeFocused();
      await page.keyboard.press('Escape');
      await expect(help).toBeHidden();
      await expect(info).toBeFocused();
      await page.keyboard.press('Delete');
      await expect(panel.locator('[data-print-blockers] li').filter({ hasText: 'QR-01' }).first()).toBeVisible();
      await expect(dgiStatus).toContainText(/\d+ incumplimientos?/);
      const violationStatus = await dgiStatus.innerText();
      await page.getByRole('button', { name: 'Ocultar panel izquierdo' }).click();
      await expect(panel).toBeHidden();
      await expect(dgiStatus).toHaveText(violationStatus);
      await page.getByRole('button', { name: 'Vista Previa', exact: true }).click();
      await expect(dgiStatus).toHaveText(violationStatus);
      await expect(page.locator('.print-validation > summary')).toContainText('Impresión bloqueada (1)');
      await page.getByText('Validación de impresión', { exact: false }).click();
      const preview = page.locator('app-preview app-validation-feedback');
      await expect(preview.locator('[data-print-blockers]')).toContainText('QR-01');
      await expect(preview.locator('[data-physical-review] summary')).toBeVisible();
      await dgiStatus.focus();
      await page.keyboard.press('Enter');
      await expect(panel.getByRole('heading', { name: 'Control normativo DGI' })).toBeFocused();
      await panel.getByRole('button', { name: 'Restaurar sello QR', exact: true }).click();
      await expect(panel).toContainText('Sin fallos que bloqueen');
      await expect(panel.locator('[data-print-blockers]')).toHaveCount(0);
      console.log(recipe, 'OK: alta, papel, HTTP 503, bloqueo QR en ambas vistas y restauración');
    }
    assert.deepEqual(errors, []);
  } finally {
    await browser.close();
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
