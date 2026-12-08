import { LayoutEvidence } from '../../../core/models/layout-evidence.model';
import { RenderEvidence } from '../services/render-evidence';
import { hasPlainPrintedText } from './printed-field-observations';
import { hasUninterpretedGeneratedContent, hasUninterpretedPrintStyles } from './receiver-page-coverage';

/** Negative evidence only: could the browser page carry wording outside the measured text runs?
 * The renderer's own QR has a white rectangle and a modules path, and contains no caption. */
export function hasCompletePrintedText(page: Element, number: number, evidence: RenderEvidence,
  layout: LayoutEvidence | undefined): boolean {
  const doc = page.ownerDocument, view = doc.defaultView;
  if (!view || !evidence.printSurface || !layout?.ready || layout.pending.length ||
      hasUninterpretedPrintStyles(doc) || evidence.diagnostics.some(d =>
        !d.coverageImpact || (d.coverageImpact === 'repetition' && doc.querySelectorAll('body > .page').length > 1))) return false;
  if (Array.from(doc.body.childNodes).some(node => node.nodeType === 3 ? node.textContent?.trim() :
      node.nodeType === 1 && !(node as Element).matches('.page'))) return false;
  const content = layout.content.filter(item => item.page === number);
  if (content.some(item => item.certainty !== 'measured' || (item.kind !== 'decoration' && item.clipped))) return false;
  const measured = new Set(content.filter(item => item.kind === 'text' && item.ink.length).map(item => item.paintGroup));
  if ([doc.documentElement, doc.body, page].some(node => hasUninterpretedGeneratedContent(node, view, view.getComputedStyle(node))) ||
      Array.from(page.childNodes).some(node => node.nodeType === 3 && node.textContent?.trim())) return false;
  // paintGroup uses the descendant's index in this same page inventory.
  for (const [index, node] of Array.from(page.querySelectorAll('*')).entries()) {
    if (node.matches('style')) continue;
    const style = view.getComputedStyle(node);
    if (node.matches('svg[data-qr-modules]') && node.childElementCount === 2 && node.matches('.element-qrcode > svg') &&
        node.firstElementChild?.matches('rect') && node.lastElementChild?.matches('path') && !node.textContent?.trim() &&
        evidence.qrPayloads?.some(qr => qr.elementId === node.parentElement?.getAttribute('data-render-element'))) continue;
    if (hasUninterpretedGeneratedContent(node, view, style)) return false;
    const directText = Array.from(node.childNodes).some(child => child.nodeType === 3 && child.textContent?.trim());
    if (directText && (!hasPlainPrintedText(node) || !measured.has(`page:${number}:node:${index}`))) return false;
  }
  return true;
}
