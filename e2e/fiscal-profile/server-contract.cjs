// Compiled UI, with responses serialized by FiscalDesignValidation.Evaluate.
const { chromium, expect } = require('@playwright/test');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const reports = require('../../docs/auditoria-dgi/evidencia/etapa-1/aspnet.json');
const fixture = require('../stage0/fixtures/report-a4.json');

function deferred() {
  let resolve;
  const promise = new Promise(ok => { resolve = ok; });
  return { promise, resolve };
}

async function main() {
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const row = { ...structuredClone(fixture), id: 'contract' };
    const template = row.template_json.template;
    const field = template.sections.header.elements.find(e => e.type === 'dataField');
    template.sections.header.elements = [field];
    const profile = { schemaVersion: '1.0', jurisdiction: 'UY', output: 'browser', medium: 'sheet', cfeType: 112 };
    const fiscal = { schemaVersion: '1.0', isCfe: true, cfeType: 112 };
    let handler;
    await page.route('**/*', route => {
      const { hostname, pathname } = new URL(route.request().url());
      if (hostname !== 'contract.test') return route.abort();
      if (pathname === '/api/fiscal/validation') return handler(route);
      if (pathname === '/api/auth/session') return route.fulfill({ json: { user: { id: 'test', email: 'test@example.test' },
        company_id: row.company_id, role: 'editor', csrf_token: 'test', expires_at: '2099-01-01T00:00:00Z',
        companies: [{ id: row.company_id, name: 'Test', role: 'editor' }] } });
      if (pathname === '/api/templates') return route.fulfill({ json: [row] });
      if (pathname.startsWith('/api/')) return route.fulfill({ status: 404, json: {} });
      const filename = pathname.split('/').pop();
      const asset = /^[\w.-]+\.(?:js|css|ico|png|svg)$/.test(filename) ? filename : 'index.html';
      return route.fulfill({ path: 'dist/zureo-report-designer/browser/' + asset });
    });

    const panel = page.locator('app-design-validation');
    const server = panel.locator('.server-validation');
    const rows = server.locator('li');
    const button = server.getByRole('button', { name: 'Consultar dictamen' });
    const localReady = () => expect(panel.getByRole('status')).toContainText('Actualizado', { timeout: 15000 });
    async function open() {
      await localReady();
      if (!(await server.evaluate(el => el.open))) await server.locator('summary').click();
    }
    async function importData(facts = { fiscal }) {
      await panel.locator('input[type=file]').setInputFiles({ name: 'datos.json', mimeType: 'application/json',
        buffer: Buffer.from(JSON.stringify({ invoice: {}, company: {}, invoiceLines: [], ...facts })) });
    }
    async function load(mode) {
      template.compliance = mode === 'excluded' ? undefined : { ...profile };
      template.page.width = mode === 'violations' ? 20 : mode === 'roll' ? 80 : 210;
      if (mode === 'roll') Object.assign(template.compliance, { medium: 'roll', cfeType: 101 });
      await page.goto('http://contract.test/designer/contract');
      await page.getByRole('button', { name: 'Control DGI', exact: true }).click();
      await importData(mode === 'pending' ? {} : mode === 'excluded' ? { isCFE: false } :
        { fiscal: { ...fiscal, cfeType: template.compliance.cfeType } });
      await open();
    }
    for (const mode of ['excluded', 'pending', 'violations', 'roll', 'sheet']) {
      await load(mode);
      handler = route => route.fulfill({ json: reports[mode] });
      await button.click();
      await expect(rows).toHaveCount(4);
      await expect(server).toContainText({ excluded: 'No aplica al escenario', pending: 'Revisión parcial',
        violations: 'Incumplimiento en las dimensiones', roll: 'Ancho declarado de rollo · Correcto',
        sheet: 'Dimensiones declaradas de hoja · Correcto' }[mode]);
      console.log('Aceptado:', mode);
    }
    // Start with visible, valid rows so a rejected reply cannot leave a favorable result on screen.
    const mutations = {
      vacío: () => ({}), lista: () => [], nulo: () => null,
      versión: r => ({ ...r, schemaVersion: '99' }), catálogo: r => ({ ...r, catalogueVersion: 'otro' }),
      alcance: r => ({ ...r, scope: 'otro' }), sinFilas: r => ({ ...r, findings: undefined }),
      sinCobertura: r => ({ ...r, findings: r.findings.slice(0, 2) }),
      duplicado: r => ({ ...r, findings: [...r.findings, r.findings[0]] }),
      reglaAjena: r => { r.findings[0].ruleId = 'PAP-99'; return r; },
      filaNula: r => { r.findings[2] = null; return r; },
      sinTítulo: r => { delete r.findings[0].title; return r; },
      sinMensaje: r => { r.findings[0].message = ' '; return r; },
      sinFuente: r => { delete r.findings[0].source; return r; },
      sinReferencia: r => { delete r.findings[0].reference; return r; },
      categoría: r => { r.findings[0].category = 'technical'; return r; },
      estadoFila: r => { r.findings[0].status = 'correcto'; return r; },
      coberturaFavorable: r => { r.findings[2].status = 'pass'; return r; },
      estadoGlobal: r => ({ ...r, status: 'ok' }), incoherente: r => ({ ...r, status: 'violations' }),
      otroSoporte: () => reports.roll, noAplicableEnCfe: () => reports.excluded
    };
    for (const [name, mutate] of Object.entries(mutations)) {
      handler = route => route.fulfill({ json: reports.sheet });
      await button.click();
      await expect(rows).toHaveCount(4);
      handler = route => route.fulfill({ contentType: 'application/json', body: JSON.stringify(mutate(structuredClone(reports.sheet))) });
      await button.click();
      await expect(server).toContainText('dictamen incompatible');
      await expect(rows).toHaveCount(0);
      await localReady();
      console.log('Rechazado:', name);
    }
    for (const [name, respond, message] of [
      ['JSON ilegible', r => r.fulfill({ contentType: 'application/json', body: '{' }), 'incompatible'],
      ['HTTP 503', r => r.fulfill({ status: 503 }), 'no está disponible'],
      ['aborto de red', r => r.abort(), 'no está disponible']
    ]) {
      handler = respond;
      const completed = page.waitForEvent(name === 'aborto de red' ? 'requestfailed' : 'requestfinished',
        request => new URL(request.url()).pathname === '/api/fiscal/validation');
      await button.click();
      await completed;
      await expect(server).toContainText(message);
      await expect(rows).toHaveCount(0);
      await localReady();
      console.log('Validación local vigente:', name);
    }
    function hold(label) {
      const started = deferred(), release = deferred(), done = deferred();
      handler = async route => {
        started.resolve();
        await release.promise;
        try { await route.fulfill({ json: marked(label) }); } finally { done.resolve(); }
      };
      return { started, release, done };
    }
    function marked(label) {
      const report = structuredClone(reports.sheet);
      report.findings[0].title = label;
      return report;
    }
    const expired = hold('Expirado');
    await button.click();
    await expired.started.promise;
    await expect(server).toContainText('Consultando el dictamen');
    await expect(server).toContainText('no está disponible', { timeout: 15000 });
    expired.release.resolve();
    await expired.done.promise;
    await expect(rows).toHaveCount(0);
    await localReady();
    console.log('Timeout de 10 s; respuesta posterior descartada');

    let x = 6;
    const changes = {
      datos: () => importData(),
      escenario: async () => {
        const selector = page.locator('#dgi-scenario');
        await selector.selectOption(await selector.inputValue() === 'fiscal-single' ? 'fiscal-multi' : 'fiscal-single');
      },
      molde: async () => {
        await page.locator('[data-element-id="' + field.id + '"]').click();
        await page.locator('#element-x').fill(String(x++));
        await page.locator('#element-x').blur();
      }
    };
    for (const [key, change] of Object.entries(changes)) {
      handler = r => r.fulfill({ json: marked('Visible') });
      await button.click();
      await expect(server).toContainText('Visible · Correcto');
      await change();
      await open();
      await expect(rows).toHaveCount(0);
      const old = hold('Tardía');
      await button.click(); await old.started.promise;
      await change(); await open();
      await expect(button).toBeEnabled();
      old.release.resolve(); await old.done.promise;
      await expect(rows).toHaveCount(0);
      console.log('Invalidación visible y en vuelo:', key);
    }
    const a = hold('Respuesta A');
    await button.click(); await a.started.promise;
    await changes.escenario(); await open();
    handler = r => r.fulfill({ json: marked('Respuesta B') });
    await button.click(); await expect(server).toContainText('Respuesta B · Correcto');
    a.release.resolve(); await a.done.promise;
    await expect(server).toContainText('Respuesta B · Correcto');
    await expect(server).not.toContainText('Respuesta A');
    assert.deepEqual(errors, []);
    console.log('A liberada después de B; B conserva sus cuatro filas. Cero errores JavaScript.');
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
