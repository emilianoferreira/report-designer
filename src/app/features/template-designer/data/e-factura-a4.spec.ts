import type { ReportTemplate } from '../../../core/models/template.model';
import { createReportStartingPoint } from './blank-report';
import { sampleEFacturaA4 } from './sample-e-factura-a4';
import { HtmlRendererService } from '../services/html-renderer.service';
import { buildValidationContext } from '../utils/fiscal-context';
import { FISCAL_FIELD_REQUIREMENTS } from '../utils/fiscal-rule-catalogue';
import { prepareBrowserPrint } from '../utils/prepare-browser-print';
import { decideBrowserPrint } from '../utils/print-validation-policy';

const elementsOf = ({ sections: { header, detail, footer } }: ReportTemplate) =>
  [header, detail, footer].flatMap(section => section.elements);

describe('Molde base DGI de e-Factura A4', () => {
  it('starts with unique elements, and keeps the fiscal empty and historical starts distinct', () => {
    const first = createReportStartingPoint('dgi-a4');
    const second = createReportStartingPoint('dgi-a4');
    const elements = [first, second].flatMap(template => elementsOf(template));
    expect(new Set(elements.map(element => element.id)).size).toBe(elements.length);
    expect(first.page).toEqual(jasmine.objectContaining({ width: 210, height: 297, orientation: 'portrait', dynamicHeight: false }));
    expect(first.metadata.fiscalOrigin?.recipeVersion).toBe(1);
    const empty = createReportStartingPoint('dgi-a4-empty');
    expect(empty.compliance).toEqual(first.compliance);
    expect(empty.metadata.fiscalOrigin?.recipeVersion).toBeUndefined();
    expect(elementsOf(empty).length === 0).toBeTrue();
    expect(createReportStartingPoint('a4').compliance).toBeUndefined();
    expect(createReportStartingPoint('ticket-80').compliance).toBeUndefined();
  });

  for (const count of [1, 5, 65]) {
    it(`passes the evaluable rules with ${count} items and keeps the seal on each page`, async () => {
      const renderer = new HtmlRendererService();
      const template = createReportStartingPoint('dgi-a4');
      const data = sampleEFacturaA4(count);
      if (count === 5) {
        data.fiscal!.paymentMethod = 'credit';
        delete data.fiscal!.issuerTradeName;
      }
      if (count === 65) {
        data.fiscal!.issuerName = 'Comercializadora e importadora de materiales industriales y suministros especializados del Uruguay S.A.';
        data.fiscal!.receiverAddress = 'Ruta Interbalnearia kilómetro 32, entrada por avenida de los Eucaliptos, edificio de logística, departamento de expedición';
        data.invoiceLines[20]['Articulo']['Nombre'] = 'REFERENCIA'.repeat(18);
      }
      const context = buildValidationContext(template.compliance, data);
      expect(context.diagnostics).toEqual([]);
      const declaredRoles = elementsOf(template).flatMap(element => element.fiscalRoles ?? []);
      const generatedDetail = ['detail.description', 'detail.quantity', 'detail.unit-price'];
      expect(FISCAL_FIELD_REQUIREMENTS.filter(rule => rule.applicability(context) === 'required')
        .flatMap(rule => rule.roles).filter(role => !declaredRoles.includes(role) && !generatedDetail.includes(role))).toEqual([]);

      const artifact = renderer.renderWithEvidence(template, data, true);
      const frame = document.createElement('iframe');
      document.body.append(frame);
      try {
        const doc = frame.contentDocument!;
        doc.open(); doc.write(artifact.html); doc.close();
        const prepared = await prepareBrowserPrint(doc, template, context, artifact.evidence, () => true);
        expect(prepared?.resourcesReady).toBeTrue();
        expect(prepared?.paginationPending).toBeUndefined();
        const report = prepared!.report;
        expect(report.results.filter(result => result.status === 'fail').map(result => result.ruleId + ': ' + result.message)).toEqual([]);
        expect(decideBrowserPrint(context, report, artifact.inputSnapshot, artifact.inputSnapshot).state).toBe('allow');

        const pages = Array.from(doc.querySelectorAll('body > .page'));
        expect(doc.querySelectorAll('tbody tr').length).toBe(count);
        expect(pages[0].textContent).toContain(count === 5 ? 'Crédito' : 'Contado');
        if (count === 5) expect(pages[0].textContent).not.toContain('Comercial Ejemplo');
        expect(pages.length > 1).toBe(count === 65);
        expect(doc.querySelectorAll('svg[data-qr-modules]').length).toBe(pages.length);
        expect(report.results.filter(result => result.ruleId === 'QR-03' && result.status === 'pass').length).toBe(pages.length);
        const elementWithRole = (role: string) => elementsOf(template)
          .find(element => element.fiscalRoles?.some(candidate => candidate === role))!;
        const total = `[data-render-element="${elementWithRole('totals.amount').id}"]`;
        const receiver = `[data-render-element="${elementWithRole('recipient.document').id}"]`;
        const expiry = `[data-render-element="${elementWithRole('footer.cae-expiry').id}"]`;
        expect(doc.querySelectorAll(total).length).toBe(1);
        expect(doc.querySelector(total)?.textContent).toBe(data.fiscal!.totalAmount!);
        expect(pages.at(-1)?.querySelector(expiry)?.textContent).toBe('20/11/2027');
        for (const [index, page] of pages.entries()) {
          expect(page.querySelector(receiver)?.textContent).toBe(data.fiscal!.receiverDocumentNumber!);
          if (count === 65) expect(page.querySelector('[data-render-page-label]')?.textContent).toBe(`Página ${index + 1} de ${pages.length}`);
        }
      } finally {
        frame.remove();
      }
    }, 20000);
  }
});
