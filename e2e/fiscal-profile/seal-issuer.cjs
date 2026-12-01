// T-MUT / T-MULTI: mutate one fact or element in a fresh guided recipe, then inspect the prepared print surface.
const { chromium } = require('@playwright/test');
const { build } = require('esbuild');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

async function main() {
  const dir = process.argv[2] || 'tmp/dgi-etapa2';
  fs.mkdirSync(dir, { recursive: true });
  const bundle = await build({ bundle: true, write: false, platform: 'browser', tsconfig: 'tsconfig.json',
    stdin: { resolveDir: path.resolve('src/app/features/template-designer'), loader: 'ts', contents: `
      import '@angular/compiler';
      import { createReportStartingPoint } from './data/blank-report';
      import { sampleEFacturaA4 } from './data/sample-e-factura-a4';
      import { sampleETicket80 } from './data/sample-e-ticket-80';
      import { HtmlRendererService } from './services/html-renderer.service';
      import { buildValidationContext } from './utils/fiscal-context';
      import { prepareBrowserPrint } from './utils/prepare-browser-print';
      import { decideBrowserPrint } from './utils/print-validation-policy';
      import { projectFiscalResults } from './utils/fiscal-result-projection';

      window.runCase = async ({ roll, test }) => {
        const template = createReportStartingPoint(roll ? 'dgi-ticket-80' : 'dgi-a4');
        const multiple = test === '25 artículos';
        const data = (roll ? sampleETicket80 : sampleEFacturaA4)(multiple ? 25 : 1);
        const { header, footer } = template.sections;
        const legend = footer.elements.find(el => el.content === 'Código de seguridad');
        const issuer = header.elements.find(el => el.fiscalRoles?.includes('issuer.name'));
        if (test === 'abreviatura') legend.content = 'Cód. Seg.:';
        if (test === 'variante por revisar') legend.content = 'C.S.';
        if (test === 'leyenda y hash juntos') {
          const code = footer.elements.find(el => el.fiscalRoles?.includes('security.code'));
          Object.assign(legend, { content: 'Cód. Seg.: AAAAAA', size: { width: roll ? 69 : 58, height: 7 } });
          footer.elements = footer.elements.filter(el => el !== code);
        }
        if (test === 'sin leyenda' || test === 'leyenda en preimpreso') footer.elements = footer.elements.filter(el => el !== legend);
        if (test === 'hash incorrecto') data.fiscal.securityCode = 'aaaaaa';
        if (test === 'sin razón social' || test === 'preimpreso' || test === 'gráfico no interpretable')
          header.elements = header.elements.filter(el => el !== issuer);
        if (test === 'gráfico no interpretable') header.elements.push({
          ...issuer, id: 'logo', type: 'image', fiscalRoles: [], fit: 'contain',
          source: { type: 'static', url: 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="30" height="12"><text y="10">Empresa</text></svg>') }
        });
        if (test === 'texto equivalente' || test === 'texto equivalente con rol') Object.assign(issuer, { type: 'text',
          content: 'Razón social: ' + data.fiscal.issuerName, fiscalRoles: test === 'texto equivalente' ? [] : ['issuer.name'] });
        if (test === 'fórmula equivalente') Object.assign(issuer, { type: 'formula', expression: 'fiscal.issuerName', fiscalRoles: [], format: {type:'text'} });
        if (test === 'preimpreso' || test === 'leyenda en preimpreso') data.printSupport = { kind: 'preprinted', pages: [{ page: 1, roles: [] }] };
        if (test === 'sin dato fuente') delete data.fiscal.issuerName;
        if (test === 'sin nombre comercial') delete data.fiscal.issuerTradeName;
        const context = buildValidationContext(template.compliance, data);
        const artifact = new HtmlRendererService().renderWithEvidence(template, data, true);
        const frame = document.createElement('iframe');
        document.body.append(frame);
        try {
          const doc = frame.contentDocument;
          doc.open(); doc.write(artifact.html); doc.close();
          const prepared = await prepareBrowserPrint(doc, template, context, artifact.evidence, () => true);
          const decide = snapshot => decideBrowserPrint(context, prepared.report, artifact.inputSnapshot, snapshot);
          const result = decide(artifact.inputSnapshot);
          const findings = projectFiscalResults(prepared.report).findings;
          const states = rule => findings.filter(f => f.finding.ruleId === rule).map(f => f.finding.status);
          return { legend: states('QR-04'), issuer: states('ID-01'), geometry: states('QR-02'), payload: states('QR-03'),
            sources: Object.fromEntries(findings.filter(f => f.reference).map(f => [f.finding.ruleId, f.reference])),
            decision: result.state, blockers: result.failures.map(f => f.ruleId), stale: decide('stale').state,
            ready: prepared.resourcesReady, pages: prepared.pages,
            footers: [...doc.querySelectorAll('.page .section-footer')].map(el => el.innerText),
            html: multiple ? doc.documentElement.outerHTML : undefined };
        } finally { frame.remove(); }
      };
    ` } });
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    const page = await browser.newPage();
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    for (const roll of [false, true]) {
      for (const [test, legend, issuer, blocker] of [
        ['original', 'pass', 'pass'], ['abreviatura', 'pass', 'pass'], ['variante por revisar', 'pending', 'pass'],
        ['leyenda y hash juntos', 'pass', 'pass'], ['leyenda en preimpreso', 'pending', 'pass'],
        ['gráfico no interpretable', 'pass', 'pending'], ['sin leyenda', 'fail', 'pass', 'QR-04'], ['hash incorrecto', 'fail', 'pass', 'QR-04'],
        ['sin razón social', 'pass', 'fail', 'ID-01'], ['texto equivalente', 'pass', 'pass'],
        ['texto equivalente con rol', 'pass', 'pass'], ['fórmula equivalente', 'pass', 'pass'], ['preimpreso', 'pass', 'pending'],
        ['sin dato fuente', 'pass', 'pending'], ['sin nombre comercial', 'pass', 'pass'], ['25 artículos', 'pass', 'pass']
      ]) {
        const paper = roll ? 'ticket-80' : 'a4';
        const r = await page.evaluate(input => window.runCase(input), { roll, test });
        console.log([paper, test, r.legend.join('/'), r.issuer.join('/'), r.decision, ...r.blockers].join(' · '));
        const pages = !roll && test === '25 artículos' ? 2 : 1;
        assert.equal(r.pages, pages);
        assert.equal(r.ready, true);
        for (const [actual, expected] of [[r.legend, legend], [r.issuer, issuer], [r.geometry, 'pass'], [r.payload, 'pass']])
          assert.deepEqual(actual, Array(pages).fill(expected));
        assert.equal(r.stale, 'refresh');
        assert.deepEqual(r.blockers, blocker ? [blocker] : []);
        assert.equal(r.decision, blocker ? 'block' : 'allow');
        if (r.html) {
          const anchors = { 'ID-01': 81, 'CON-01': 83, 'CON-05.03': 83, 'REF-03.01': 83,
            'QR-04': 84, 'POS-QR-CODE': 84, 'ADE-01': 85, 'EXT-03': 80 };
          if (pages > 1) anchors['POS-MULTIPAGE'] = 80;
          for (const [id, number] of Object.entries(anchors)) {
            const ref = r.sources[id];
            assert.equal(ref.edition, '25.2');
            assert.equal(new URL(ref.url).hash, '#page=' + number);
          }
          assert.match(r.sources['REF-03.01'].locator, /zona F/i);
          assert.match(r.sources['CON-05.03'].locator, /Datos:/);
          for (const [i, footer] of r.footers.entries()) {
            assert.match(footer, /Código de seguridad/);
            assert.match(footer, /AAAAAA/);
            assert.equal(footer.includes('Fecha de vencimiento'), i === pages - 1);
            if (i < pages - 1) assert.equal(footer.replace(/Código de seguridad|AAAAAA|\s/g, ''), '');
          }
          const print = await browser.newPage();
          await print.setContent(r.html);
          await print.pdf({ path: path.join(dir, paper + '-25.pdf'), scale: 1, preferCSSPageSize: true, printBackground: true });
          await print.close();
        }
      }
    }
  } finally { await browser.close(); }
}
main().catch(e => { console.error(e); process.exitCode = 1; });
