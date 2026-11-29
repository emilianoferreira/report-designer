import { createReportStartingPoint } from './blank-report';
import { sampleETicket80 } from './sample-e-ticket-80';
import { HtmlRendererService } from '../services/html-renderer.service';
import { buildValidationContext } from '../utils/fiscal-context';
import { prepareBrowserPrint } from '../utils/prepare-browser-print';
import { mmToPx } from '../utils/coordinate-utils';
import { decideBrowserPrint } from '../utils/print-validation-policy';

describe('Molde base DGI e-Ticket 80 mm', () => {
  it('keeps the historical 58 and 80 mm starts independent', () => {
    for (const preset of ['ticket-58', 'ticket-80'] as const) {
      const legacy = createReportStartingPoint(preset);
      expect(legacy.compliance).toBeUndefined();
      expect(legacy.metadata.fiscalOrigin).toBeUndefined();
    }
  });

  for (const count of [1, 5, 65]) {
    it(`prepares one continuous roll for ${count} items and checks consumer identification`, async () => {
      const template = createReportStartingPoint('dgi-ticket-80');
      expect(template.compliance).toEqual(jasmine.objectContaining({ cfeType: 101, medium: 'roll' }));
      const data = sampleETicket80(count);
      const longDescription = 'DESCRIPCION'.repeat(18);
      if (count === 5) {
        data.fiscal!.currency = 'USD';
        data.fiscal!.paymentMethod = 'credit';
      }
      if (count === 65) {
        data.fiscal!.issuerAddress = 'Avenida principal de los Eucaliptos, kilómetro 20, edificio de atención al público';
        data.invoiceLines[25]['Articulo']['Nombre'] = longDescription;
        data.fiscal!.lines![25].description = longDescription;
        // Synthetic value crosses the threshold only in this scenario.
        data.fiscal!.uiValue = '1';
        data.fiscal!.receiverDocumentType = 'CI';
        data.fiscal!.receiverDocumentNumber = '12345678';
        data.fiscal!.receiverCountry = 'UY';
      }
      const context = buildValidationContext(template.compliance, data);
      expect(context.diagnostics).toEqual([]);
      const artifact = new HtmlRendererService().renderWithEvidence(template, data, true);
      const frame = document.createElement('iframe');
      document.body.append(frame);
      try {
        const doc = frame.contentDocument!;
        doc.open(); doc.write(artifact.html); doc.close();
        const result = (await prepareBrowserPrint(doc, template, context, artifact.evidence, () => true))!;
        expect(result.resourcesReady).toBeTrue();
        expect(result.pages).toBe(1);
        expect(result.paginationPending).toBeUndefined();
        expect(result.report.results.filter(row => row.status === 'fail').map(row => row.ruleId + ': ' + row.message)).toEqual([]);
        expect(decideBrowserPrint(context, result.report, artifact.inputSnapshot, artifact.inputSnapshot).state).toBe('allow');
        expect(result.report.results.filter(row => ['QR-01', 'QR-02', 'QR-03', 'QR-04'].includes(row.ruleId))
          .map(row => row.status)).toEqual(['pass', 'pass', 'pass', 'pass']);
        expect(doc.querySelector('[data-roll-paper-size]')?.textContent).toMatch(/size: 80mm [\d.]+mm/);
        expect(doc.querySelectorAll('.ticket-item').length).toBe(count);
        expect(doc.body.textContent).toContain('CONSUMO FINAL');
        const page = doc.querySelector('.page')!.getBoundingClientRect();
        expect(page.width).toBeCloseTo(mmToPx(80), 1);
        if (count === 65) {
          const item = doc.querySelectorAll<HTMLElement>('.ticket-item-name')[25];
          expect(item.textContent).toContain(longDescription);
          expect(item.scrollWidth).toBeLessThanOrEqual(item.clientWidth + 1);
          expect(item.getBoundingClientRect().height).toBeGreaterThan(32);
          expect(doc.body.textContent).toContain('12345678');
          expect(result.report.receiverObligations?.threshold.exceeded).toBeTrue();
          expect(result.report.results).toContain(jasmine.objectContaining({ ruleId: 'REC-FIELD.document', status: 'pass' }));
          expect(result.report.results).toContain(jasmine.objectContaining({ ruleId: 'REC-FIELD.country', status: 'pass' }));
          expect(page.height).toBeGreaterThan(mmToPx(750));
        } else if (count === 5) {
          expect(doc.body.textContent).toContain('Crédito');
          expect(doc.body.textContent).toContain('USD');
          expect(result.report.receiverObligations?.threshold.status).toBe('pending');
        } else {
          expect(result.report.receiverObligations?.threshold.exceeded).toBeFalse();
        }
      } finally {
        frame.remove();
      }
    }, 20000);
  }
});
