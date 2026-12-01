import { CFE_TYPES, FiscalField, FISCAL_ROLE_LABELS, ValidationContext } from '../../../core/models/fiscal.model';
import { RuleResult } from './static-fiscal-rules';
import { ReceiverPageCoverage } from './fiscal-field-evidence';
import { RECEIVER_OMISSION_RULE } from './receiver-omissions';
import type { ReceiverRequirements } from './receiver-requirements';
import { decideBrowserPrint, isContentValidationFinding } from './print-validation-policy';
import { FiscalProjectionReport, FiscalResultProjection, projectFiscalResults } from './fiscal-result-projection';

export interface FeedbackFinding {
  finding: RuleResult;
  label: string;
  target: string;
  confirmed: boolean;
  blocking: boolean;
  prominent: boolean;
  elements: RuleResult['elements'];
}
export interface FeedbackGroup {
  key: 'receiver' | 'amounts' | 'references';
  title: string;
  findings: FeedbackFinding[];
  confirmed: number;
  pending: number;
  verified: number;
}
export interface ValidationFeedback {
  state: 'allow' | 'block' | 'refresh';
  message: string;
  typeLabel: string;
  matrixVersion?: string;
  blockingCount: number;
  blockers: string[];
  scenarioInputs: string[];
  physicalReview: boolean;
  groups: FeedbackGroup[];
  projection?: FiscalResultProjection;
  receiverCoverage?: ReceiverPageCoverage[];
  receiverMode?: string;
}

const receiverModes: Record<ReceiverRequirements['branch'], string> = {
  'ruc-buyer': 'RUC del comprador',
  'final-consumer': 'Consumo final',
  export: 'Excepción por exportación',
  withholding: 'Excepción por retención o percepción',
  nonresident: 'Alternativa para entidad no residente sin RUT',
  unresolved: 'Modalidad o excepción pendiente de resolver'
};

export function findingTarget(finding: RuleResult): string {
  const path = finding.fieldPath ?? '';
  const lineTax = /^lines\.(\d+)\.taxes\.(\d+)/.exec(path);
  if (lineTax) return `Ítem ${Number(lineTax[1]) + 1} · tributo ${Number(lineTax[2]) + 1}`;
  const match = /^(lines|references|taxes|adjustments)\.(\d+)/.exec(path);
  const labels: Record<string, string> = { lines: 'Ítem', references: 'Referencia', taxes: 'Tributo', adjustments: 'Ajuste' };
  return match ? `${labels[match[1]]} ${Number(match[2]) + 1}` : '';
}
export function printFailureLabel(finding: RuleResult): string {
  return [finding.id, finding.title, findingTarget(finding), finding.page ? `página ${finding.page}` : ''].filter(Boolean).join(' · ');
}

/** Presentation only. Each consumer supplies the freshness of its own artifact, never another iframe's report. */
export function buildValidationFeedback(context: ValidationContext,
  report: FiscalProjectionReport & { receiverCoverage?: ReceiverPageCoverage[];
    receiverObligations?: ReceiverRequirements },
  artifactSnapshot: string, currentSnapshot: string): ValidationFeedback {
  const decision = decideBrowserPrint(context, report, artifactSnapshot, currentSnapshot);
  const type = context.facts.cfeType;
  const typeLabel = type.state === 'known' ? CFE_TYPES.find(candidate => candidate.value === type.value)?.label ?? `Tipo ${type.value} sin cobertura` : 'Tipo de CFE sin determinar';
  const groups: FeedbackGroup[] = [
    { key: 'receiver', title: 'Receptor', findings: [], confirmed: 0, pending: 0, verified: 0 },
    { key: 'amounts', title: 'Importes, moneda y signos', findings: [], confirmed: 0, pending: 0, verified: 0 },
    { key: 'references', title: 'Referencias', findings: [], confirmed: 0, pending: 0, verified: 0 }
  ];
  const projection = decision.state === 'refresh' ? undefined : projectFiscalResults(report);
  if (projection) {
    const blocking = new Set(decision.failures);
    for (const { finding, group: groupKey, confirmed: isConfirmed } of projection.findings) {
      if (!isContentValidationFinding(finding)) continue;
      const group = groups.find(group => group.key === groupKey);
      if (!group) continue;
      const isBlocking = blocking.has(finding);
      const confirmation = finding.ruleId === RECEIVER_OMISSION_RULE ? 'Omisión confirmada' : 'Confirmado';
      const label = isConfirmed ? `${confirmation} · ${isBlocking ? 'bloquea impresión del navegador' : 'no activa bloqueo fiscal'}` :
        finding.status === 'pass' ? finding.category === 'technical' ? 'Dato del origen verificado' : 'Verificado en este escenario' :
          finding.status === 'not-applicable' ? 'No aplica' : finding.status === 'fail' ? 'Sin confirmación suficiente · no bloquea' : 'Pendiente · no bloquea';
      group.findings.push({ finding, target: findingTarget(finding), confirmed: isConfirmed, blocking: isBlocking, label,
        prominent: finding.status === 'fail' || (finding.status === 'pending' && finding.severity === 'warning'),
        elements: finding.elements.filter((element, index, array) => array.findIndex(other => other.id === element.id && other.section === element.section) === index) });
      if (isConfirmed) group.confirmed++;
      else if (finding.status === 'pending' || finding.status === 'fail') group.pending++;
      else if (finding.status === 'pass') group.verified++;
    }
  }
  const scenarioInputs = new Set<string>();
  const addMissing = (field: FiscalField, label: string) => {
    const fact = context.facts[field];
    const invalid = context.diagnostics.some(item => item.field === field && item.kind === 'invalid-data');
    if (fact.state === 'unknown' && !invalid) scenarioInputs.add(label);
  };
  const cfe = context.facts.isCfe;
  const activeCfe = !!projection && cfe.state === 'known' && cfe.value;
  if (projection) addMissing('isCfe', 'Si el comprobante es un CFE');
  if (activeCfe) {
    addMissing('cfeType', 'Tipo de CFE');
    addMissing('series', 'Serie del comprobante');
    addMissing('number', 'Número del comprobante');
    addMissing('issueDate', 'Fecha de emisión');
    addMissing('issuerName', 'Razón social del emisor');
    addMissing('issuerRut', 'RUT del emisor');
    addMissing('issuerAddress', 'Domicilio fiscal del emisor');
    addMissing('signatureHash', 'Hash de la firma para verificar el sello');
    for (const row of report.receiverObligations?.fields ?? []) {
      if (row.field && row.applicability === 'required') addMissing(row.field, FISCAL_ROLE_LABELS[row.role]);
    }
  }
  return { blockers: decision.failures.map(printFailureLabel), scenarioInputs: [...scenarioInputs], physicalReview: activeCfe,
    state: decision.state, typeLabel, matrixVersion: report.obligationMatrix?.version, projection,
    receiverCoverage: decision.state === 'refresh' ? undefined : report.receiverCoverage,
    receiverMode: decision.state !== 'refresh' && report.receiverObligations ? receiverModes[report.receiverObligations.branch] : undefined,
    blockingCount: decision.failures.length, groups: decision.state === 'refresh' ? [] : groups.filter(group => group.findings.length),
    message: decision.state === 'refresh' ? 'El informe requiere actualización antes de imprimir.' : decision.state === 'block' ?
      `Impresión del navegador bloqueada por ${decision.failures.length} hallazgo(s) confirmado(s).` :
      'Sin fallos que bloqueen la impresión del navegador en este contexto. La cobertura puede estar incompleta.' };
}
