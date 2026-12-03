const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { chromium } = require('/workspace/report-designer/node_modules/@playwright/test');
const { build } = require('/workspace/report-designer/node_modules/esbuild');
const workspace = '/workspace/report-designer';

async function evaluate(browser, root) {
  const designer = path.join(root, 'src/app/features/template-designer');
  const bundle = await build({ bundle: true, write: false, platform: 'browser', logLevel: 'silent', tsconfig: path.join(root, 'tsconfig.json'),
    stdin: { resolveDir: root, loader: 'ts', contents: `
      import '@angular/compiler';
      import { HtmlRendererService } from '${designer}/services/html-renderer.service';
      import { sampleFiscalInvoice } from '${designer}/data/sample-fiscal-invoice';
      import { createReportStartingPoint } from '${designer}/data/blank-report';
      import { buildValidationContext } from '${designer}/utils/fiscal-context';
      import { prepareBrowserPrint } from '${designer}/utils/prepare-browser-print';
      import { evaluateStaticFiscalRules } from '${designer}/utils/static-fiscal-rules';
      import { decideBrowserPrint } from '${designer}/utils/print-validation-policy';
      const withoutCitations = ({source, reference, ...finding}) => finding;
      window.run = async () => {
        const cases = [];
        for (const medium of ['a4', 'ticket-80']) for (const mode of ['known', 'missing', 'conflict', 'non-cfe']) {
          const template = createReportStartingPoint(medium);
          template.compliance = { schemaVersion:'1.0', jurisdiction:'UY', output:'browser',
            cfeType: 111, medium: medium === 'a4' ? 'sheet' : 'roll' };
          const data = sampleFiscalInvoice(template.compliance, true);
          if (mode === 'missing') delete data.fiscal;
          if (mode === 'conflict') data.fiscal.cfeType = 101;
          if (mode === 'non-cfe') { data.fiscal.isCfe = false; data.isCFE = false; }
          const context = buildValidationContext(template.compliance, data);
          const snapshot = JSON.stringify({ template, data });
          const artifact = new HtmlRendererService().renderWithEvidence(template, data, true);
          const frame = document.createElement('iframe');
          document.body.append(frame);
          const doc = frame.contentDocument;
          doc.open(); doc.write(artifact.html); doc.close();
          const result = await prepareBrowserPrint(doc, template, context, artifact.evidence, () => true);
          const stat = evaluateStaticFiscalRules(template, context);
          const print = decideBrowserPrint(context, result.report, snapshot, snapshot);
          const stale = decideBrowserPrint(context, result.report, snapshot, '');
          cases.push({ medium, mode, static: stat.results.map(withoutCitations), obligations: stat.obligationMatrix,
            rendered: result.report.results.map(withoutCitations), pages: result.pages, pagination: result.paginationPending,
            print: [print.state, print.failures.map(f => f.findingId)], stale: stale.state });
          frame.remove();
        }
        return cases;
      };
    ` } });
  const page = await browser.newPage();
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const cases = await page.evaluate(() => window.run());
  await page.close();
  return cases;
}

(async () => {
  const browser = await chromium.launch({ executablePath: '/usr/bin/chromium' });
  try {
    const baseline = await evaluate(browser, readFileSync('/tmp/dgi-stage1-baseline-root', 'utf8'));
    const candidate = await evaluate(browser, workspace);
    assert.deepEqual(candidate, baseline);
    console.log('Exact parity except documentary citations for ' + candidate.length + ' cases.');
    for (const c of candidate) console.log(c.medium, c.mode, c.static.length, c.rendered.length, c.print[0], c.stale);
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
