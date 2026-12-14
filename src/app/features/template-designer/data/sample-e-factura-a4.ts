import type { InvoiceData } from '../../../core/models/template.model';

/** Synthetic domestic sale. Supplies reference amounts, not a tax calculation for imported invoices. */
export function sampleEFacturaA4(lineCount: number): InvoiceData {
  const issuerRut = '211234560012';
  const total = (122 * lineCount).toFixed(2);
  const hash = 'A'.repeat(64);
  const invoiceLines = Array.from({ length: lineCount }, (_, index) => ({
    Articulo: { Codigo: 'ART-' + (index + 1), Nombre: 'Artículo de ejemplo ' + (index + 1) },
    Cantidad: 1, PrecioUnitarioNeto: 100, PrecioUnitario: 122, Descuento: 0, SubTotal: 100
  }));
  return {
    invoice: {}, company: {}, invoiceLines, isImpIncluidos: false, printSupport: { kind: 'blank' },
    fiscal: {
      schemaVersion: '1.0', isCfe: true, cfeType: 111,
      issuerRegime: 'general', operationType: 'goods',
      issuerRut, issuerName: 'Empresa emisora de ejemplo S.A.', issuerTradeName: 'Comercial Ejemplo',
      issuerAddress: 'Av. 18 de Julio 1234, Montevideo',
      receiverName: 'Empresa receptora de ejemplo S.A.', receiverAddress: 'Colonia 567, Montevideo',
      receiverDocumentType: 'RUT', receiverDocumentNumber: '219876540012',
      finalConsumer: false, exportOperation: false, receiverNonResidentWithoutRut: false,
      receiverSectorException: false, professionalSecrecy: false, hasWithholdingsOrPerceptions: false,
      series: 'A', number: '16', issueDate: '2026-11-20', signatureDate: '2026-11-20',
      paymentMethod: 'cash', currency: 'UYU', netAmount: (100 * lineCount).toFixed(2),
      totalAmount: total, totalPayable: total,
      taxes: [{ kind: 'vat', name: 'IVA tasa básica', rate: '22', taxableAmount: (100 * lineCount).toFixed(2),
        amount: (22 * lineCount).toFixed(2) }],
      signatureHash: hash, securityCode: hash.slice(0, 6),
      qrPayload: 'https://www.efactura.dgi.gub.uy/consultaQR/cfe?' +
        [issuerRut, 111, 'A', '16', total, '20/11/2026', hash].join(','),
      issuerStartDate: '2020-01-01', caeNumber: '90000000001', caeFrom: '1', caeTo: '1000', caeExpiryDate: '2027-11-20',
      references: [], referencesComplete: true,
      lines: invoiceLines.map(line => ({ operationType: 'goods', description: line.Articulo.Nombre,
        quantity: '1', unitPrice: '100.00', amount: '100.00', discountAmount: '0', billingIndicator: 3 }))
    }
  };
}
