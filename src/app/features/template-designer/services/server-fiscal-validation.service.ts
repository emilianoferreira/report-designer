import { HttpClient, HttpContext } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map } from 'rxjs';
import paper from '../../../../../contracts/fiscal-paper.json';
import { CFE_TYPES } from '../../../core/models/fiscal.model';
import { fitsDeclaredPaper } from '../utils/static-fiscal-rules';
import type { InvoiceData, ReportTemplate } from '../../../core/models/template.model';
import { HANDLES_REQUEST_ERRORS } from '../../../core/auth/auth.interceptor';

type FiscalServerStatus = 'pass' | 'fail' | 'pending' | 'not-applicable';

export interface FiscalServerReport {
  schemaVersion: '1.0';
  scope: 'server-declared-design';
  catalogueVersion: string;
  status: 'violations' | 'incomplete' | 'not-applicable';
  findings: {
    ruleId: string;
    status: FiscalServerStatus;
    category: 'normative' | 'technical';
    title: string;
    message: string;
    source: string | null;
    reference: string | null;
  }[];
}

const missing = (value: unknown) =>
  value == null || typeof value === 'string' && !value.trim();
const flag = (value: unknown) =>
  missing(value) ? undefined : typeof value === 'boolean' ? value : 'invalid';
const typeCode = (value: unknown) =>
  missing(value) ? undefined : typeof value === 'number' && Number.isSafeInteger(value) ? value : 'invalid';

function validationRequest(template: ReportTemplate, data: InvoiceData) {
  const { compliance, page } = template;
  const fiscal = data.fiscal;
  // Send only facts used for this evaluation. Imported JSON may contain arbitrary values.
  return {
    schemaVersion: '1.0',
    page: {
      width: Number.isFinite(page.width) ? page.width : undefined,
      height: Number.isFinite(page.height) ? page.height : undefined
    },
    profile: compliance === undefined ? undefined : {
      schemaVersion: compliance?.schemaVersion === '1.0' ? '1.0' : 'invalid',
      output: compliance?.output === 'browser' ? 'browser' : 'invalid',
      jurisdiction: compliance?.jurisdiction === 'UY' ? 'UY' : 'invalid',
      medium: compliance?.medium === 'sheet' || compliance?.medium === 'roll' ? compliance.medium : undefined,
      cfeType: typeCode(compliance?.cfeType)
    },
    fiscal: fiscal === undefined ? undefined : {
      schemaVersion: fiscal?.schemaVersion === '1.0' ? '1.0' : 'invalid',
      isCfe: flag(fiscal?.isCfe),
      cfeType: typeCode(fiscal?.cfeType)
    },
    legacyIsCfe: flag(data.isCFE)
  };
}

type ValidationRequest = ReturnType<typeof validationRequest>;

export class InvalidFiscalServerReport extends Error {}

function expectedPaperStatus(request: ValidationRequest, medium: 'sheet' | 'roll'): FiscalServerStatus {
  const { fiscal, profile, page, legacyIsCfe } = request;
  const current = fiscal?.isCfe;
  if ((fiscal && fiscal.schemaVersion !== '1.0') || current === 'invalid' || legacyIsCfe === 'invalid' ||
      (current !== undefined && legacyIsCfe !== undefined && current !== legacyIsCfe)) return 'pending';
  const isCfe = current ?? legacyIsCfe;
  if (isCfe === false && fiscal?.cfeType === undefined && profile?.cfeType === undefined) return 'not-applicable';
  if (isCfe !== true || profile?.schemaVersion !== '1.0' || profile.jurisdiction !== 'UY' || profile.output !== 'browser' ||
      !CFE_TYPES.some(type => type.value === fiscal?.cfeType) || profile.cfeType !== fiscal?.cfeType ||
      !profile.medium || !page.width || !page.height || page.width <= 0 || page.height <= 0) return 'pending';
  if (profile.medium !== medium) return 'not-applicable';
  return fitsDeclaredPaper(medium, page.width, page.height) ? 'pass' : 'fail';
}

const record = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const nonEmpty = (value: unknown) => typeof value === 'string' && value.trim().length > 0;

function isCurrentReport(value: unknown, request: ValidationRequest): value is FiscalServerReport {
  if (!record(value) || value['schemaVersion'] !== '1.0' || value['scope'] !== 'server-declared-design' ||
      value['catalogueVersion'] !== paper.catalogueVersion || !Array.isArray(value['findings'])) return false;
  const sheet = expectedPaperStatus(request, 'sheet');
  const roll = expectedPaperStatus(request, 'roll');
  const excluded = sheet === 'not-applicable' && roll === 'not-applicable';
  const coverage = excluded ? 'not-applicable' : 'pending';
  const status = excluded ? 'not-applicable' : sheet === 'fail' || roll === 'fail' ? 'violations' : 'incomplete';
  if (value['status'] !== status) return false;

  const required = new Map<string, FiscalServerStatus>([
    ['PAP-01', sheet], ['PAP-02', roll], ['COB-REP', coverage], ['COB-FIS', coverage]
  ]);
  for (const row of value['findings']) {
    if (!record(row)) return false;
    const id = row['ruleId'];
    if (typeof id !== 'string' || !required.has(id) || row['status'] !== required.get(id) ||
        !nonEmpty(row['title']) || !nonEmpty(row['message'])) return false;
    const normative = id === 'PAP-01' || id === 'PAP-02';
    if (row['category'] !== (normative ? 'normative' : 'technical') ||
        row['source'] !== (normative ? paper.source : null) ||
        row['reference'] !== (normative ? paper.reference : null)) return false;
    required.delete(id);
  }
  return required.size === 0;
}

@Injectable({ providedIn: 'root' })
export class ServerFiscalValidationService {
  private readonly http = inject(HttpClient);

  evaluate(template: ReportTemplate, data: InvoiceData) {
    const request = validationRequest(template, data);
    return this.http.post<unknown>('/api/fiscal/validation', request, {
      context: new HttpContext().set(HANDLES_REQUEST_ERRORS, true)
    }).pipe(map(value => {
      if (!isCurrentReport(value, request)) throw new InvalidFiscalServerReport();
      return value;
    }));
  }
}
