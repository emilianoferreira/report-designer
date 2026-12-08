import { HttpErrorResponse } from '@angular/common/http';
import type { LayoutSection } from '../../utils/dgi-layout-proposal';
import { AuthService } from '../../../../core/auth/auth.service';
import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, ElementRef, EventEmitter, Output, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { finalize, skip, takeUntil, timeout } from 'rxjs';
import { FormsModule } from '@angular/forms';
import { ValidationSessionService, ScenarioMode, REPORT_SCENARIOS } from '../../services/validation-session.service';
import { TemplateStateService } from '../../services/template-state.service';
import { FiscalServerReport, InvalidFiscalServerReport, ServerFiscalValidationService } from '../../services/server-fiscal-validation.service';
import { SelectionService } from '../../services/selection.service';
import { RuleResult } from '../../utils/static-fiscal-rules';
import { FiscalRuleGroup } from '../../utils/fiscal-rule-catalogue';
import { ProjectedFiscalFinding } from '../../utils/fiscal-result-projection';
import { findingTarget } from '../../utils/validation-feedback';
import { ValidationFeedbackComponent } from '../validation-feedback/validation-feedback.component';

const sections: ReadonlyArray<{ key: FiscalRuleGroup; label: string }> = [
  { key: 'issuer', label: 'Emisor' },
  { key: 'identification', label: 'Identificación' },
  { key: 'receiver', label: 'Receptor' },
  { key: 'detail', label: 'Detalle' },
  { key: 'amounts', label: 'Totales y tributos' },
  { key: 'references', label: 'Referencias' },
  { key: 'fiscal-information', label: 'Información fiscal' },
  { key: 'adenda', label: 'Adenda' },
  { key: 'layout', label: 'Distribución' }
];

type Filter = 'issues' | 'all' | 'violations' | 'warnings' | 'pending' | 'verified';
type Status = ProjectedFiscalFinding['status'] | 'warning';

function panelStatus(row: ProjectedFiscalFinding): Status {
  return row.status === 'pending' && row.finding.severity === 'warning' ? 'warning' : row.status;
}

function matchesFilter(status: Status, filter: Filter): boolean {
  switch (filter) {
    case 'all': return true;
    case 'issues': return status === 'normative-failure' || status === 'technical-risk' || status === 'warning';
    case 'violations': return status === 'normative-failure';
    case 'warnings': return status === 'technical-risk' || status === 'warning';
    case 'pending': return status === 'pending' || status === 'warning';
    case 'verified': return status === 'verified';
  }
}

@Component({
  selector: 'app-design-validation', standalone: true, imports: [FormsModule, ValidationFeedbackComponent],
  templateUrl: './design-validation.component.html', styleUrl: './design-validation.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class DesignValidationComponent {
  @Output() readonly showPreview = new EventEmitter<void>();
  @Output() readonly locateElement = new EventEmitter<RuleResult['elements'][number]>();
  readonly session = inject(ValidationSessionService);
  readonly scenarios = REPORT_SCENARIOS;
  private readonly auth = inject(AuthService);
  readonly repairPending = signal(false);
  readonly repairMessage = signal('');
  readonly layoutReview = signal<ReturnType<ValidationSessionService['proposeLayout']>>(undefined);
  readonly sectionLabel: Record<LayoutSection, string> = { header: 'Encabezado', detail: 'Detalle', footer: 'Pie' };
  canEdit(): boolean { return !this.auth.leavingSession && this.auth.session?.role === 'editor'; }
  private readonly selection = inject(SelectionService);
  private readonly state = inject(TemplateStateService);
  private readonly serverValidation = inject(ServerFiscalValidationService);
  private readonly destroyRef = inject(DestroyRef);
  readonly serverPending = signal(false);
  readonly serverResult = signal<FiscalServerReport | undefined>(undefined);
  readonly serverError = signal<'unavailable' | 'invalid' | undefined>(undefined);
  readonly serverStatusLabels = {
    pass: 'Correcto', fail: 'Incumplimiento', pending: 'Pendiente de verificar', 'not-applicable': 'No aplica'
  };

  private readonly cdr = inject(ChangeDetectorRef);
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');
  readonly feedback = toSignal(this.session.feedback$);
  readonly visibleLayoutReview = computed(() => {
    const proposal = this.layoutReview();
    return proposal && this.feedback() && this.session.isLayoutCurrent(proposal) ? proposal : undefined;
  });
  readonly pending = toSignal(this.session.pending$, { initialValue: true });
  readonly failed = toSignal(this.session.failed$, { initialValue: false });
  readonly scenario = toSignal(this.session.scenario$, { initialValue: 'single' });
  readonly selectedIds = toSignal(this.selection.selectedIds$);
  readonly activeSection = toSignal(this.selection.activeSection$);
  readonly selectedOnly = signal(false);
  readonly filter = signal<Filter>('issues');
  readonly statusLabels: Record<Status, string> = {
    verified: 'Correcto', 'normative-failure': 'Incumplimiento', 'technical-risk': 'Riesgo técnico',
    warning: 'Advertencia pendiente', pending: 'Pendiente de verificar', 'not-applicable': 'No aplica'
  };
  readonly findingTarget = findingTarget;
  readonly currentRows = computed(() => this.feedback()?.projection?.findings ?? []);
  readonly counts = computed(() => {
    const counts = { verified: 0, violations: 0, warnings: 0, pending: 0 };
    for (const row of this.currentRows()) {
      const status = panelStatus(row);
      if (status === 'verified') counts.verified++;
      if (status === 'normative-failure') counts.violations++;
      if (status === 'technical-risk' || status === 'warning') counts.warnings++;
      if (status === 'pending' || status === 'warning') counts.pending++;
    }
    return counts;
  });
  readonly groups = computed(() => {
    const filter = this.filter();
    const selected = this.selectedOnly() ? this.selectedIds() : undefined;
    const section = this.activeSection();
    const results = this.currentRows().filter(row =>
      matchesFilter(panelStatus(row), filter) &&
      (!this.selectedOnly() || row.finding.elements.some(element => element.section === section && selected?.has(element.id))));
    return sections.map(group => {
      const rows = results.filter(row => row.group === group.key);
      return {
        ...group,
        rows: [...rows.filter(row => matchesFilter(panelStatus(row), 'issues')), ...rows.filter(row => !matchesFilter(panelStatus(row), 'issues'))],
        actionable: rows.some(row => matchesFilter(panelStatus(row), 'issues'))
      };
    }).filter(group => group.rows.length);
  });
  readonly panelStatus = panelStatus;
  error = '';
  private importRequest = 0;

  constructor() {
    this.destroyRef.onDestroy(() => { this.importRequest++; });
    this.session.feedback$.pipe(skip(1), takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.serverResult.set(undefined);
      this.serverError.set(undefined);
    });
  }

  evaluateOnServer(): void {
    if (this.serverPending() || this.pending() || !this.feedback() || this.auth.leavingSession) return;
    this.serverResult.set(undefined);
    this.serverError.set(undefined);
    this.serverPending.set(true);
    const template = this.state.getCurrentTemplate();
    this.serverValidation.evaluate(template, this.session.data(template)).pipe(
      timeout(10000),
      takeUntil(this.session.feedback$.pipe(skip(1))),
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.serverPending.set(false))
    ).subscribe({
      next: result => this.serverResult.set(result),
      error: error => {
        const invalid = error instanceof InvalidFiscalServerReport ||
          (error instanceof HttpErrorResponse && error.status >= 200 && error.status < 300);
        this.serverError.set(invalid ? 'invalid' : 'unavailable');
      }
    });
  }

  select(mode: ScenarioMode): void {
    this.importRequest++;
    this.session.select(mode);
  }

  focusHeading(): void {
    this.heading()?.nativeElement.focus();
  }

  focusViolations(): void {
    this.selectedOnly.set(false);
    this.filter.set('violations');
    this.focusHeading();
  }

  focusSelected(): void {
    this.selectedOnly.set(true);
    this.filter.set('all');
    this.focusHeading();
  }

  locate(row: ProjectedFiscalFinding, element: RuleResult['elements'][number]): void {
    if (this.currentRows().includes(row)) this.locateElement.emit(element);
  }

  preview(row: ProjectedFiscalFinding): void {
    if (!row.finding.page || !this.currentRows().includes(row)) return;
    this.session.requestedPage = row.finding.page;
    this.showPreview.emit();
  }

  canRestoreSeal(finding: RuleResult): boolean {
    return this.canEdit() && this.session.canRestoreSeal(finding);
  }

  async restoreSeal(finding: RuleResult): Promise<void> {
    if (this.repairPending() || !this.canRestoreSeal(finding)) return;
    this.repairMessage.set('');
    this.repairPending.set(true);
    const applied = await this.session.restoreSeal(finding,
      () => this.canEdit());
    if (applied) this.heading()?.nativeElement.focus();
    this.repairPending.set(false);
    this.repairMessage.set(applied ? 'Sello restaurado en el borrador. Podés deshacer el cambio.' :
      'No se aplicó la corrección. Revisá el espacio, los datos y los controles del sello.');
  }

  reviewLayout(section: LayoutSection, finding?: RuleResult): void {
    if (!this.canEdit() || this.repairPending()) return;
    const proposal = this.session.proposeLayout(section, finding);
    this.layoutReview.set(proposal);
    this.repairMessage.set(proposal ? '' : 'No hay un ajuste inequívoco disponible. Revisá el diseño manualmente.');
  }

  async applyLayout(): Promise<void> {
    const proposal = this.visibleLayoutReview();
    if (!proposal || !this.canEdit() || this.repairPending()) return;
    this.layoutReview.set(undefined);
    this.repairPending.set(true);
    const applied = await this.session.applyLayout(proposal, () => this.canEdit());
    this.repairPending.set(false);
    this.repairMessage.set(applied ? 'Distribución aplicada al borrador. Podés deshacer el cambio.' :
      'No se aplicó el ajuste. Cambió el escenario o la salida necesita revisión.');
    this.heading()?.nativeElement.focus();
  }

  async importFile(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    input.value = '';
    const request = ++this.importRequest;
    try {
      if (file.size > 2_000_000) throw new Error('El archivo supera el límite de 2 MB.');
      const json = await file.text();
      if (request !== this.importRequest) return;
      this.session.importJson(json);
      this.error = '';
    } catch (error) {
      if (request !== this.importRequest) return;
      this.error = error instanceof Error ? error.message : 'JSON inválido.';
    }
    this.cdr.markForCheck();
  }
}
