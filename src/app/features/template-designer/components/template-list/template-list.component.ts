/**
 * Template List Component
 * Displays the saved molds for the active catalog.
 */
import { Component, ChangeDetectionStrategy, ChangeDetectorRef, ElementRef, OnInit, OnDestroy, ViewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { TemplateMold, DOCUMENT_TYPE_LABELS, CompanyDocumentType } from '../../../../core/models/template.model';
import { TemplateStorageService } from '../../services/template-storage.service';
import { MoldFormComponent, MoldFormData } from '../mold-form/mold-form.component';
import { AuthService } from '../../../../core/auth/auth.service';
import { LabelTemplate } from '../../../../core/models/price-label-template.model';
import { PriceLabelStorageService } from '../../../price-label-designer/services/price-label-storage.service';
import { isThermalCalibration, labelCalibrations } from '../../../price-label-designer/data/label-calibration';
import { labelSheetName } from '../../../price-label-designer/utils/label-layout';
import { reportPaperSummary } from '../../utils/coordinate-utils';
import { FloatingDisclosureDirective } from '../../../../shared/directives/floating-disclosure.directive';

@Component({
  selector: 'app-template-list',
  standalone: true,
  imports: [CommonModule, MoldFormComponent, RouterLink, FloatingDisclosureDirective],
  templateUrl: './template-list.component.html',
  styleUrl: './template-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class TemplateListComponent implements OnInit, OnDestroy {
  molds: TemplateMold[] = [];
  labels: LabelTemplate[] = [];
  loading = true;
  catalogPending = false;
  catalogError = '';
  readonly calibrationGroups = [
    { name: 'Hoja A4', formats: labelCalibrations.filter(format => !isThermalCalibration(format.id)) },
    { name: 'Rollo térmico', formats: labelCalibrations.filter(format => isThermalCalibration(format.id)) }
  ];
  readonly reportPaperSummary = reportPaperSummary;
  showForm = false;
  editingMold: TemplateMold | null = null;
  confirmDeleteId: string | null = null;
  private deleteOpener?: HTMLButtonElement;
  private reportToDelete?: TemplateMold;
  private metadataRevision?: number;
  labelToDelete?: { name: string; revision: number };
  get deleteMoldName(): string | undefined {
    return this.labelToDelete?.name ?? this.reportToDelete?.name;
  }
  labelActionPending = false;
  labelActionError = '';
  @ViewChild('activeCatalogNavigation', { static: true }) private catalogNavigation?: ElementRef<HTMLElement>;
  private deleteDialog?: HTMLDialogElement;
  @ViewChild('deleteDialog') set deleteDialogRef(dialog: ElementRef<HTMLDialogElement> | undefined) {
    this.deleteDialog = dialog?.nativeElement;
    this.deleteDialog?.showModal();
  }

  private sub = new Subscription();

  constructor(
    public storage: TemplateStorageService,
    public labelStorage: PriceLabelStorageService,
    private router: Router,
    private route: ActivatedRoute,
    private auth: AuthService,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.sub.add(this.storage.molds$.subscribe(molds => {
      this.molds = molds;
      this.cdr.markForCheck();
    }));
    this.sub.add(this.labelStorage.templates$.subscribe(labels => {
      this.labels = labels;
      this.cdr.markForCheck();
    }));
    this.sub.add(this.auth.session$.subscribe(() => this.cdr.markForCheck()));
    void this.finishLoading(this.isLabelCatalog ? this.labelStorage.ready : this.storage.ready);
  }

  get canEdit(): boolean { return this.auth.session?.role === 'editor'; }
  get isLabelCatalog(): boolean { return this.route.snapshot.data['catalog'] === 'labels'; }
  get visibleReports(): TemplateMold[] { return this.isLabelCatalog ? [] : this.molds; }
  get visibleLabels(): LabelTemplate[] { return this.isLabelCatalog ? this.labels : []; }

  labelSupports(label: LabelTemplate): string {
    if (isThermalCalibration(label.calibration)) return 'Rollo térmico';
    if (!label.page) return '';
    return labelSheetName(label) + (label.printProfiles?.thermal ? ' · Rollo térmico' : '');
  }

  async retryCatalog(): Promise<void> {
    if (this.loading) return;
    this.loading = true;
    await this.finishLoading(this.isLabelCatalog ? this.labelStorage.refresh() : this.storage.refresh());
  }

  private async finishLoading(request: Promise<unknown>): Promise<void> {
    try { await request; }
    finally {
      this.loading = false;
      if (!this.sub.closed) this.cdr.markForCheck();
    }
  }

  ngOnDestroy(): void {
    this.sub?.unsubscribe();
  }

  // ─── Labels ───

  getDocTypeLabel(type: CompanyDocumentType): string {
    return DOCUMENT_TYPE_LABELS[type] || type;
  }

  formatDate(iso: string): string {
    try {
      const d = new Date(iso);
      return d.toLocaleDateString('es-UY', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit'
      });
    } catch {
      return iso;
    }
  }

  // ─── Actions ───

  openNewForm(): void {
    this.catalogError = '';
    this.editingMold = null;
    this.showForm = true;
  }

  openEditForm(mold: TemplateMold): void {
    this.catalogError = '';
    this.editingMold = mold;
    this.metadataRevision = mold.revision;
    this.showForm = true;
  }

  async onFormSaved(data: MoldFormData): Promise<void> {
    if (this.catalogPending) return;
    this.catalogPending = true;
    this.catalogError = '';
    try {
      if (this.editingMold) {
        const updated = await this.storage.updateMetadata(this.editingMold.id, {
          name: data.name,
          documentType: data.documentType,
          description: data.description
        }, this.metadataRevision);
        if (!updated) throw new Error('Report not available');
      } else {
        const mold = await this.storage.create(data.name, data.documentType, data.description, data.startingPoint);
        await this.openDesigner(mold);
      }
      this.showForm = false;
      this.editingMold = null;
    } catch (error) {
      if (this.editingMold && (error as { status?: number })?.status === 409) {
        this.catalogError = 'El molde cambió en el servidor. Los valores ingresados se conservaron.';
        try {
          const latest = await this.storage.fetch(this.editingMold.id);
          this.metadataRevision = latest.revision;
          this.catalogError += ' Versión actual: ' + latest.name + '. Tipo: ' +
            this.getDocTypeLabel(latest.documentType) + '. Descripción: ' +
            (latest.description || '(vacía)') + '. Revisá tus cambios antes de volver a guardar.';
        } catch {
          this.catalogError += ' No se pudo consultar la versión actual.';
        }
      } else {
        this.catalogError = 'No se pudo guardar el molde. Revisá la revisión del molde y volvé a intentarlo.';
      }
    } finally {
      this.catalogPending = false;
      this.cdr.markForCheck();
    }
  }

  onFormCancelled(): void {
    this.showForm = false;
    this.editingMold = null;
  }

  openDesigner(mold: TemplateMold): Promise<boolean> {
    return this.router.navigate(['/designer', mold.id]);
  }

  async duplicateMold(mold: TemplateMold): Promise<void> {
    if (!this.canEdit || this.catalogPending) return;
    this.catalogError = '';
    this.catalogPending = true;
    try {
      const copy = await this.storage.duplicate(mold.id);
      if (copy) await this.openDesigner(copy);
    } catch {
      this.catalogError = 'No se pudo duplicar el molde.';
    } finally {
      this.catalogPending = false;
      this.cdr.markForCheck();
    }
  }

  requestDelete(mold: TemplateMold, opener?: HTMLButtonElement): void {
    this.deleteOpener = opener;
    this.labelToDelete = undefined;
    this.reportToDelete = mold;
    this.confirmDeleteId = mold.id;
  }

  async duplicateLabel(label: LabelTemplate): Promise<void> {
    if (!this.canEdit || this.labelActionPending) return;
    this.labelActionError = '';
    this.labelActionPending = true;
    try {
      const copy = await this.labelStorage.duplicate(label.id);
      await this.router.navigate(['/price-labels', copy.id, 'edit']);
    }
    catch { this.labelActionError = 'No se pudo duplicar el molde.'; }
    finally { this.labelActionPending = false; this.cdr.markForCheck(); }
  }

  requestLabelDelete(label: LabelTemplate, opener?: HTMLButtonElement): void {
    if (!this.canEdit || this.labelActionPending) return;
    const revision = this.labelStorage.revision(label.id);
    if (revision === undefined) {
      this.labelActionError = 'No se pudo comprobar la revisión del molde. Reintentá la carga.';
      return;
    }
    this.labelActionError = '';
    this.reportToDelete = undefined;
    this.deleteOpener = opener;
    this.labelToDelete = { name: label.name, revision };
    this.confirmDeleteId = label.id;
  }

  async confirmDelete(): Promise<void> {
    if (!this.canEdit || !this.confirmDeleteId || this.labelActionPending) return;
    const id = this.confirmDeleteId;
    if (!this.labelToDelete) {
      this.labelActionPending = true;
      this.catalogError = '';
      try {
        await this.storage.delete(id, this.reportToDelete?.revision);
      } catch (error) {
        if ((error as { status?: number })?.status === 409) {
          this.catalogError = 'El molde cambió en el servidor. Revisá la versión actual antes de eliminarlo.';
          await this.storage.refresh();
        } else {
          this.catalogError = 'No se pudo eliminar el molde.';
        }
      } finally {
        this.labelActionPending = false;
        this.cancelDelete();
        this.cdr.markForCheck();
      }
      return;
    }
    this.labelActionPending = true;
    try { await this.labelStorage.delete(id, this.labelToDelete.revision); }
    catch (error) {
      if ((error as { status?: number })?.status === 409) {
        this.labelActionError = 'El molde cambió en el servidor. Revisá la versión actual antes de eliminarlo.';
        await this.labelStorage.refresh();
      } else {
        this.labelActionError = 'No se pudo eliminar el molde.';
      }
    } finally {
      this.labelActionPending = false;
      this.cancelDelete();
      this.cdr.markForCheck();
    }
  }

  cancelDelete(event?: Event): void {
    event?.preventDefault();
    if (this.labelActionPending) return;
    const stillListed = this.labelToDelete
      ? this.labels.some(label => label.id === this.confirmDeleteId)
      : this.molds.some(mold => mold.id === this.confirmDeleteId);
    this.deleteDialog?.close();
    this.confirmDeleteId = null;
    this.reportToDelete = undefined;
    this.labelToDelete = undefined;
    if (this.deleteOpener) {
      const target = stillListed && this.deleteOpener.isConnected
        ? this.deleteOpener
        : this.catalogNavigation?.nativeElement.querySelector<HTMLElement>('[aria-current="page"]');
      target?.focus({ preventScroll: true });
    }
    this.deleteOpener = undefined;
  }

  cycleDeleteFocus(event: KeyboardEvent, cancel: HTMLButtonElement, confirm: HTMLButtonElement): void {
    if (event.key !== 'Tab') return;
    if (event.shiftKey && event.target === cancel) {
      event.preventDefault();
      confirm.focus();
    } else if (!event.shiftKey && event.target === confirm) {
      event.preventDefault();
      cancel.focus();
    }
  }
}
