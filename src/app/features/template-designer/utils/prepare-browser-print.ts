import { ValidationContext } from '../../../core/models/fiscal.model';
import { ReportTemplate } from '../../../core/models/template.model';
import { RenderEvidence } from '../services/render-evidence';
import { paginateFiscalPrint } from './paginate-fiscal-print';
import { inspectFiscalPrint, RenderedFiscalReport } from './rendered-fiscal-rules';
import { pxToMm } from './coordinate-utils';

interface PreparedPrintLayout {
  resourcesReady: boolean;
  pages: number;
  paginationPending?: string;
}

export interface PreparedBrowserPrint extends PreparedPrintLayout {
  report: RenderedFiscalReport;
}

/** Resource and page preparation shared with the transient canvas during gestures. */
export async function preparePrintLayout(doc: Document, template: ReportTemplate, evidence: RenderEvidence,
  isCurrent: () => boolean, timeoutMs = 5000): Promise<PreparedPrintLayout | undefined> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const resources = Promise.all([doc.fonts.ready, ...Array.from(doc.images).map(async image => {
      try { await image.decode(); }
      catch {
        if (isCurrent()) evidence.diagnostics.push({ code: 'resource-error',
          elementId: image.closest('[data-render-element]')?.getAttribute('data-render-element') ?? undefined,
          message: 'No se pudo cargar o decodificar una imagen.' });
        throw new Error('image-resource');
      }
    })]).then(() => true).catch(() => false);
    const ready = await Promise.race([resources, new Promise<boolean>(resolve => {
      timer = setTimeout(() => resolve(false), timeoutMs);
    })]);
    if (!isCurrent()) return undefined;
    if (!ready && !evidence.diagnostics.some(d => d.code === 'resource-error')) evidence.diagnostics.push({
      code: 'resource-error', message: 'Fuentes o imágenes no finalizaron en el tiempo de espera.' });
    const pagination = ready ? paginateFiscalPrint(doc, template) : { pages: 1 };
    if (ready && template.page.dynamicHeight && evidence.printSurface) {
      const roll = doc.querySelector<HTMLElement>('body > .page');
      if (roll) {
        const heightPx = Math.max(roll.getBoundingClientRect().height, roll.scrollHeight);
        // Round up to leave room for Chromium's PDF page-size rounding.
        const heightMm = Math.ceil(pxToMm(heightPx + 1) * 10) / 10;
        const paperStyle = doc.createElement('style');
        paperStyle.dataset['rollPaperSize'] = '';
        paperStyle.textContent = `@page { size: ${template.page.width}mm ${heightMm}mm; margin: 0; }`;
        doc.head.append(paperStyle);
      }
    }
    if (!isCurrent()) return undefined;
    return { resourcesReady: ready, pages: pagination.pages, paginationPending: pagination.pending };
  } finally { if (timer) clearTimeout(timer); }
}

/** Measure the current prepared document for the normative panel or printing. */
export async function prepareBrowserPrint(doc: Document, template: ReportTemplate, context: ValidationContext,
  evidence: RenderEvidence, isCurrent: () => boolean, timeoutMs = 5000): Promise<PreparedBrowserPrint | undefined> {
  const layout = await preparePrintLayout(doc, template, evidence, isCurrent, timeoutMs);
  if (!layout || !isCurrent()) return undefined;
  return { ...layout,
    report: inspectFiscalPrint(template, context, doc, evidence, layout.resourcesReady, layout.paginationPending) };
}
