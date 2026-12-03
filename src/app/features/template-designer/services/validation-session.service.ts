import { LayoutProposal, LayoutSection, proposeClippedElementFit, proposeRecipeLayout } from '../utils/dgi-layout-proposal';
import { createDgiSeal, E_FACTURA_SEAL_BOX } from '../data/e-factura-a4';
import type { RuleResult } from '../utils/static-fiscal-rules';
import { mmToPx } from '../utils/coordinate-utils';
import { DOCUMENT } from '@angular/common';
import { Inject, Injectable, OnDestroy } from '@angular/core';
import { BehaviorSubject, combineLatest, Subscription } from 'rxjs';
import { InvoiceData, ReportTemplate, SectionDefinition } from '../../../core/models/template.model';
import { TemplateStateService } from './template-state.service';
import { HtmlRendererService } from './html-renderer.service';
import { SAMPLE_INVOICE_DATA, SAMPLE_INVOICE_FIFTEEN, SAMPLE_INVOICE_MULTILINE } from '../data/sample-invoice';
import { sampleETicket80 } from '../data/sample-e-ticket-80';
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
      if (template.metadata.fiscalOrigin?.profile === 'uy-eticket-80' && template.compliance?.cfeType === 101) {
        return sampleETicket80(multiline ? 5 : 1);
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

  canRestoreSeal(finding: RuleResult): boolean {
    if (finding.ruleId !== 'QR-01' || finding.status !== 'fail' || this.pending$.value ||
        !this.report$.value?.results.includes(finding)) return false;
    const { metadata, compliance, page, sections } = this.state.getCurrentTemplate();
    const a4 = metadata.fiscalOrigin?.profile === 'uy-efactura-a4' && compliance?.cfeType === 111 &&
      compliance.medium === 'sheet' && page.paperType === 'a4' && page.width === 210 && page.height === 297 && !page.dynamicHeight;
    const ticket = metadata.fiscalOrigin?.profile === 'uy-eticket-80' && compliance?.cfeType === 101 &&
      compliance.medium === 'roll' && page.paperType === 'ticket-80' && page.width === 80 && page.dynamicHeight;
    if ((!a4 && !ticket) || metadata.fiscalOrigin?.recipeVersion !== 1 ||
        compliance?.printingMode !== 'blank-paper' || page.orientation !== 'portrait') return false;
    const all = (Object.values(sections) as Array<SectionDefinition | undefined>).flatMap(section => section?.elements ?? []);
    if (all.some(element => element.type === 'qrCode' || element.fiscalRoles?.includes('security.qr'))) return false;
    const { x, y, width, height } = E_FACTURA_SEAL_BOX;
    if (x + width > page.width - page.margins.left - page.margins.right ||
        y + height > sections.footer.height) return false;
    return !sections.footer.elements.some(({ position, size }) =>
      position.x < x + width && position.x + size.width > x &&
      position.y < y + height && position.y + size.height > y);
  }

  async restoreSeal(finding: RuleResult, canEdit: () => boolean): Promise<boolean> {
    if (!canEdit() || !this.canRestoreSeal(finding)) return false;
    const current = this.state.getCurrentTemplate();
    const candidate = structuredClone(current);
    candidate.sections.footer.elements.push(createDgiSeal());
    return this.applyCheckedLayout(current, candidate, canEdit, (results, pages) =>
      ['QR-01', 'QR-02', 'QR-03', 'QR-04'].every(rule =>
        results.filter(row => row.ruleId === rule && row.status === 'pass').length === pages));
  }

  get hasRecipe(): boolean { return this.state.getCurrentTemplate().metadata.fiscalOrigin?.recipeVersion === 1; }

  proposeLayout(section: LayoutSection, finding?: RuleResult): (LayoutProposal & { generation: number }) | undefined {
    if (this.pending$.value || !this.report$.value) return;
    const base = this.state.getCurrentTemplate();
    const proposal = !finding ? proposeRecipeLayout(base, section) :
      this.report$.value.results.includes(finding) ? proposeClippedElementFit(base, finding) : undefined;
    return proposal ? { ...proposal, generation: this.generation } : undefined;
  }

  isLayoutCurrent(proposal: LayoutProposal & { generation: number }): boolean {
    return proposal.generation === this.generation && !this.pending$.value;
  }

  async applyLayout(proposal: LayoutProposal & { generation: number }, canEdit: () => boolean): Promise<boolean> {
    if (!this.isLayoutCurrent(proposal)) return false;
    const original = proposal.finding;
    return this.applyCheckedLayout(proposal.base, proposal.candidate, canEdit, results =>
      !original || !results.some(row => row.ruleId === 'TEC-CLIP' && row.status === 'fail' &&
        row.elements.some(element => element.section === proposal.section && element.id === proposal.changes[0].id)));
  }

  private async applyCheckedLayout(current: ReportTemplate, candidate: ReportTemplate, canEdit: () => boolean,
    resolved: (results: RuleResult[], pages: number) => boolean): Promise<boolean> {
    const before = this.report$.value;
    const version = this.generation;
    if (!before || this.pending$.value || this.state.getCurrentTemplate() !== current || !canEdit()) return false;
    const data = this.data(current);
    const stillCurrent = () => this.generation === version &&
      this.state.getCurrentTemplate() === current && this.report$.value === before && canEdit();
    const frame = this.createFrame(candidate);
    try {
      const doc = frame.contentDocument;
      if (!doc) return false;
      const artifact = this.renderer.renderWithEvidence(candidate, data, true);
      doc.open(); doc.write(artifact.html); doc.close();
      const prepared = await prepareBrowserPrint(doc, candidate, buildValidationContext(candidate.compliance, data),
        artifact.evidence, stillCurrent);
      if (!prepared?.resourcesReady || prepared.paginationPending || !stillCurrent()) return false;
      const results = prepared.report.results;
      if (!resolved(results, prepared.pages)) return false;

      const key = (row: RuleResult) => JSON.stringify([row.ruleId, row.page, row.fieldPath, row.elements, row.evidenceIds]);
      const previousRisks = new Set(before.results.filter(row =>
        row.status === 'fail' || row.category === 'technical' && row.severity === 'warning').map(key));
      if (results.some(row => (row.status === 'fail' || row.category === 'technical' && row.severity === 'warning') &&
        !previousRisks.has(key(row)))) return false;
      this.state.setTemplate(candidate);
      return true;
    } catch {
      return false;
    } finally {
      frame.remove();
    }
  }

  private createFrame(template: ReportTemplate): HTMLIFrameElement {
    const frame = this.document.createElement('iframe');
    frame.setAttribute('sandbox', 'allow-same-origin'); frame.setAttribute('aria-hidden', 'true'); frame.tabIndex = -1;
    frame.style.cssText = 'position:fixed;left:-20000px;top:0;width:' + mmToPx(template.page.width) + 'px;height:1000px;border:0;pointer-events:none';
    this.document.body.append(frame);
    return frame;
  }

  private async prepare(template: ReportTemplate, version: number): Promise<void> {
    const data = this.data(template);
    const artifact = this.renderer.renderWithEvidence(template, data, true);
    const frame = this.createFrame(template);
    this.frame = frame;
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
