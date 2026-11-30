import { HttpClient, HttpContext } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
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

@Injectable({ providedIn: 'root' })
export class ServerFiscalValidationService {
  private readonly http = inject(HttpClient);

  evaluate(template: ReportTemplate, data: InvoiceData) {
    const { compliance, page } = template;
    const fiscal = data.fiscal;
    // Send only facts used for this evaluation. Imported JSON may contain arbitrary values.
    return this.http.post<FiscalServerReport>('/api/fiscal/validation', {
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
    }, {
      context: new HttpContext().set(HANDLES_REQUEST_ERRORS, true)
    });
  }
}
