// Run from the repository root: node e2e/fiscal-profile/recipe-pdf.cjs <output-directory> [persisted-templates-directory]
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('@playwright/test');
const { build } = require('esbuild');

async function main() {
  const directory = process.argv[2];
  assert.ok(directory, 'Expected an output directory');
  fs.mkdirSync(directory, { recursive: true });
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

      window.prepare = async ({ roll, long, savedTemplate }) => {
        const template = savedTemplate ?? createReportStartingPoint(roll ? 'dgi-ticket-80' : 'dgi-a4');
        const data = (roll ? sampleETicket80 : sampleEFacturaA4)(long ? 25 : 1);
        if (long) {
          Object.assign(data.fiscal, {
            issuerName: 'Distribuidora de materiales y suministros del Uruguay S.A.',
            issuerAddress: 'Avenida de los Eucaliptos 1234, local de expedición, Montevideo',
            series: 'ABC', number: '9876543', paymentMethod: 'credit'
          });
          data.fiscal.qrPayload = data.fiscal.qrPayload.replace(',A,16,', ',ABC,9876543,');
          const description = 'Material de uso industrial con especificación de modelo y presentación extendida';
          data.invoiceLines[12].Articulo.Nombre = description;
          data.fiscal.lines[12].description = description;
          if (roll) {
            Object.assign(data.fiscal, { uiValue: '0.5', receiverDocumentType: 'CI', receiverDocumentNumber: '12345678', receiverCountry: 'UY' });
          } else {
            data.fiscal.issuerName = 'Comercializadora e importadora de materiales industriales y suministros especializados del Uruguay S.A.';
            data.fiscal.receiverName = 'Cooperativa de distribuidores y proveedores de materiales del litoral S.A.';
            data.fiscal.receiverAddress = 'Ruta Interbalnearia kilómetro 32, entrada por avenida de los Eucaliptos, edificio de logística, departamento de expedición';
          }
        }
        const context = buildValidationContext(template.compliance, data);
        const artifact = new HtmlRendererService().renderWithEvidence(template, data, true);
        const frame = document.createElement('iframe');
        document.body.append(frame);
        const doc = frame.contentDocument;
        doc.open(); doc.write(artifact.html); doc.close();
        const prepared = await prepareBrowserPrint(doc, template, context, artifact.evidence, () => true);
        const verdict = decideBrowserPrint(context, prepared.report, artifact.inputSnapshot, artifact.inputSnapshot);
        const pages = [...doc.querySelectorAll('body > .page')];
        const boxes = [];
        for (const [index, page] of pages.entries()) {
          const origin = page.getBoundingClientRect();
          for (const el of page.querySelectorAll('[data-render-element], .dc-nom, .ticket-item-name')) {
            const value = el.textContent.trim();
            if (!value || el.querySelector('svg')) continue;
            const rect = el.getBoundingClientRect();
            // Test the laid-out text as well as the authored rectangle.
            const range = doc.createRange();
            range.selectNodeContents(el);
            for (const line of range.getClientRects()) {
              if (line.width && (line.right > rect.right + 1 || line.bottom > rect.bottom + 1))
                throw Error('Text outside box: ' + value);
            }
            const id = el.getAttribute('data-render-element');
            const source = Object.values(template.sections).flatMap(s => s.elements).find(e => e.id === id);
            boxes.push({ page: index, name: source?.name ?? 'Descripción de artículo',
              role: source?.fiscalRoles?.[0] ?? (source ? undefined : 'detail.description'), value,
              rect: [rect.left-origin.left, rect.top-origin.top, rect.right-origin.left, rect.bottom-origin.top].map(v => v * 72 / 96) });
          }
        }
        return { html: doc.documentElement.outerHTML, pages: pages.length, boxes,
          ready: prepared.resourcesReady, paginationPending: prepared.paginationPending,
          failures: prepared.report.results.filter(row => row.status === 'fail').map(row => row.ruleId),
          qr: doc.querySelectorAll('svg[data-qr-modules]').length, decision: verdict.state };
      };
    ` } });
  const browser = await chromium.launch({ channel: 'chrome' });
  try {
    console.log('Chromium ' + browser.version());
    for (const roll of [false, true]) for (const long of [false, true]) {
      const name = (roll ? 'ticket-80' : 'a4') + (long ? '-largo' : '-corto');
      const page = await browser.newPage();
      await page.addScriptTag({ content: bundle.outputFiles[0].text });
      const persisted = process.argv[3];
      const savedTemplate = persisted ? JSON.parse(fs.readFileSync(
        path.join(persisted, (roll ? 'ticket-80' : 'a4') + '.template.json'), 'utf8')) : undefined;
      const result = await page.evaluate(options => window.prepare(options), { roll, long, savedTemplate });
      assert.deepEqual(result.failures, []);
      assert.equal(result.ready, true);
      assert.equal(result.paginationPending, undefined);
      assert.equal(result.decision, 'allow');
      assert.equal(result.pages, !roll && long ? 2 : 1);
      assert.equal(result.qr, result.pages);
      const descriptions = result.boxes.filter(box => box.role === 'detail.description');
      assert.equal(descriptions.length, long ? 25 : 1);
      const output = await browser.newPage();
      await output.setContent(result.html);
      await output.pdf({ path: path.join(directory, name + '.pdf'), preferCSSPageSize: true, printBackground: true, scale: 1 });
      fs.writeFileSync(path.join(directory, name + '.boxes.json'), JSON.stringify(result.boxes, null, 2) + '\n');
      console.log(name, result.pages, 'pág., QR por página, cero fallos de salida');
      await output.close();
      await page.close();
    }
  } finally { await browser.close(); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
