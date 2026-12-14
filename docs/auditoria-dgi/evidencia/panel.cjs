// Compiled app with mocked API. No real backend, fiscal calculations or AI requests.
const { chromium, expect } = require('@playwright/test');
const fs = require('node:fs');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const row = { ...JSON.parse(fs.readFileSync('e2e/stage0/fixtures/report-a4.json', 'utf8')), id: 'content-feedback' };
    const template = row.template_json.template;
    const prototype = template.sections.header.elements.find(element => element.type === 'dataField');
    template.compliance = { schemaVersion: '1.0', jurisdiction: 'UY', output: 'browser', cfeType: 112, medium: 'sheet', issuerRegime: 'general' };
    template.page.dynamicHeight = false;
    template.sections.header.height = 50; template.sections.detail.height = 40; template.sections.footer.height = 20;
    template.sections.detail.elements = []; template.sections.footer.elements = [];
    const definitions = [
      ['payer', 'receiverName', 'recipient.name', 'Empresa Receptora', 'Otra Empresa', 'REC-FIELD.name', 'receiver'],
      ['amount', 'totalAmount', 'totals.amount', '100', '99', 'AMT-FIELD', 'amounts'],
      ['reference', 'references.0.series', 'reference.series', 'A', 'B', 'REF-FIELD', 'references']
    ];
    template.sections.header.elements = definitions.map(([id, path, role], index) => ({
      ...structuredClone(prototype), id, position: { x: 5, y: 5 + index * 12 }, size: { width: 60, height: 8 },
      style: { font: { family: 'Arial', size: 12, weight: 'normal', style: 'normal', color: '#000000' } },
      binding: { source: 'fiscal.' + path }, fiscalRoles: [role], visibility: { type: 'always' }, screenOnly: false, printOnly: false
    }));
    const before = JSON.stringify(template), page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = []; let writes = 0, aiRequests = 0;
    page.on('pageerror', error => errors.push(error.message));
    await page.route('**/*', async route => {
      const url = new URL(route.request().url());
      if (url.hostname !== 'feedback.test') return route.abort();
      const filename = url.pathname.split('/').pop();
      const asset = /^[a-zA-Z0-9._-]+\.(js|css|ico|png|svg)$/.test(filename) ? filename : 'index.html';
      return route.fulfill({ body: fs.readFileSync(`dist/zureo-report-designer/browser/${asset}`),
        contentType: asset.endsWith('.js') ? 'application/javascript' : asset.endsWith('.css') ? 'text/css' : 'text/html' });
    });
    await page.route('**/api/**', async route => {
      const path = new URL(route.request().url()).pathname;
      if (path === '/api/auth/session') return route.fulfill({ json: { user: { id: 'review', email: 'review@example.test' },
        company_id: row.company_id, role: 'editor', csrf_token: 'review-token', expires_at: '2099-01-01T00:00:00Z', companies: [{ id: row.company_id, name: 'Review', role: 'editor' }] } });
      if (path === '/api/templates' && route.request().method() === 'GET') return route.fulfill({ json: [row] });
      if (path.endsWith('/design')) { writes++; return route.fulfill({ json: row }); }
      if (path === '/api/fiscal/advice') {
        if (route.request().method() !== 'GET') aiRequests++;
        return route.fulfill({ json: { ruleIds: [] } });
      }
      return route.fulfill({ status: 404, json: {} });
    });
    const data = { invoice: {}, company: {}, invoiceLines: [], printSupport: { kind: 'blank' }, fiscal: { schemaVersion: '1.0', isCfe: true, cfeType: 112, issueDate: '2026-11-20',
      issuerRegime: 'general', operationType: 'goods', finalConsumer: false, receiverDocumentType: 'RUC', receiverName: 'Empresa Receptora',
      receiverAddress: 'Domicilio', receiverDocumentNumber: '219876540012', receiverNonResidentWithoutRut: false,
      professionalSecrecy: false, receiverSectorException: false, exportOperation: false, currency: 'UYU', totalAmount: '100', totalPayable: '100',
      references: [{ global: false, cfeType: 111, cfeTypeName: 'e-Factura', series: 'A', number: '123' }], referencesComplete: true } };
    await page.goto('http://feedback.test/designer/content-feedback');
    const panel = page.locator('app-design-validation');
    await panel.locator('input[type=file]').setInputFiles({ name: 'content.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(data)) });
    await expect(panel.getByRole('status')).toContainText('Actualizado', { timeout: 15000 });
    const server=panel.locator('.server-validation'), btn=server.getByRole('button',{name:'Consultar dictamen'});
    const open=async()=>{await expect(panel).toContainText('Actualizado');if(!(await server.evaluate(el=>el.open)))await server.locator('summary').click()};
    let handler;
    await page.route('**/api/fiscal/validation',r=>handler(r));
    let report={scope:'server-declared-design',schemaVersion:'1.0',catalogueVersion:'AUD-ORIGINAL',status:'incomplete',findings:[{ruleId:'PAP-01',status:'pass',title:'Papel de prueba',message:'',category:'normative'}]};
    for(const variant of ['válido','vacío','incompleto','versión-incompatible','503','red','tardío-escenario','tardío-datos','tardío-molde']){
      await open();let release, started;const reception=new Promise(ok=>started=ok);
      handler=async r=>{started();if(variant.startsWith('tardío'))await new Promise(ok=>release=ok);
        try{if(variant==='red')return await r.abort();await r.fulfill({status:variant==='503'?503:200,json:variant==='vacío'?{}:variant==='incompleto'?{...report,status:'not-applicable',findings:undefined}:variant==='versión-incompatible'?{...report,schemaVersion:'99',scope:'other'}:report});}catch{}};
      await btn.click();await reception;
      if(variant.startsWith('tardío')){
        if(variant.endsWith('escenario'))await page.locator('#dgi-scenario').selectOption('fiscal-single');
        if(variant.endsWith('datos'))await panel.locator('input[type=file]').setInputFiles({name:'changed.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(data))});
        if(variant.endsWith('molde')){await page.locator('[data-element-id="payer"]').click();await page.locator('#element-x').fill('6');await page.locator('#element-x').blur()}
        release();await open()
      }
      await page.waitForTimeout(250);
      console.log(JSON.stringify({variant,text:await server.innerText(),errors:errors.slice()}));
    }
    await panel.getByLabel('Mostrar',{exact:true}).selectOption('all');await page.screenshot({path:__dirname+'/panel.png'});
  }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
