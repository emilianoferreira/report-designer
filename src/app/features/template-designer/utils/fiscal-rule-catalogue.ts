import paper from '../../../../../contracts/fiscal-paper.json';
import { FiscalField, FiscalRole, ValidationContext } from '../../../core/models/fiscal.model';
import { supportsFiscalBrowserRules } from './fiscal-context';
import { receiverRequirements } from './receiver-requirements';

export const CFE_FORMAT_SOURCE = paper.source;
export const BODY_REFERENCE = 'p. 83, Cuerpo del comprobante';
export const NOTES_REFERENCE = BODY_REFERENCE + ' · Datos de referencia: zona F, pp. 65–69';
const ADJUSTMENTS_REFERENCE = BODY_REFERENCE + ' · Datos: totales (A), detalle (B) y descuentos o recargos globales (D, pp. 60–63)';

/** Printed page numbers in edition 25.2 coincide with the PDF viewer's one-based pages. */
export function fiscalReferenceUrl(source: string, locator: string): string {
  const page = /^pp?\. (\d+)/.exec(locator)?.[1];
  return source === CFE_FORMAT_SOURCE && page ? source + '#page=' + page : source;
}
export interface FiscalFieldRequirement {
  id: string;
  roles: FiscalRole[];
  source: string;
  reference: string;
  scope: 'printed-cfe';
  condition: string;
  dependencies: FiscalField[];
  applicability(context: ValidationContext): 'required' | 'optional' | 'pending' | 'not-applicable';
}
const known = (context: ValidationContext, field: FiscalField): unknown => {
  const fact = context.facts[field];
  return fact.state === 'known' ? fact.value : undefined;
};
const requirement = (id: string, roles: FiscalRole[], reference: string, condition: string,
  dependencies: FiscalField[], decide: FiscalFieldRequirement['applicability']): FiscalFieldRequirement => ({
  id, roles, source: CFE_FORMAT_SOURCE, reference, scope: 'printed-cfe', condition,
  dependencies: ['isCfe', 'cfeType', ...dependencies],
  applicability(context) {
    if (known(context, 'isCfe') === false) return 'not-applicable';
    if (!supportsFiscalBrowserRules(context)) return 'pending';
    return decide(context);
  }
});
/** Presence obligations only. A required role does not mean a field is printed or valid.
 * Unlisted obligations remain in the existing deferred catalogue, not implicitly optional.
 */
export const FISCAL_FIELD_REQUIREMENTS: readonly FiscalFieldRequirement[] = [
  requirement('ID-01.name', ['issuer.name'], 'p. 81, Identificación del emisor', 'Todos los CFE soportados', [], () => 'required'),
  requirement('ID-01.address', ['issuer.address'], 'p. 81, Identificación del emisor', 'Todos los CFE soportados', [], () => 'required'),
  requirement('ID-01.trade-name', ['issuer.trade-name'], 'p. 81, Identificación del emisor', 'Nombre comercial cuando exista', ['issuerTradeName'], c => known(c, 'issuerTradeName') === undefined ? 'pending' : 'required'),
  requirement('ID-02.identity', ['issuer.rut', 'document.type', 'document.series', 'document.number'], 'p. 81, Identificación del comprobante', 'Todos los CFE soportados', [], () => 'required'),
  requirement('CON-01.date', ['document.date'], 'p. 83, Fecha', 'Todos los CFE soportados', [], () => 'required'),
  requirement('REC-01.identity', ['recipient.name', 'recipient.document', 'recipient.address'], 'p. 82, Identificación del receptor',
    'Identificación en operaciones entre contribuyentes; secreto profesional admite traslado a adenda',
    ['finalConsumer', 'professionalSecrecy', 'receiverSectorException', 'receiverDocumentType', 'receiverNonResidentWithoutRut'], c => {
      const receiver = receiverRequirements(c);
      const identity = receiver.fields.filter(field => ['recipient.name', 'recipient.document', 'recipient.address'].includes(field.role));
      return identity.every(field => field.applicability === 'required') ? 'required' : 'pending';
    }),
  requirement('REG-01.exemption', ['issuer.regime-legend', 'issuer.exemption-basis'], 'p. 81, Identificación del emisor',
    'Contribuyente exonerado; exoneraciones parciales requieren evaluación específica', ['issuerRegime', 'partialExemption'], c => {
      const regime = known(c, 'issuerRegime');
      if (regime === undefined) return 'pending';
      if (regime !== 'exempt') return 'not-applicable';
      return known(c, 'partialExemption') === false ? 'required' : 'pending';
    }),
  requirement('CON-02.description', ['detail.description'], 'p. 83, Mercaderías o servicios', 'Detalle de la operación; e-Resguardo identifica tributos', [], c => known(c, 'cfeType') === 182 ? 'not-applicable' : 'required'),
  requirement('CON-02.quantity-price', ['detail.quantity', 'detail.unit-price'], 'p. 83, Mercaderías o servicios', 'En servicios pueden omitirse; operación mixta requiere evaluar cada ítem', ['operationType'], c => {
    if (known(c, 'cfeType') === 182) return 'not-applicable';
    if (known(c, 'cfeType') === 181) return 'pending'; // Quantity and price have different obligations.
    const operation = known(c, 'operationType');
    return operation === 'services' ? 'optional' : operation === 'goods' ? 'required' : 'pending';
  }),
  requirement('REF-01.notes', ['reference.type', 'reference.series', 'reference.number'], NOTES_REFERENCE, 'Notas requieren referencia; la identificación y razón dependen de referencia global', ['references'], c => {
    if (![102, 103, 112, 113].includes(known(c, 'cfeType') as number)) return 'pending';
    const refs = known(c, 'references');
    return Array.isArray(refs) && refs.length > 0 && refs.every(r => r.global === false) ? 'required' : 'pending';
  }),
  requirement('QR-01.symbol', ['security.qr'], 'p. 84, Sello digital', 'Todos los CFE soportados', [], () => 'required'),
  requirement('PIE-02.cae', ['footer.cae', 'footer.cae-range', 'footer.cae-expiry'], 'p. 84, CAE', 'Todos los CFE soportados', [], () => 'required'),
  requirement('ADE-02.mandatory', ['adenda.mandatory'], 'p. 85, Adenda impresa · Datos: zona J, p. 74', 'Depende de constancias sectoriales y ubicaciones expresamente previstas', ['sector', 'professionalSecrecy'], () => 'pending')
];

/** The agreed catalogue remains visible even where static evidence cannot decide.
 * No role, binding or font size is accepted as proof of printed contents.
 */
const deferredControls: Array<[string, string, string, string]> = [
  ['LEG-01', 'Borde sin letras de 5 mm', 'p. 80', 'Requiere medir las letras impresas; la caja del elemento no prueba sus límites.'],
  ['LEG-02', 'Altura de caracteres', 'pp. 80–85', 'Revisión manual de altura real; los puntos CSS no prueban milímetros de caracteres.'],
  ['LEG-03', 'Interlineado simple', 'p. 80', 'Revisión manual del interlineado efectivo.'],
  ['LEG-04', 'Color negro y legibilidad', 'pp. 79–80', 'Requiere contenido y estilos efectivos; se admiten las excepciones de logo y fondo.'],
  ['DIS-01', 'Distribución y secuencia de bloques', 'pp. 80–84', 'Requiere identificar bloques efectivos; la alternativa secuencial también es admisible.'],
  ['DIS-02', 'Dimensión del logo', 'p. 80', 'Revisión manual del límite de un quinto, sin imponer una interpretación geométrica.'],
  ['ID-01', 'Identificación del emisor', 'p. 81', 'Requiere datos y contenido efectivamente impreso.'],
  ['ID-02', 'Tipo, RUT, serie, número y pago', 'p. 81', 'Requiere denominación y datos impresos; el código CFE aislado no prueba su denominación.'],
  ['ID-03', 'Datos preimpresos', 'p. 81', 'Requiere evidencia del soporte preimpreso declarado.'],
  ['REC-01', 'Identificación del receptor de e-Factura', 'p. 82', 'Requiere condición del receptor y datos efectivos.'],
  ['REC-02', 'Recuadro CONSUMO FINAL', 'p. 82', 'Requiere contenido, recuadro y condición del documento.'],
  ['REC-03', 'Identificación por umbral en UI', 'pp. 82 y 90', 'El umbral es mayor a 5.000 UI netas; requiere UI del cierre del año anterior y excepciones del receptor.'],
  ['REC-04', 'Identificación por retenciones/percepciones', 'pp. 82 y 90', 'Requiere conocer retenciones/percepciones e identificación, cualquiera sea el importe.'],
  ['REG-01', 'Exoneración y norma legal', 'p. 81', 'Requiere régimen y norma de exoneración efectivos.'],
  ['REG-02', 'Leyenda IVA mínimo', 'p. 81', 'Requiere régimen y leyenda efectiva.'],
  ['REG-03', 'Leyenda monotributo', 'p. 81', 'Requiere régimen y leyenda efectiva.'],
  ['REG-04', 'Leyenda monotributo social MIDES', 'p. 81', 'Requiere régimen y leyenda efectiva.'],
  ['REG-05', 'Recuadro y ubicación del régimen', 'p. 81', 'Requiere recuadro impreso de 40 × 10 mm, ubicación y caracteres de 3 mm.'],
  ['REG-06', 'Menciones de IVA mínimo y excepciones', 'p. 83', 'Requiere conocer las excepciones de la operación y su contenido.'],
  ['REG-07', 'Menciones de IVA en monotributo', 'Cita específica de monotributo pendiente de cotejo', 'La mención de IVA mínimo en p. 83 no resuelve las excepciones de este régimen.'],
  ['CON-01', 'Fecha de emisión', 'p. 83', 'Requiere fecha del documento y contenido efectivo.'],
  ['CON-02', 'Detalle de bienes y servicios', 'p. 83', 'Los servicios pueden omitir cantidad y precio unitario; requiere detalle efectivo.'],
  ['CON-03', 'Totales e IVA por tasa', 'p. 83', 'Requiere importes, tasas y excepciones por tipo y régimen.'],
  ['CON-04', 'Moneda y total a pagar', 'p. 83', 'Si total y total a pagar coinciden puede imprimirse un solo importe; requiere datos efectivos.'],
  ['REF-01', 'Necesidad de referencias', NOTES_REFERENCE, 'Requiere tipo y operación: notas, cobranza propia y otros supuestos condicionados.'],
  ['REF-02', 'Referencia global y razón', NOTES_REFERENCE, 'Requiere razón cuando no pueden identificarse documentos; no sustituye el límite de referencias.'],
  ['QR-01', 'QR de consulta', 'p. 84', 'Un rol o un elemento QR no prueba la presencia de un símbolo válido impreso.'],
  ['QR-02', 'Dimensiones y margen del QR', 'p. 84', 'Requiere medir símbolo y margen por separado; no interpolar entre los extremos normativos.'],
  ['QR-03', 'Contenido del QR', 'p. 84', 'Requiere tipo, importe aplicable, fecha de firma y hash completo; no derivarlos del código de seguridad.'],
  ['QR-04', 'Leyenda y código de seguridad', 'p. 84, Sello digital', 'Verificar la leyenda completa o abreviada y los seis primeros caracteres del hash debajo del QR.'],
  ['PIE-01', 'Ingreso y sitio de verificación', 'p. 84', 'Requiere ingreso o resolución aplicable y sitio según el tipo CFE.'],
  ['PIE-02', 'CAE, rango y vencimiento', 'p. 84', 'Requiere datos efectivos, recuadro y ubicación del vencimiento.'],
  ['PIE-03', 'Leyenda de IVA', 'p. 84', 'Requiere conocer su aplicabilidad e impresión.'],
  ['ADE-01', 'Separación de ADENDA', 'p. 85', 'Requiere contenido, rótulo y separación impresa; se admiten las alternativas del catálogo.'],
  ['ADE-02', 'Constancias obligatorias', 'p. 85, Adenda impresa · Datos: zona J, p. 74', 'Requiere conocer las constancias y ubicaciones especiales de la operación.'],
  ['EXC-01', 'Secreto profesional', 'pp. 82 y 85', 'Requiere declaración y tratamiento de la identificación en adenda.'],
  ['EXT-01', 'Papel, gramaje y resolución', 'p. 79', 'Verificación externa del papel e impresora.'],
  ['EXT-02', 'Papel térmico y disponibilidad web', 'p. 79', 'Verificación externa según tipo CFE y plazo aplicable.'],
  ['EXT-03', 'Multipágina', 'p. 80', 'Requiere comprobar los saltos, la numeración y los datos repetidos en la salida.']
];
const adjustments = [
  'Descuento del ítem: B.13; porcentaje solo no sustituye importe',
  'Recargo del ítem: B.17; porcentaje solo no sustituye importe',
  'Ajustes globales: D.5 y D.6; distinguir descuento y recargo',
  'Agrupación por indicador o total; sustitución de importes de ítem requiere revisión manual',
  'Signo de importes con indicador 7; NC no implica todos los importes negativos',
  'Signo de ajustes con D.7; evitar una interpretación de doble signo',
  'Monto no facturable A.129; se admite etiqueta conceptual y cero no es ausencia',
  'Nombre e importe de retención/percepción A.127 y A.128; no inventar glosas',
  'Totales A.125 y A.125.1 separados cuando correspondan',
  'Constancia sectorial B.22.1 cuando sea obligatoria',
  'B.20–B.23 no son universalmente obligatorios en la impresión'
];
const references = [
  'Tipo en palabras, serie y número asociados; referencia global excluida',
  'Razón F.6 obligatoria global; si se informa en referencia identificada debe imprimirse',
  'Documentos sin codificación: conservar identificación; suficiencia del texto requiere revisión manual',
  'Fecha F.7 opcional en MVP; si se informa debe imprimirse; global excluida',
  'Importe F.8 si aplica y se informa; cero válido y parcial no equivale al total original',
  'Moneda F.9 del documento original si aplica y se informa; no inferir por símbolo ambiguo',
  'F.1, F.2 y F.10 no son universalmente obligatorios en la impresión',
  'Conservar y asociar todas las referencias informadas sin mezclar ni recortar'
];
for (const [prefix, titles, ref] of [['CON-05', adjustments, ADJUSTMENTS_REFERENCE], ['REF-03', references, NOTES_REFERENCE]] as const) {
  titles.forEach((title, i) => deferredControls.push([`${prefix}.${String(i + 1).padStart(2, '0')}`, title, ref,
    'Requiere datos completos y evidencia impresa. Ausencia en el origen se diagnostica por separado; no demuestra una omisión del molde.']));
}

export const FISCAL_DEFERRED_CONTROLS: ReadonlyArray<readonly [string, string, string, string]> = deferredControls;

export type FiscalRuleGroup = 'issuer' | 'identification' | 'receiver' | 'detail' | 'amounts' |
  'references' | 'fiscal-information' | 'adenda' | 'layout';

const ruleGroups: Readonly<Record<string, FiscalRuleGroup>> = {
  'ID-01': 'issuer', 'ID-03': 'issuer',
  ID: 'identification', 'CON-01': 'identification', 'POS-ISSUER-ORDER': 'issuer', 'POS-DOCUMENT-ORDER': 'identification',
  REC: 'receiver', EXC: 'receiver',
  'CON-02': 'detail',
  CON: 'amounts', AMT: 'amounts',
  REF: 'references',
  REG: 'fiscal-information', QR: 'fiscal-information', PIE: 'fiscal-information',
  'POS-QR-CODE': 'fiscal-information', 'POS-CAE-RANGE': 'fiscal-information',
  ADE: 'adenda', 'POS-ADENDA': 'adenda'
};

/** Presentation grouping only. Unclassified controls remain visible under general layout and coverage. */
export function fiscalRuleGroup(ruleId: string): FiscalRuleGroup {
  const family = ruleId.split('.')[0];
  const separator = family.indexOf('-');
  const prefix = separator < 0 ? family : family.slice(0, separator);
  if (family.startsWith('POS-ADENDA-')) return 'adenda';
  if (Object.prototype.hasOwnProperty.call(ruleGroups, family)) return ruleGroups[family];
  return Object.prototype.hasOwnProperty.call(ruleGroups, prefix) ? ruleGroups[prefix] : 'layout';
}

// Printed page labels in the official PDF. Keep legacy citations for controls without a verified locator here.
const printedPages = new Map<string, string>([
  ['PAP-01', paper.reference],
  ['PAP-02', paper.reference],
  ...FISCAL_DEFERRED_CONTROLS
    .map(([id, , reference]): [string, string] => [id, reference])
]);

export function fiscalPrintReference(ruleId: string, legacyReference: string): string {
  return printedPages.get(ruleId) ?? legacyReference;
}
