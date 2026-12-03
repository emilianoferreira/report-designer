import type { InvoiceData } from '../../../core/models/template.model';
import { sampleEFacturaA4 } from './sample-e-factura-a4';

export function sampleETicket80(lineCount: number): InvoiceData {
  const data = sampleEFacturaA4(lineCount);
  const fiscal = data.fiscal!;
  delete fiscal.receiverName;
  delete fiscal.receiverAddress;
  delete fiscal.receiverDocumentType;
  delete fiscal.receiverDocumentNumber;
  for (const [index, line] of data.invoiceLines.entries()) {
    line['SubTotal'] = line['PrecioUnitario'];
    fiscal.lines![index].unitPrice = '122.00';
    fiscal.lines![index].amount = '122.00';
  }
  return { ...data, isImpIncluidos: true, fiscal: {
    ...fiscal, cfeType: 101, finalConsumer: true, verificationUrl: 'https://ejemplo.invalid',
    uiValue: '6.00', uiValueDate: '2025-12-31', uiValueSource: 'Valor de ejemplo',
    qrPayload: fiscal.qrPayload!.replace(',111,', ',101,')
  } };
}
