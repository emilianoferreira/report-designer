import type { FiscalRole } from '../../../core/models/fiscal.model';
import type { CompanyDocumentType, FormatDefinition, ReportTemplate, TemplateElement } from '../../../core/models/template.model';
import { createElement } from '../utils/element-factory';
import { FISCAL_MATRIX_VERSION } from '../utils/fiscal-obligation-matrix';

export function supportsEFacturaStartingPoint(type: CompanyDocumentType): boolean {
  return type === 'venta_contado' || type === 'venta_credito';
}

export const E_FACTURA_SEAL_BOX = { x: 0, y: 35, width: 28, height: 28 };

export function createEFacturaSeal(): TemplateElement {
  const { x, y, width, height } = E_FACTURA_SEAL_BOX;
  return {
    ...createElement('qrCode', { x, y }, { name: 'Sello digital DGI', size: { width, height } }),
    type: 'qrCode', dataBinding: 'fiscal.qrPayload', errorCorrection: 'M', fiscalRoles: ['security.qr']
  };
}

/** e-Factura (111), A4 portrait, blank paper, domestic buyer with RUT and one VAT rate. */
export function applyEFacturaA4Profile(template: ReportTemplate, withRecipe: boolean): ReportTemplate {
  template.compliance = {
    schemaVersion: '1.0', jurisdiction: 'UY', output: 'browser',
    cfeType: 111, issuerRegime: 'general', operationType: 'goods', medium: 'sheet', printingMode: 'blank-paper', distribution: 'standard'
  };
  template.metadata.fiscalOrigin = { profile: 'uy-efactura-a4', matrixVersion: FISCAL_MATRIX_VERSION,
    ...(withRecipe ? { recipeVersion: 1 } : {}) };
  if (!withRecipe) return template;

  const date: FormatDefinition = { type: 'date', pattern: 'dd/MM/yyyy' };
  const field = (name: string, source: string, role: FiscalRole, x: number, y: number, width: number,
    height = 6, format?: FormatDefinition): TemplateElement => ({
    ...createElement('dataField', { x, y }, { name, size: { width, height } }),
    type: 'dataField', binding: { source, ...(format ? { format } : {}) }, fiscalRoles: [role]
  });
  const label = (content: string, x: number, y: number, width: number, role?: FiscalRole): TemplateElement => ({
    ...createElement('text', { x, y }, { name: content, size: { width, height: 6 } }),
    type: 'text', content, ...(role ? { fiscalRoles: [role] } : {})
  });
  const frame = (name: string, x: number, y: number, width: number, height: number, role?: FiscalRole): TemplateElement => ({
    ...createElement('rectangle', { x, y }, { name, size: { width, height } }),
    type: 'rectangle', shapeType: 'rectangle', fillColor: 'transparent', strokeColor: '#000000', strokeWidth: 0.25,
    zIndex: 0, ...(role ? { fiscalRoles: [role] } : {})
  });
  const tradeName = field('Nombre comercial', 'fiscal.issuerTradeName', 'issuer.trade-name', 0, 14, 108);
  tradeName.visibility = { type: 'conditional', expression: 'fiscal.issuerTradeName' };

  template.sections.header.height = 66;
  template.sections.header.elements = [
    field('Razón social del emisor', 'fiscal.issuerName', 'issuer.name', 0, 0, 108, 13),
    tradeName,
    field('Domicilio fiscal del emisor', 'fiscal.issuerAddress', 'issuer.address', 0, 22, 108, 13),
    field('RUT del emisor', 'fiscal.issuerRut', 'issuer.rut', 116, 0, 74),
    label('e-Factura', 116, 7, 74, 'document.type'),
    label('Serie', 116, 14, 20),
    field('Serie del comprobante', 'fiscal.series', 'document.series', 137, 14, 53),
    label('Número', 116, 21, 20),
    field('Número del comprobante', 'fiscal.number', 'document.number', 137, 21, 53),
    label('Pago', 116, 28, 20),
    { ...createElement('formula', { x: 137, y: 28 }, { name: 'Forma de pago', size: { width: 53, height: 6 } }),
      type: 'formula', expression: "fiscal.paymentMethod === 'credit' ? 'Crédito' : (fiscal.paymentMethod === 'cash' ? 'Contado' : '')",
      format: { type: 'text' }, fiscalRoles: ['document.payment'] },
    frame('Recuadro del receptor', 0, 38, 64, 20, 'recipient.boundary'),
    label('RUC COMPRADOR', 3, 40, 58, 'recipient.label'),
    field('RUT del receptor', 'fiscal.receiverDocumentNumber', 'recipient.document', 3, 48, 58),
    field('Razón social del receptor', 'fiscal.receiverName', 'recipient.name', 69, 38, 121, 12),
    field('Domicilio del receptor', 'fiscal.receiverAddress', 'recipient.address', 69, 52, 121, 12)
  ];
  template.sections.detail.elements = [
    label('Fecha de emisión', 0, 0, 38),
    field('Fecha de emisión', 'fiscal.issueDate', 'document.date', 40, 0, 43, 6, date)
  ];
  template.sections.footer.height = 93;
  template.sections.footer.elements = [
    label('Moneda', 90, 0, 38),
    field('Moneda', 'fiscal.currency', 'totals.currency', 150, 0, 40),
    label('Neto gravado', 90, 7, 58),
    field('Neto gravado', 'fiscal.taxes.0.taxableAmount', 'totals.net', 150, 7, 40),
    field('Tributo', 'fiscal.taxes.0.name', 'tax.name', 90, 14, 58),
    field('IVA', 'fiscal.taxes.0.amount', 'totals.tax', 150, 14, 40),
    label('Total', 90, 21, 58),
    field('Total', 'fiscal.totalAmount', 'totals.amount', 150, 21, 40),
    label('Total a pagar', 90, 28, 58),
    field('Total a pagar', 'fiscal.totalPayable', 'totals.payable', 150, 28, 40),
    createEFacturaSeal(),
    label('Código de seguridad', 0, 64, 52),
    field('Código de seguridad', 'fiscal.securityCode', 'security.code', 0, 71, 52),
    label('Fecha emisor', 64, 39, 45),
    field('Ingreso al régimen', 'fiscal.issuerStartDate', 'footer.issuer-start', 112, 39, 78, 6, date),
    label('Puede verificar comprobante en www.dgi.gub.uy', 64, 46, 126, 'footer.verification'),
    label('Número de CAE', 64, 53, 45),
    field('Número de CAE', 'fiscal.caeNumber', 'footer.cae', 112, 53, 78),
    label('Rango autorizado', 64, 60, 45),
    field('Inicio del rango', 'fiscal.caeFrom', 'footer.cae-range', 112, 60, 34),
    field('Fin del rango', 'fiscal.caeTo', 'footer.cae-range', 150, 60, 40),
    frame('Recuadro de vencimiento', 112, 68, 78, 23),
    label('Fecha de vencimiento', 115, 71, 72),
    field('Vencimiento del CAE', 'fiscal.caeExpiryDate', 'footer.cae-expiry', 115, 80, 72, 6, date)
  ];
  return template;
}
