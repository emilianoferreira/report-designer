import { CFE_FORMAT_SOURCE, fiscalReferenceUrl, fiscalPrintReference, fiscalRuleGroup, FiscalRuleGroup } from './fiscal-rule-catalogue';
import { confirmedPrintFailures, PrintReport } from './print-validation-policy';
import type { RuleResult, StaticFiscalReport } from './static-fiscal-rules';

export type FiscalProjectionReport = PrintReport & {
  catalogueVersion?: StaticFiscalReport['catalogueVersion'];
  obligationMatrix?: { version: string; cells?: NonNullable<StaticFiscalReport['obligationMatrix']>['cells'] };
  fieldRequirements?: StaticFiscalReport['fieldRequirements'];
};
type FiscalPresentationStatus = 'verified' | 'normative-failure' | 'technical-risk' | 'pending' | 'not-applicable';

export interface ProjectedFiscalFinding {
  finding: RuleResult;
  group: FiscalRuleGroup;
  status: FiscalPresentationStatus;
  scope: 'structure' | 'rendered-browser';
  /** Confirmation by the existing policy before checking applicability and freshness. */
  confirmed: boolean;
  reference: { url: string; locator: string; edition?: '25.2' } | undefined;
}

export interface FiscalResultProjection {
  catalogueVersion?: StaticFiscalReport['catalogueVersion'];
  matrixVersion?: string;
  obligations?: NonNullable<FiscalProjectionReport['obligationMatrix']>['cells'];
  fieldRequirements?: FiscalProjectionReport['fieldRequirements'];
  findings: ProjectedFiscalFinding[];
}

function presentationStatus(finding: RuleResult, documentedFailure: boolean): FiscalPresentationStatus {
  switch (finding.status) {
    case 'pass': return 'verified';
    case 'not-applicable': return 'not-applicable';
    case 'pending': return 'pending';
    case 'fail':
      if (finding.category === 'technical') return 'technical-risk';
      return documentedFailure ? 'normative-failure' : 'pending';
  }
}

/** Read-only projection. Consumers must check that the report belongs to their current artifact. */
export function projectFiscalResults(report: FiscalProjectionReport): FiscalResultProjection {
  const confirmedFailures = new Set(confirmedPrintFailures(report));
  const supportedScope = report.scope === 'static-browser' || report.scope === 'rendered-browser';
  return {
    catalogueVersion: report.catalogueVersion,
    matrixVersion: report.obligationMatrix?.version,
    obligations: supportedScope ? report.obligationMatrix?.cells : undefined,
    fieldRequirements: supportedScope ? report.fieldRequirements : undefined,
    findings: supportedScope ? report.results.filter(finding => finding.output === 'browser').map(finding => {
      const scope = report.scope === 'static-browser' || finding.ruleId === 'PAP-01' || finding.ruleId === 'PAP-02'
        ? 'structure' : 'rendered-browser';
      const confirmed = confirmedFailures.has(finding);
      const usesCfeFormat = finding.source === CFE_FORMAT_SOURCE;
      const locator = usesCfeFormat ? fiscalPrintReference(finding.ruleId, finding.reference) : finding.reference;
      const reference = finding.category === 'normative' && finding.source && finding.reference
        ? { url: fiscalReferenceUrl(finding.source, locator), locator,
          edition: usesCfeFormat ? '25.2' as const : undefined }
        : undefined;
      return {
        finding,
        group: fiscalRuleGroup(finding.ruleId),
        status: presentationStatus(finding, !!reference && (confirmed || scope === 'structure')),
        scope,
        confirmed,
        reference
      };
    }) : []
  };
}
