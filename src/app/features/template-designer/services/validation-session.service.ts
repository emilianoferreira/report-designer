import { mmToPx } from '../utils/coordinate-utils';
import { DOCUMENT } from '@angular/common';
import { Inject, Injectable, OnDestroy } from '@angular/core';
import { BehaviorSubject, combineLatest, Subscription } from 'rxjs';
import { InvoiceData, ReportTemplate } from '../../../core/models/template.model';
import { TemplateStateService } from './template-state.service';
import { HtmlRendererService } from './html-renderer.service';
import { SAMPLE_INVOICE_DATA, SAMPLE_INVOICE_FIFTEEN, SAMPLE_INVOICE_MULTILINE } from '../data/sample-invoice';
import { sampleEFacturaA4 } from '../data/sample-e-factura-a4';
import { sampleFiscalInvoice } from '../data/sample-fiscal-invoice';
import { buildValidationContext } from '../utils/fiscal-context';
import { RenderedFiscalReport } from '../utils/rendered-fiscal-rules';
import { prepareBrowserPrint } from '../utils/prepare-browser-print';
import { buildValidationFeedback, ValidationFeedback } from '../utils/validation-feedback';

export type ScenarioMode = 'single' | 'multi' | 'fifteen' | 'fiscal-single' | 'fiscal-multi' | 'json';
export const REPORT_SCENARIOS: ReadonlyArray<{ mode: ScenarioMode; label: string }> = [
  { mode: 'single', label: 'Ejemplo histórico · 1 artículo' },
  { mode: 'multi', label: 'Ejemplo histórico · 5 artículos' },
  { mode: 'fifteen', label: 'Ejemplo histórico · 15 artículos' },
  { mode: 'fiscal-single', label: 'CFE ficticio · 1 artículo' },
  { mode: 'fiscal-multi', label: 'CFE ficticio · 5 artículos' },
  { mode: 'json', label: 'JSON importado' }
];
/** Scoped to one designer page. Data and results never enter the persisted template. */
@Injectable()
export class ValidationSessionService implements OnDestroy {
  requestedPage?: number;
  readonly scenario$ = new BehaviorSubject<ScenarioMode>('single');
  readonly report$ = new BehaviorSubject<RenderedFiscalReport | undefined>(undefined);
  readonly feedback$ = new BehaviorSubject<ValidationFeedback | undefined>(undefined);
  readonly pagination$ = new BehaviorSubject<{ pages: number; pending?: string; resourcesReady: boolean } | undefined>(undefined);
  readonly surface$ = new BehaviorSubject<string>('');
  readonly pending$ = new BehaviorSubject(true);
  readonly failed$ = new BehaviorSubject(false);
  private imported?: InvoiceData;
  private readonly highlights = new Map<string, 'error' | 'warning'>();
  get hasImportedScenario(): boolean { return this.imported !== undefined; }
  private generation = 0;
  private interacting = false;
  private timer?: ReturnType<typeof setTimeout>;
  private frame?: HTMLIFrameElement;
  private subscription: Subscription;
  constructor(private state: TemplateStateService, private renderer: HtmlRendererService, @Inject(DOCUMENT) private document: Document) {
    this.subscription = combineLatest([state.template$, this.scenario$]).subscribe(([template]) => {
      const version = ++this.generation;
      this.invalidateResults();
      if (this.timer) clearTimeout(this.timer);
      this.frame?.remove(); this.frame = undefined;
      if (this.interacting) return;
      this.timer = setTimeout(() => void this.prepare(template, version).catch(() => {
        if (version === this.generation) this.fail();
      }), 300);
    });
  }
  data(template = this.state.getCurrentTemplate()): InvoiceData {
    const mode = this.scenario$.value;
    if (mode === 'json' && this.imported) return this.imported;
    if (mode.startsWith('fiscal')) {
      const multiline = mode === 'fiscal-multi';
      if (template.metadata.fiscalOrigin?.profile === 'uy-efactura-a4' && template.compliance?.cfeType === 111) {
        return sampleEFacturaA4(multiline ? 5 : 1);
      }
      return sampleFiscalInvoice(template.compliance, multiline);
    }
    if (mode === 'fifteen') return SAMPLE_INVOICE_FIFTEEN;
    return mode === 'multi' ? SAMPLE_INVOICE_MULTILINE : SAMPLE_INVOICE_DATA;
  }
  retry(): void { this.scenario$.next(this.scenario$.value); }

  private invalidateResults(): void {
    this.requestedPage = undefined;
    this.highlights.clear();
    this.pending$.next(true);
    this.failed$.next(false);
    this.report$.next(undefined);
    this.feedback$.next(undefined);
    this.pagination$.next(undefined);
  }

  private fail(): void {
    this.highlights.clear();
    this.report$.next(undefined);
    this.feedback$.next(undefined);
    this.surface$.next('');
    this.failed$.next(true);
    this.pending$.next(false);
  }

  select(mode: ScenarioMode): void { if (mode !== 'json' || this.imported) this.scenario$.next(mode); }
  beginInteraction(): void {
    this.interacting = true; this.generation++;
    if (this.timer) clearTimeout(this.timer);
    this.frame?.remove(); this.frame = undefined;
    this.invalidateResults();
  }
  endInteraction(): void {
    if (!this.interacting) return;
    this.interacting = false; this.scenario$.next(this.scenario$.value);
  }
  importJson(text: string): void {
    if (text.length > 2_000_000) throw new Error('El escenario supera el límite de 2 MB.');
    const data: unknown = JSON.parse(text);
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Se esperaba un objeto InvoiceData.');
    const value = data as InvoiceData;
    const record = (v: unknown) => !!v && typeof v === 'object' && !Array.isArray(v);
    if (!record(value.invoice) || !record(value.company) || !Array.isArray(value.invoiceLines) || !value.invoiceLines.every(record)) {
      throw new Error('InvoiceData requiere invoice, company e invoiceLines válidos.');
    }
    this.imported = value; this.scenario$.next('json');
  }
  affected(id: string): 'error' | 'warning' | undefined {
    return this.highlights.get(id);
  }

  private async prepare(template: ReportTemplate, version: number): Promise<void> {
    const data = this.data(template);
    const artifact = this.renderer.renderWithEvidence(template, data, true);
    const frame = this.document.createElement('iframe');
    frame.setAttribute('sandbox', 'allow-same-origin'); frame.setAttribute('aria-hidden', 'true'); frame.tabIndex = -1;
    frame.style.cssText = 'position:fixed;left:-20000px;top:0;width:' + mmToPx(template.page.width) + 'px;height:1000px;border:0;pointer-events:none';
    this.document.body.append(frame); this.frame = frame;
    try {
      const doc = frame.contentDocument;
      if (!doc) throw new Error('No se pudo abrir el documento de validación.');
      doc.open(); doc.write(artifact.html); doc.close();
      const context = buildValidationContext(template.compliance, data);
      const prepared = await prepareBrowserPrint(doc, template, context, artifact.evidence,
        () => version === this.generation && frame.isConnected && artifact.inputSnapshot ===
          JSON.stringify({ template: this.state.getCurrentTemplate(), data: this.data() }));
      if (version === this.generation) {
        if (!prepared?.resourcesReady) {
          this.fail();
          return;
        }
        this.pagination$.next({ pages: prepared.pages, pending: prepared.paginationPending, resourcesReady: prepared.resourcesReady });
        this.surface$.next('<!DOCTYPE html>\n' + doc.documentElement.outerHTML);
        const feedback = buildValidationFeedback(context, prepared.report, artifact.inputSnapshot,
          JSON.stringify({ template: this.state.getCurrentTemplate(), data: this.data() }));
        for (const row of feedback.projection?.findings ?? []) {
          const { finding, confirmed } = row;
          if (!confirmed && (finding.status !== 'pending' || finding.severity !== 'warning')) continue;
          for (const { id } of finding.elements) {
            if (confirmed || !this.highlights.has(id)) this.highlights.set(id, confirmed ? 'error' : 'warning');
          }
        }
        this.report$.next(prepared.report);
        this.feedback$.next(feedback);
      }
    } catch {
      if (version === this.generation) this.fail();
    } finally {
      frame.remove();
      if (this.frame === frame) this.frame = undefined;
      if (version === this.generation) this.pending$.next(false);
    }
  }

  ngOnDestroy(): void {
    this.generation++; this.subscription.unsubscribe();
    this.report$.next(undefined); this.feedback$.next(undefined);
    if (this.timer) clearTimeout(this.timer);
    this.frame?.remove();
  }
}
