import { ReportTemplate } from '../../../core/models/template.model';
import { PAPER_PRESETS } from '../utils/coordinate-utils';
import { applyETicket80Profile } from './e-ticket-80';
import { applyEFacturaA4Profile } from './e-factura-a4';
import { createDefaultTemplate } from './default-template';

export type ReportStartingPoint = 'example' | 'a4' | 'ticket-80' | 'ticket-58' | 'dgi-a4' | 'dgi-a4-empty' | 'dgi-ticket-80';

export function createReportStartingPoint(start: ReportStartingPoint): ReportTemplate {
  const template = createDefaultTemplate();
  if (start === 'example') return template;

  const fiscal = start === 'dgi-a4' || start === 'dgi-a4-empty';
  const paperType = fiscal ? 'a4' : start === 'dgi-ticket-80' ? 'ticket-80' : start;
  const paper = PAPER_PRESETS.find(preset => preset.type === paperType)!;
  const blank: ReportTemplate = {
    ...template,
    metadata: { ...template.metadata, description: '', tags: [] },
    page: {
      ...template.page, paperType, width: paper.width, height: paper.height,
      dynamicHeight: paper.dynamicHeight, margins: { ...paper.defaultMargins }
    },
    sections: {
      header: { ...template.sections.header, height: 24, elements: [] },
      detail: { ...template.sections.detail, height: 0, elements: [], maxRowsPerPage: undefined, showColumnHeaders: true },
      footer: { ...template.sections.footer, height: 12, elements: [] }
    }
  };
  if (start === 'dgi-ticket-80') return applyETicket80Profile(blank);
  return fiscal ? applyEFacturaA4Profile(blank, start === 'dgi-a4') : blank;
}
