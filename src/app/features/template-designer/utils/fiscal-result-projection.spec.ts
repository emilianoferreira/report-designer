import { createReportStartingPoint } from '../data/blank-report';
import { sampleFiscalInvoice } from '../data/sample-fiscal-invoice';
import { buildValidationContext } from './fiscal-context';
import { CFE_FORMAT_SOURCE } from './fiscal-rule-catalogue';
import { projectFiscalResults } from './fiscal-result-projection';
import { decideBrowserPrint } from './print-validation-policy';
import { evaluateStaticFiscalRules, RuleResult } from './static-fiscal-rules';
import { buildValidationFeedback } from './validation-feedback';

const template = createReportStartingPoint('a4');
template.compliance = { schemaVersion: '1.0', jurisdiction: 'UY', output: 'browser', cfeType: 111, medium: 'sheet' };
const data = sampleFiscalInvoice(template.compliance, false);

function finding(ruleId: string, fields: Partial<RuleResult> = {}): RuleResult {
  return {
    id: ruleId, ruleId, findingId: ruleId + ':1', title: ruleId, status: 'fail', category: 'normative', severity: 'error',
    output: 'browser', page: 1, evidenceIds: ['evidence'], message: 'Resultado observado', action: 'Revisar',
    source: CFE_FORMAT_SOURCE, reference: 'Representación impresa', elements: [], ...fields
  };
}

describe('Normative result projection', () => {
  it('exposes the existing versions, obligations and structural evidence for e-Factura A4', () => {
    const report = evaluateStaticFiscalRules(template, buildValidationContext(template.compliance, data));
    const projection = projectFiscalResults(report);
    expect(projection.catalogueVersion).toBe(report.catalogueVersion);
    expect(projection.matrixVersion).toBe(report.obligationMatrix?.version);
    expect(projection.obligations).toBe(report.obligationMatrix?.cells);
    expect(projection.fieldRequirements).toBe(report.fieldRequirements);
    const paper = projection.findings.find(row => row.finding.ruleId === 'PAP-01');
    expect(paper).toEqual(jasmine.objectContaining({ scope: 'structure', status: 'verified', confirmed: false }));
    expect(paper?.reference).toEqual({ url: CFE_FORMAT_SOURCE + '#page=79', locator: 'p. 79', edition: '25.2' });
    expect(projection.findings.find(row => row.finding.ruleId === 'PAP-02')?.status).toBe('not-applicable');
    expect(projection.findings.find(row => row.finding.ruleId === 'QR-01')?.status).toBe('pending');
  });

  it('preserves page and field instances and distinguishes normative failures from technical risks and pending evidence', () => {
    const first = finding('AMT-FIELD', { fieldPath: 'lines.0.amount' });
    const second = { ...first, findingId: 'AMT-FIELD:2', page: 2 };
    const overlap = finding('TEC-OVERLAP', { category: 'technical', source: '' });
    const pending = finding('REC-FIELD.name', { evidenceIds: [] });
    const undocumented = finding('POS-EXAMPLE', { source: '' });
    const foreign = finding('PAP-01', { output: 'zureo' });
    const projection = projectFiscalResults({ scope: 'rendered-browser', results: [first, second, overlap, pending, undocumented, foreign] });
    expect(projection.findings.map(row => [row.finding.findingId, row.group, row.status])).toEqual([
      [first.findingId, 'amounts', 'normative-failure'],
      [second.findingId, 'amounts', 'normative-failure'],
      [overlap.findingId, 'layout', 'technical-risk'],
      [pending.findingId, 'receiver', 'pending'],
      [undocumented.findingId, 'layout', 'pending']
    ]);
    expect(projection.findings[0].finding).toBe(first);
    expect(projection.findings[1].finding).toBe(second);
    expect(projection.findings[2].reference).toBeUndefined();
  });

  it('uses the existing policy for confirmed, missing, stale and non-CFE scenarios', () => {
    const input = [
      finding('PAP-01', { page: undefined, evidenceIds: [] }),
      finding('TEC-CLIP', { category: 'technical', source: '' }),
      finding('REC-FIELD.name', { evidenceIds: [] }),
      finding('REF-FIELD', { status: 'pending' })
    ];
    const report = { scope: 'rendered-browser', results: input };
    const context = buildValidationContext(template.compliance, data);
    const valid = decideBrowserPrint(context, report, 'current', 'current');
    expect(valid.state).toBe('block');
    expect(valid.failures).toEqual(input.slice(0, 2));
    const feedback = buildValidationFeedback(context, report, 'current', 'current');
    expect(feedback.state).toBe(valid.state);
    expect(feedback.blockingCount).toBe(valid.failures.length);
    expect(feedback.projection?.findings.length).toBe(input.length);
    expect(buildValidationFeedback(context, report, 'stale', 'current').projection).toBeUndefined();
    expect(decideBrowserPrint(context, undefined, 'current', 'current').state).toBe('refresh');

    const nonCfe = buildValidationContext(undefined, { ...data, isCFE: false, fiscal: { schemaVersion: '1.0', isCfe: false } });
    expect(buildValidationFeedback(nonCfe, report, 'current', 'current').state).toBe('allow');
    expect(buildValidationFeedback(context, { ...report, results: input.slice(2) }, 'current', 'current').state).toBe('allow');
  });
});
