import type { FiscalRole } from '../../../core/models/fiscal.model';
import type { ReportTemplate, TemplateElement } from '../../../core/models/template.model';
import { createElement } from '../utils/element-factory';
import { FISCAL_MATRIX_VERSION } from '../utils/fiscal-obligation-matrix';
import { createDgiSeal, fiscalText } from './e-factura-a4';

/** Domestic consumer sale on blank roll. Quantities and amounts come from the scenario. */
export function applyETicket80Profile(template: ReportTemplate): ReportTemplate {
  template.compliance = {
    schemaVersion: '1.0', jurisdiction: 'UY', output: 'browser', cfeType: 101,
    issuerRegime: 'general', operationType: 'goods', medium: 'roll', printingMode: 'blank-paper', distribution: 'sequential'
  };
  template.metadata.fiscalOrigin = { profile: 'uy-eticket-80', matrixVersion: FISCAL_MATRIX_VERSION, recipeVersion: 1 };
  template.page.margins = { top: 5, right: 5, bottom: 5, left: 5 };
  const label = (content: string, x: number, y: number, width = 70, role?: FiscalRole): TemplateElement => ({
    ...createElement('text', { x, y }, { name: content, size: { width, height: 6 } }),
    type: 'text', content, ...(role ? { fiscalRoles: [role] } : {})
  });
  const field = (name: string, path: string, role: FiscalRole, x: number, y: number,
    width = 70, height = 6, optional = false): TemplateElement => ({
    ...createElement('dataField', { x, y }, { name, size: { width, height } }),
    type: 'dataField', binding: { source: 'fiscal.' + path }, fiscalRoles: [role],
    visibility: optional ? { type: 'conditional', expression: 'fiscal.' + path } : { type: 'always' }
  });
  const frame = (name: string, y: number, width: number, height: number, role?: FiscalRole): TemplateElement => ({
    ...createElement('rectangle', { x: 0, y }, { name, size: { width, height } }),
    type: 'rectangle', shapeType: 'rectangle', fillColor: 'transparent', strokeColor: '#000000', strokeWidth: 0.25, zIndex: 0,
    ...(role ? { fiscalRoles: [role] } : {})
  });

  // The generated item table inherits its font from this new recipe's page.
  template.page.defaultFont = { ...template.page.defaultFont, size: 11.5 };
  template.sections.header.height = 118;
  template.sections.header.elements = [
    fiscalText(field('Razón social del emisor', 'issuerName', 'issuer.name', 0, 0, 70, 16), 2),
    fiscalText(field('Nombre comercial', 'issuerTradeName', 'issuer.trade-name', 0, 17, 70, 11, true), 2),
    fiscalText(field('Domicilio fiscal', 'issuerAddress', 'issuer.address', 0, 29, 70, 16), 2),
    fiscalText(field('RUT del emisor', 'issuerRut', 'issuer.rut', 0, 46)),
    fiscalText(label('e-Ticket', 0, 54, 70, 'document.type')),
    fiscalText(label('Serie', 0, 62, 24)),
    fiscalText(field('Serie', 'series', 'document.series', 25, 62, 45)),
    fiscalText(label('Número', 0, 70, 24)),
    fiscalText(field('Número', 'number', 'document.number', 25, 70, 45)),
    fiscalText(label('Pago', 0, 78, 24)),
    fiscalText({ ...createElement('formula', { x: 25, y: 78 }, { name: 'Forma de pago', size: { width: 45, height: 6 } }),
      type: 'formula', expression: "fiscal.paymentMethod === 'credit' ? 'Crédito' : (fiscal.paymentMethod === 'cash' ? 'Contado' : '')",
      format: { type: 'text' }, fiscalRoles: ['document.payment'] }),
    frame('Recuadro del receptor', 87, 66, 13, 'recipient.boundary'),
    fiscalText(label('CONSUMO FINAL', 3, 89, 60, 'recipient.label')),
    field('Documento del receptor', 'receiverDocumentNumber', 'recipient.document', 0, 101, 43, 6, true),
    field('País del documento', 'receiverCountry', 'recipient.country', 44, 101, 26, 6, true),
    fiscalText(label('Fecha de emisión', 0, 110, 34), 2),
    field('Fecha de emisión', 'issueDate', 'document.date', 35, 110, 35)
  ];

  template.sections.footer.height = 133;
  template.sections.footer.elements = [
    fiscalText(label('Moneda', 0, 0, 35), 2),
    field('Moneda', 'currency', 'totals.currency', 36, 0, 34),
    fiscalText(label('Total', 0, 7, 35), 2),
    field('Total', 'totalAmount', 'totals.amount', 36, 7, 34),
    fiscalText(label('Total a pagar', 0, 14, 35), 2),
    field('Total a pagar', 'totalPayable', 'totals.payable', 36, 14, 34),
    createDgiSeal(),
    fiscalText(label('Código de seguridad', 0, 64, 42), 2),
    field('Código de seguridad', 'securityCode', 'security.code', 43, 64, 27),
    fiscalText(label('Fecha emisor', 0, 71, 35), 2),
    field('Fecha emisor', 'issuerStartDate', 'footer.issuer-start', 36, 71, 34),
    fiscalText(label('Puede verificar comprobante en', 0, 78), 2),
    fiscalText(field('Sitio de verificación', 'verificationUrl', 'footer.verification', 0, 85), 2),
    label('CAE', 0, 92, 24),
    field('Número de CAE', 'caeNumber', 'footer.cae', 25, 92, 45),
    fiscalText(label('Rango', 0, 99, 24), 2),
    field('Inicio del CAE', 'caeFrom', 'footer.cae-range', 25, 99, 20),
    field('Fin del CAE', 'caeTo', 'footer.cae-range', 46, 99, 24),
    frame('Recuadro de vencimiento', 107, 70, 22),
    fiscalText(label('Fecha de vencimiento', 3, 109, 64)),
    fiscalText(field('Vencimiento del CAE', 'caeExpiryDate', 'footer.cae-expiry', 3, 118, 64))
  ];
  return template;
}
