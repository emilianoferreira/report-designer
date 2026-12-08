import type { ReportTemplate, TemplateElement } from '../../../core/models/template.model';
import { createReportStartingPoint } from '../data/blank-report';
import type { RuleResult } from './static-fiscal-rules';

export type LayoutSection = 'header' | 'detail' | 'footer';
export interface LayoutChange {
  id: string;
  name: string;
  position: TemplateElement['position'];
  size: TemplateElement['size'];
}
export interface LayoutProposal {
  base: ReportTemplate;
  candidate: ReportTemplate;
  section: LayoutSection;
  changes: LayoutChange[];
  finding?: RuleResult;
}

const identity = (element: TemplateElement) => JSON.stringify([element.type, element.name, element.fiscalRoles,
  element.type === 'dataField' ? element.binding.source :
    element.type === 'qrCode' || element.type === 'barcode' ? element.dataBinding : undefined]);

/** Restore geometry for uniquely identifiable, editable elements of the original recipe. */
export function proposeRecipeLayout(base: ReportTemplate, section: LayoutSection): LayoutProposal | undefined {
  const origin = base.metadata.fiscalOrigin;
  if (origin?.recipeVersion !== 1 ||
      (origin.profile !== 'uy-efactura-a4' && origin.profile !== 'uy-eticket-80')) return;
  const recipe = createReportStartingPoint(origin.profile === 'uy-eticket-80' ? 'dgi-ticket-80' : 'dgi-a4');
  const paper = base.page;
  if (base.compliance?.cfeType !== recipe.compliance?.cfeType ||
      base.compliance?.medium !== recipe.compliance?.medium || base.compliance?.printingMode !== recipe.compliance?.printingMode ||
      paper.paperType !== recipe.page.paperType || paper.width !== recipe.page.width ||
      paper.orientation !== recipe.page.orientation || paper.dynamicHeight !== recipe.page.dynamicHeight ||
      (!paper.dynamicHeight && paper.height !== recipe.page.height)) return;

  const current = base.sections[section].elements;
  const reference = recipe.sections[section].elements;
  const changes: LayoutChange[] = [];
  for (const element of current) {
    if (element.locked || current.filter(source => source.id === element.id).length !== 1) continue;
    const key = identity(element);
    if (current.filter(source => identity(source) === key).length !== 1) continue;
    const matches = reference.filter(source => identity(source) === key);
    if (matches.length !== 1) continue;
    const { position, size } = matches[0];
    if (element.position.x !== position.x || element.position.y !== position.y ||
        element.size.width !== size.width || element.size.height !== size.height) {
      changes.push({ id: element.id, name: element.name, position, size });
    }
  }
  return changes.length ? layoutProposal(base, section, changes) : undefined;
}

/** Fit a single authored box only when the current finding confirms clipping. */
export function proposeClippedElementFit(base: ReportTemplate, finding: RuleResult): LayoutProposal | undefined {
  if (finding.ruleId !== 'TEC-CLIP' || finding.status !== 'fail' || finding.elements.length !== 1) return;
  const { section, id } = finding.elements[0];
  const source = base.sections[section];
  const matches = source.elements.filter(element => element.id === id);
  if (matches.length !== 1 || matches[0].locked || matches[0].type === 'qrCode' || matches[0].type === 'barcode') return;
  const element = matches[0];
  const availableWidth = base.page.width - base.page.margins.left - base.page.margins.right;
  const availableHeight = source.height;
  if (![availableWidth, availableHeight, element.position.x, element.position.y,
    element.size.width, element.size.height].every(Number.isFinite) ||
    Math.min(availableWidth, availableHeight, element.size.width, element.size.height) <= 0) return;
  const width = Math.min(element.size.width, availableWidth);
  const height = Math.min(element.size.height, availableHeight);
  const x = Math.max(0, Math.min(element.position.x, availableWidth - width));
  const y = Math.max(0, Math.min(element.position.y, availableHeight - height));
  if (x === element.position.x && y === element.position.y && width === element.size.width && height === element.size.height) return;
  return { ...layoutProposal(base, section, [{ id, name: element.name, position: { x, y }, size: { width, height } }]), finding };
}

function layoutProposal(base: ReportTemplate, section: LayoutSection, changes: LayoutChange[]): LayoutProposal {
  const candidate = structuredClone(base);
  const byId = new Map(changes.map(change => [change.id, change]));
  for (const element of candidate.sections[section].elements) {
    const change = byId.get(element.id);
    if (change) {
      Object.assign(element.position, change.position);
      Object.assign(element.size, change.size);
    }
  }
  return { base, candidate, section, changes };
}
