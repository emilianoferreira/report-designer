import paper from '../../../../../contracts/fiscal-paper.json';
import { ReportTemplate } from '../../../core/models/template.model';
import { CFE_TYPES, ValidationContext } from '../../../core/models/fiscal.model';
import { ValidationFinding } from '../../../core/models/validation.model';
import { CFE_FORMAT_SOURCE, FISCAL_DEFERRED_CONTROLS, FISCAL_FIELD_REQUIREMENTS, fiscalPrintReference } from './fiscal-rule-catalogue';
import { FISCAL_OBLIGATION_MATRIX, FISCAL_MATRIX_VERSION, Obligation, obligationForContext } from './fiscal-obligation-matrix';
import { receiverRequirements } from './receiver-requirements';
import type { ReceiverRequirement, ReceiverRequirements } from './receiver-requirements';
import type { ReceiverPageCoverage } from './fiscal-field-evidence';

export type RuleStatus = 'pass' | 'fail' | 'not-applicable' | 'pending';
export interface RuleResult extends ValidationFinding {
  omission?: { coverage: ReceiverPageCoverage; requirement: ReceiverRequirement };
  id: string;
  title: string;
  status: RuleStatus;
  category: 'normative' | 'technical';
  message: string;
  action: string;
  source: string;
  reference: string;
  elements: Array<{ id: string; section: 'header' | 'detail' | 'footer' }>;
}
export interface StaticFiscalReport {
  receiverObligations?: ReceiverRequirements;
  obligationMatrix?: { version: string; cells: Array<{ id: string; obligation: Obligation }> };
  fieldRequirements?: Array<{ id: string; applicability: 'required' | 'optional' | 'pending' | 'not-applicable' }>;
  catalogueVersion: typeof paper.catalogueVersion;
  scope: 'static-browser';
  status: 'violations' | 'incomplete' | 'no-detected-failures';
  results: RuleResult[];
}
const source = CFE_FORMAT_SOURCE;
export function fitsDeclaredPaper(medium: 'sheet' | 'roll', width: number, height: number): boolean {
  if (medium === 'roll') return width >= paper.roll.minWidthMm;
  const short = Math.min(width, height), long = Math.max(width, height);
  const { minShortMm, minLongMm, maxShortMm, maxLongMm } = paper.sheet;
  return short >= minShortMm && long >= minLongMm && short <= maxShortMm && long <= maxLongMm;
}

export function evaluateStaticFiscalRules(template: ReportTemplate, context: ValidationContext): StaticFiscalReport {
  const results: RuleResult[] = [];
  const add = (id: string, title: string, status: RuleStatus, message: string, reference: string,
    action = 'Completar el contexto o revisar la evidencia indicada.', category: RuleResult['category'] = 'normative',
    elements: RuleResult['elements'] = []) => results.push({ id, ruleId: id, findingId: `${id}:${results.filter(r => r.id === id).length}`,
      severity: status === 'fail' ? 'error' : 'info', output: 'browser', evidenceIds: [], title, status, message, reference, action, category, elements,
      source: category === 'normative' ? source : '' });
  const p = template.compliance;
  const compatible = p?.schemaVersion === '1.0' && p.jurisdiction === 'UY' && p.output === 'browser';
  const supported = compatible && CFE_TYPES.some(t => t.value === p.cfeType);
  const contextProblem = context.diagnostics.length > 0;
  add('COB-01', 'Cobertura del análisis', 'pending', supported ?
    'Análisis estático del diseño. La evidencia impresa y las verificaciones manuales todavía no están disponibles.' :
    'Definí un perfil compatible y un tipo CFE del MVP para evaluar las dimensiones normativas.', 'Catálogo 0.3',
    'Completar el perfil y las verificaciones pendientes.', 'technical');
  const w = template.page.width, h = template.page.height;
  const validSize = Number.isFinite(w) && Number.isFinite(h) && w > 0 && h > 0;
  for (const medium of ['sheet', 'roll'] as const) {
    const id = medium === 'sheet' ? 'PAP-01' : 'PAP-02';
    const title = medium === 'sheet' ? 'Dimensiones de hoja' : 'Ancho de rollo';
    const reference = fiscalPrintReference(id, 'Formato de la representación impresa: papel');
    if (!supported || !p?.medium || !['sheet', 'roll'].includes(p.medium) || contextProblem || !validSize) {
      add(id, title, 'pending', 'Falta contexto inequívoco o dimensiones válidas para determinar la aplicación.', reference);
    } else if (p.medium !== medium) add(id, title, 'not-applicable', 'El soporte declarado es otro.', reference);
    else {
      const { minShortMm, minLongMm, maxShortMm, maxLongMm } = paper.sheet;
      const fits = fitsDeclaredPaper(medium, w, h);
      add(id, title, fits ? 'pass' : 'fail', `${w} × ${h} mm declarados. ` + (medium === 'roll' ?
        `Ancho mínimo de rollo: ${paper.roll.minWidthMm} mm; no se impone un largo máximo.` :
        `Hoja entre ${minLongMm} × ${minShortMm} y ${maxLongMm} × ${maxShortMm} mm, admitiendo ambas orientaciones.`), reference,
        'Revisar el tamaño del papel en Diseño. La medida física se verificará al imprimir.');
    }
  }
  for (const [id, title, reference, message] of FISCAL_DEFERRED_CONTROLS) add(id, title, 'pending', message, reference);
  add('TEC-01', 'Consistencia del contexto', contextProblem ? 'pending' : 'pass', contextProblem ?
    context.diagnostics.map(d => d.message).join(' ') : 'No se detectaron contradicciones en los datos aportados; los datos ausentes siguen desconocidos.',
    'Contrato de datos de etapa 1', 'Revisar las fuentes y el perfil; no completar datos fiscales por inferencia.', 'technical');
  add('TEC-02', 'Expresiones y recursos', 'pending', 'No se ejecutan fórmulas ni se cargan imágenes para este análisis.',
    'Alcance de etapa 2', 'Verificar su resolución en una etapa posterior.', 'technical');
  add('TEC-03', 'Vigencia del resultado', 'pass', 'Resultado calculado sobre el estado actual del molde; se recalcula al editar.',
    'Alcance de etapa 2', 'Revisar nuevamente después de cada modificación.', 'technical');
  add('TEC-04', 'Correspondencia con la salida', 'pending', 'La salida renderizada todavía no se inspecciona.',
    'Alcance de etapa 2', 'Pendiente de la etapa de validación renderizada.', 'technical');
  const ids = new Set<string>();
  for (const section of ['header', 'detail', 'footer'] as const) for (const el of template.sections[section].elements) {
    if (!el.id || ids.has(el.id)) add('TEC-ID', 'Identificador de elemento ambiguo', 'fail',
      'Un elemento no tiene identificador único; no puede localizarse de forma inequívoca.', 'Contrato del diseñador',
      'Revisar el identificador del elemento en el molde.', 'technical', [{ id: el.id, section }]);
    ids.add(el.id);
  }
  const receiver = receiverRequirements(context);
  return { catalogueVersion: paper.catalogueVersion, scope: 'static-browser', receiverObligations: receiver,
    obligationMatrix: { version: FISCAL_MATRIX_VERSION, cells: FISCAL_OBLIGATION_MATRIX.map(row => ({ id: row.id, obligation: obligationForContext(row, context, receiver) })) },
    fieldRequirements: FISCAL_FIELD_REQUIREMENTS.map(rule => ({ id: rule.id, applicability: rule.applicability(context) })),
    status: results.some(r => r.status === 'fail') ? 'violations' : results.some(r => r.status === 'pending') ? 'incomplete' : 'no-detected-failures', results };
}
