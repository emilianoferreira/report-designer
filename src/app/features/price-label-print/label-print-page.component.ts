import { LabelDiagnostic, batchDiagnosticMessage } from '../price-label-designer/utils/label-diagnostics';
import { AfterViewInit, Component, ElementRef, HostListener, Injector, OnDestroy, OnInit, QueryList, ViewChild, ViewChildren, afterNextRender } from '@angular/core';
import { CommonModule, Location } from '@angular/common';
import { CdkScrollable } from '@angular/cdk/scrolling';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Observable, Subscription, map } from 'rxjs';
import { LabelPrintProfileId, LabelTemplate } from '../../core/models/price-label-template.model';
import { AuthService } from '../../core/auth/auth.service';
import { PriceLabelStorageService } from '../price-label-designer/services/price-label-storage.service';
import { PriceLabelPreviewComponent } from '../price-label-designer/components/price-label-preview/price-label-preview.component';
import { templateErrors } from '../price-label-designer/utils/label-validation';
import { defaultLabelPrintProfile, labelSheetName } from '../price-label-designer/utils/label-layout';
import { LabelPrintWorkflowService } from './label-print-workflow.service';
import { LabelPrintDraftService } from './label-print-draft.service';
import { SearchableOption, SearchableSelectComponent } from '../../shared/components/searchable-select/searchable-select.component';
import { PriceList } from './label-print-api.service';

interface BatchRowDiagnostic {
  severity: LabelDiagnostic['severity'] | 'info';
  message: string;
}

@Component({
 standalone:true,imports:[CommonModule,FormsModule,RouterLink,PriceLabelPreviewComponent,SearchableSelectComponent],providers:[LabelPrintWorkflowService],
 hostDirectives:[CdkScrollable],
 templateUrl:'./label-print-page.component.html',
 styleUrl:'./label-print-page.component.scss'
})
export class LabelPrintPageComponent implements OnInit, AfterViewInit, OnDestroy {
 @ViewChild('pageTitle') private pageTitle!: ElementRef<HTMLHeadingElement>;
 @ViewChild('batchTitle') private batchTitle!: ElementRef<HTMLHeadingElement>;
 @ViewChild('reviewTitle') private reviewTitle?: ElementRef<HTMLHeadingElement>;
 @ViewChild('searchField') private searchField?: ElementRef<HTMLInputElement>;
 @ViewChildren('removeButton') private removeButtons!: QueryList<ElementRef<HTMLButtonElement>>;
 template?:LabelTemplate; templateError='';
 profile: LabelPrintProfileId = 'sheet';
 readonly sheetName = labelSheetName;
 readonly templateOptions$: Observable<SearchableOption[]>;
 private priceLists?: PriceList[];
 private listOptions: SearchableOption[] = [];
 get priceListOptions(): SearchableOption[] {
   if (this.priceLists !== this.state.lists) {
     this.priceLists = this.state.lists;
     this.listOptions = this.priceLists.map(list => ({ value: list.id, label: list.name }));
     this.listOptions.push({ value: '', label: 'Sin lista de precios' });
   }
   return this.listOptions;
 }
 loadingTemplate = true;
 templateLoadFailed = false;
 private requestedTemplateId = '';
 private templateRequest = 0;
 private routeSubscription?: Subscription;
 private editorUrl?: string;
 private restoredProfile?: LabelPrintProfileId;
 resumedBatch = false;
 renderIssues:LabelDiagnostic[]=[];
 appliedListName(id: string): string {
   return this.state.lists.find(list => list.id === id)?.name ?? 'Lista de precios ' + id;
 }
 rowDiagnostics(id: string): BatchRowDiagnostic[] {
   const row = this.state.row(id);
   if (!row) return [{ severity: 'info', message: 'Pendiente de consulta.' }];
   if (row.status === 'unavailable') {
     return [{ severity: 'error', message: 'Artículo no disponible: retiralo del lote para imprimir.' }];
   }
   const messages: BatchRowDiagnostic[] = this.state.articles.length
     ? this.renderIssues.filter(issue => issue.articleId === id).map(issue => ({
         severity: issue.severity,
         message: batchDiagnosticMessage(issue)
       }))
     : [];
   if (row.price.status !== 'available') {
     messages.push({ severity: 'warning', message: 'Sin precio válido: solo se admite un molde que no use ese dato.' });
   }
   if (row.price.taxTreatment === 'unknown') {
     messages.push({ severity: 'warning', message: 'Tratamiento tributario no informado; no se presume IVA incluido.' });
   }
   return messages.sort((a, b) => Number(b.severity === 'error') - Number(a.severity === 'error'));
 }
 constructor(public storage:PriceLabelStorageService,public state:LabelPrintWorkflowService,private auth:AuthService,
   private route:ActivatedRoute,private injector:Injector,private router:Router,private location:Location,
   private drafts:LabelPrintDraftService){
   this.templateOptions$ = this.storage.templates$.pipe(map(templates => [
     ...templates.filter(template => !template.calibration).map(template => ({ value: template.id, label: template.name })),
     { value: '', label: 'Sin molde' }
   ]));
 }
 ngOnInit(): void {
   this.routeSubscription = this.route.queryParamMap.subscribe(params => {
     this.requestedTemplateId = params.get('templateId') ?? '';
     const draft = this.drafts.take(params.get('batch'), this.requestedTemplateId);
     if (draft) {
       this.state.restoreDraft(draft);
       this.resumedBatch = true;
       this.restoredProfile = draft.profile;
     }
     void this.loadRequestedTemplate(this.storage.ready);
   });
   this.state.initialize();
 }
 ngAfterViewInit(): void { this.pageTitle.nativeElement.focus(); }

 goToBatch(): void { this.focusSection(this.batchTitle.nativeElement); }
 goToReview(): void {
   if (this.reviewTitle) this.focusSection(this.reviewTitle.nativeElement);
 }

 async openMold(): Promise<void> {
   if (!this.template || this.editorUrl) return;
   const id = this.template.id;
   const token = this.drafts.stage({
     templateId: id, profile: this.profile, listId: this.state.listId, lines: this.state.lines,
     selectedList: this.state.lists.find(list => list.id === this.state.listId), query: this.state.query
   });
   const editor = this.router.createUrlTree(['/price-labels', id, 'edit'], {
     queryParams: token ? { batch: token } : undefined
   });
   this.editorUrl = this.router.serializeUrl(editor);
   const previousUrl = this.location.path();
   const previousState = this.location.getState();
   if (token) {
     const back = this.router.createUrlTree(['/price-labels/print'], { queryParams: { templateId: id, batch: token } });
     this.location.replaceState(this.router.serializeUrl(back), '', previousState);
   }
   let opened = false;
   try {
     opened = await this.router.navigateByUrl(editor);
   } finally {
     this.editorUrl = undefined;
     if (!opened && token) {
       this.drafts.discard(token);
       this.location.replaceState(previousUrl, '', previousState);
     }
   }
 }

 private focusSection(heading: HTMLHeadingElement): void {
   heading.focus({ preventScroll: true });
   heading.scrollIntoView({ block: 'start' });
 }

 removeLine(id: string): void {
   const index = this.state.lines.findIndex(line => line.article.id === id);
   if (index < 0) return;
   this.state.remove(id);
   afterNextRender(() => {
     const next = this.removeButtons.get(Math.min(index, this.removeButtons.length - 1));
     (next?.nativeElement ?? this.searchField?.nativeElement ?? this.batchTitle.nativeElement).focus();
   }, { injector: this.injector });
 }
 ngOnDestroy(): void {
   this.templateRequest++;
   this.routeSubscription?.unsubscribe();
 }
 retryTemplates(): void { void this.loadRequestedTemplate(this.storage.refresh()); }
 private async loadRequestedTemplate(ready: Promise<void>): Promise<void> {
   const request = ++this.templateRequest;
   const id = this.requestedTemplateId;
   this.loadingTemplate = true;
   this.templateLoadFailed = false;
   this.template = undefined;
   this.templateError = '';
   await ready;
   if (request !== this.templateRequest) return;
   try {
     if (id) {
       const saved = await this.storage.fetch(id);
       if (request === this.templateRequest) this.applyTemplate(saved);
     }
   } catch (error) {
     if (request !== this.templateRequest) return;
     this.templateLoadFailed = (error as { status?: number })?.status !== 404;
     this.templateError = this.templateLoadFailed ? 'No se pudo cargar la revisión del molde.' : 'No se encontró el molde de etiqueta.';
   } finally {
     if (request === this.templateRequest) this.loadingTemplate = false;
   }
 }
 selected(id:string):boolean{return this.state.lines.some(l=>l.article.id===id);}
 selectTemplate(id: string): void {
   this.requestedTemplateId = id;
   this.templateLoadFailed = false;
   this.restoredProfile = undefined;
   this.applyTemplate(this.storage.getById(id));
 }
 private applyTemplate(saved: LabelTemplate | undefined): void {
   this.renderIssues = [];
   this.templateError = saved?.calibration ? 'Abrí el molde de calibración desde Mis moldes para imprimir su patrón.'
     : saved ? templateErrors(saved).join(' ') : this.requestedTemplateId ? 'No se encontró el molde de etiqueta.' : '';
   this.template = saved && !this.templateError ? structuredClone(saved) : undefined;
   if (this.template) {
     const profile = this.restoredProfile;
     this.profile = profile === 'sheet' || (profile === 'thermal' && this.template.printProfiles?.thermal)
       ? profile : defaultLabelPrintProfile(this.template);
     this.restoredProfile = undefined;
   } else {
     this.profile = 'sheet';
   }
 }
 editQuantity(id: string, event: Event): void {
   const line = this.state.lines.find(item => item.article.id === id);
   if (!line) return;
   const input = event.target as HTMLInputElement;
   this.state.quantity(id, input.valueAsNumber);
   input.value = String(this.state.lines.find(item => item.article.id === id)?.quantity ?? line.quantity);
 }
 hasUnsavedChanges(nextUrl?: string):boolean {
   return !this.auth.leavingSession && this.state.lines.length > 0 && (!this.editorUrl || this.editorUrl !== nextUrl);
 }
 @HostListener('window:beforeunload',['$event']) beforeUnload(event:BeforeUnloadEvent):void{if(this.hasUnsavedChanges()){event.preventDefault();event.returnValue='';}}
}
