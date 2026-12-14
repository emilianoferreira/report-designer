import { hasCompletePrintedText } from './printed-text-coverage';
import { isSecurityLegend, labelledSecurityCode, sealCaptionCandidates } from './security-legend';
import { CFE_TYPES, FiscalFact, ValidationContext } from '../../../core/models/fiscal.model';
import { ReportTemplate } from '../../../core/models/template.model';
import { RenderEvidence } from '../services/render-evidence';
import { mmToPx } from './coordinate-utils';
import { evaluateStaticFiscalRules, RuleResult, StaticFiscalReport } from './static-fiscal-rules';
import { inspectRenderedLayout } from './rendered-layout-inspector';
import { detectContentConflicts } from '../../../shared/utils/content-overlap';
import { layoutRuleResults } from './layout-rule-results';
import { LayoutEvidence } from '../../../core/models/layout-evidence.model';
import { evaluateFiscalPlacement } from './fiscal-placement-rules';
import { evaluateReceiverPrint } from './receiver-fiscal-rules';
import { evaluateAmountPrint } from './amount-fiscal-rules';
import { evaluateReferencePrint } from './reference-fiscal-rules';
import { supportsFiscalBrowserRules } from './fiscal-context';
import { hasPlainPrintedText } from './printed-field-observations';
import { ReceiverPageCoverage } from './fiscal-field-evidence';
import { inspectReceiverCoverage } from './receiver-page-coverage';
import { evaluateReceiverOmissions } from './receiver-omissions';
import { evaluateReceiverAdenda, verifiedCfeIdentity } from './receiver-adenda';
import { evaluateReceiverAlternatives, verifiedReceiverPages } from './receiver-repetition';

export type RenderedFiscalReport = Omit<StaticFiscalReport, 'scope'> & {
  scope: 'rendered-browser';
  receiverCoverage?: ReceiverPageCoverage[];
};
export const fiscalValue = <T>(fact: FiscalFact<T>): T | undefined => fact.state === 'known' ? fact.value : undefined;
const normalize = (text: string) => text.normalize('NFC').replace(/\s+/g, ' ').trim().toLocaleUpperCase('es-UY');

function expectedQr(context: ValidationContext): string | undefined {
  const facts = context.facts;
  const payload = fiscalValue(facts.qrPayload);
  const prefix = 'https://www.efactura.dgi.gub.uy/consultaQR/cfe?';
  if (!payload?.startsWith(prefix)) return undefined;
  const fields = payload.slice(prefix.length).split(',');
  const rut = fiscalValue(facts.issuerRut)?.replace(/\D/g, '');
  const date = fiscalValue(facts.signatureDate)?.slice(0, 10).split('-').reverse().join('/');
  const hash = fiscalValue(facts.signatureHash);
  const type = fiscalValue(facts.cfeType);
  const amount = type === 181 ? '0' : type === 182 ? fiscalValue(facts.retainedAmount) : fiscalValue(facts.totalPayable);
  const decimal = (value: string) => value.includes('.') ? value.replace(/0+$/, '').replace(/\.$/, '') : value;
  if (fields.length !== 7 || !rut || !date || !hash || amount === undefined ||
      fields[0] !== rut || fields[1] !== String(fiscalValue(facts.cfeType)) ||
      fields[2] !== fiscalValue(facts.series) || fields[3] !== fiscalValue(facts.number) ||
      !/^-?\d+(\.\d+)?$/.test(fields[4]) || decimal(fields[4]) !== decimal(amount) ||
      fields[5] !== date || fields[6] !== hash) return undefined;
  return payload;
}

export function inspectFiscalPrint(
  template: ReportTemplate, context: ValidationContext, doc: Document | undefined, evidence: RenderEvidence,
  resourcesReady: boolean, paginationPending?: string
): RenderedFiscalReport {
  const layout = doc ? inspectRenderedLayout(doc, evidence, { resourcesReady, paginationPending,
      pageWidthPx: mmToPx(template.page.width),
      pageHeightPx: template.page.dynamicHeight || template.compliance?.medium === 'roll' ? undefined : mmToPx(template.page.height) }) : undefined;
  const report = inspectFiscalDocument(template, context, doc, evidence, resourcesReady, paginationPending, layout);
  const pageCount = doc?.querySelectorAll('body > .page').length ?? 0;
  const adendaOnMultiplePages = pageCount > 1 && layout?.content.some(item => item.zones.includes('adenda'));
  const cfeIdentity = report.receiverObligations && (adendaOnMultiplePages || report.receiverObligations.secrecy === true)
    ? verifiedCfeIdentity(context, doc, evidence, layout, paginationPending) : [];
  const pages = paginationPending || (template.compliance?.adendaPlacement === 'separate-page' && pageCount > 1)
    ? [] : verifiedReceiverPages(doc, report.results, layout, cfeIdentity);
  const receiverFindings = evaluateReceiverPrint(context, doc, evidence, layout, paginationPending, report.receiverObligations, pages);
  const omittedRoles = new Set<string>();
  if (report.receiverObligations) {
    const coveragePending = paginationPending ?? (pageCount === 1 && layout?.ready && !pages.length
      ? 'No se pudo verificar esta superficie como una hoja única del CFE.' : undefined);
    report.receiverCoverage = inspectReceiverCoverage(context, report.receiverObligations, doc, evidence, layout, coveragePending);
    const omissions = evaluateReceiverOmissions(context, report.receiverObligations, report.receiverCoverage,
      pages, receiverFindings);
    for (const finding of omissions) omittedRoles.add(`${finding.omission!.coverage.role}:${finding.page}`);
    report.results.push(...omissions,
      ...evaluateReceiverAlternatives(context, report.receiverObligations, report.receiverCoverage, pages, pageCount, receiverFindings, omissions, layout),
      ...evaluateReceiverAdenda(template, report.receiverObligations, doc, layout, report.receiverCoverage, cfeIdentity, paginationPending));
  }
  report.results.push(...receiverFindings.filter(finding => !finding.ruleId.startsWith('REC-FIELD.') ||
    !omittedRoles.has('recipient.' + finding.ruleId.slice('REC-FIELD.'.length) + ':' + finding.page)));
  report.results.push(...evaluateAmountPrint(context, doc, evidence, layout, paginationPending));
  report.results.push(...evaluateReferencePrint(context, doc, evidence, layout, paginationPending));
  if (layout) {
    report.results.push(...layoutRuleResults(layout, detectContentConflicts(layout)));
    const verifiedQrIds = report.results.filter(r => r.id === 'QR-03' && r.status === 'pass').flatMap(r => r.elements.map(e => e.id));
    if (doc) report.results.push(...evaluateFiscalPlacement(template, context, layout, doc, paginationPending, verifiedQrIds));
    if (report.results.some(r => r.status === 'fail')) report.status = 'violations';
  }
  return report;
}

function inspectFiscalDocument(
  template: ReportTemplate, context: ValidationContext, doc: Document | undefined, evidence: RenderEvidence,
  resourcesReady: boolean, paginationPending?: string, layout?: LayoutEvidence
): RenderedFiscalReport {
  const pages = Array.from(doc?.querySelectorAll('body > .page[data-render-page]') ?? []);
  if (pages.length < 2) return inspectFiscalPage(template, context, doc, evidence, resourcesReady,
    doc?.querySelector('.page') ?? undefined, paginationPending, layout);
  const reports = pages.map(page => inspectFiscalPage(template, context, doc, evidence, resourcesReady, page, paginationPending, layout));
  const report = reports[0];
  const perPage = new Set(['ID-01', 'EXT-03', 'QR-01', 'QR-02', 'QR-03', 'QR-04', 'TEC-04']);
  report.results = report.results.flatMap(result => {
    if (perPage.has(result.id)) return reports.map((r, index) => {
      const finding = r.results.find(candidate => candidate.id === result.id)!;
      return { ...finding, page: index + 1, findingId: finding.findingId + ':page:' + (index + 1),
        message: 'Página ' + (index + 1) + ': ' + finding.message };
    });
    if (result.id.startsWith('CON-05.') || result.id.startsWith('REF-03.')) {
      const finding = reports[reports.length - 1].results.find(candidate => candidate.id === result.id)!;
      return [{ ...finding, page: pages.length }];
    }
    return [result];
  });
  report.status = report.results.some(result => result.status === 'fail') ? 'violations' : 'incomplete';
  return report;
}

function inspectFiscalPage(
  template: ReportTemplate, context: ValidationContext, doc: Document | undefined, evidence: RenderEvidence,
  resourcesReady: boolean, page: Element | undefined, paginationPending?: string, layout?: LayoutEvidence
): RenderedFiscalReport {
  const type = fiscalValue(context.facts.cfeType);
  const applicable = supportsFiscalBrowserRules(context);
  const staticReport = evaluateStaticFiscalRules(template, context);
  const results = staticReport.results.map(result => {
    if (!applicable && result.category === 'normative' && result.status !== 'pending') {
      return { ...result, status: 'pending' as const, message: 'Falta un escenario CFE compatible para esta salida.' };
    }
    return result;
  });
  const update = (id: string, status: RuleResult['status'], message: string, elements: RuleResult['elements'] = [], action?: string) => {
    const result = results.find(r => r.id === id);
    if (result) Object.assign(result, { status, severity: status === 'fail' ? 'error' : 'info', message, elements, ...(action ? { action } : {}) });
  };
  const finish = (): RenderedFiscalReport => ({
    ...staticReport, scope: 'rendered-browser', results,
    status: results.some(r => r.status === 'fail') ? 'violations' : 'incomplete'
  });
  update('COB-01', 'pending', applicable
    ? type === 181 || type === 182
      ? 'Cobertura de papel, identificación, paginación y sello digital. Los requisitos propios de esta familia conservan su estado pendiente.'
      : 'Se analiza la salida del navegador. Los controles manuales y externos conservan su estado pendiente.'
    : 'Seleccioná un escenario CFE compatible y resolvé las diferencias de contexto.');
  if (paginationPending) {
    update('EXT-03', 'pending', paginationPending);
    return finish();
  }
  const view = doc?.defaultView;
  if (!applicable || !doc || !page || !view) return finish();
  const rect = page.getBoundingClientRect();
  const epsilon = 0.05; // CSS layout rounding in px, independent of preview zoom.
  const visible = (node: Element) => {
    for (let current: Element | null = node; current; current = current.parentElement) {
      const style = view.getComputedStyle(current);
      if (style.display === 'none' || style.visibility !== 'visible' || Number(style.opacity) === 0) return false;
    }
    const box = node.getBoundingClientRect();
    return box.width > 0 && box.height > 0;
  };
  const contained = (box: DOMRect, outer: DOMRect) => box.left >= outer.left - epsilon &&
    box.top >= outer.top - epsilon && box.right <= outer.right + epsilon && box.bottom <= outer.bottom + epsilon;
  const nodes = Array.from(page.querySelectorAll('[data-render-element], [data-render-generated]')).filter(visible);
  const conflicts = layout ? detectContentConflicts(layout) : [];
  const pageNumber = Array.from(doc.querySelectorAll('body > .page')).indexOf(page) + 1;
  const overlaps = (_box: DOMRect, node: Element) => {
    const id = node.closest('[data-render-element]')?.getAttribute('data-render-element');
    if (!id || !layout) return true;
    return conflicts.some(conflict => conflict.kind === 'overlap' && conflict.page === pageNumber &&
      conflict.contentIds.some(contentId => layout.content.some(content => content.instanceId === contentId && content.elementId === id)));
  };
  const address = (node: Element): RuleResult['elements'] => {
    const owner = node.closest('[data-render-element]');
    const id = owner?.getAttribute('data-render-element');
    const section = owner?.getAttribute('data-render-section');
    return id && (section === 'header' || section === 'detail' || section === 'footer') ? [{ id, section }] : [];
  };
  const errors = evidence.diagnostics.filter(d => ['resource-error', 'generation-error', 'expression-error'].includes(d.code));
  update('TEC-02', resourcesReady && !errors.length ? 'pass' : 'pending', errors.length
    ? errors.map(d => d.message).join(' ') : resourcesReady ? 'La carga de recursos terminó.' : 'La carga de recursos sigue pendiente.');
  const outside = nodes.some(node => !contained(node.getBoundingClientRect(), rect));
  if (outside || template.sections.pageHeader || template.sections.pageFooter ||
      (!template.page.dynamicHeight && rect.height > mmToPx(template.page.height) + epsilon)) {
    update('EXT-03', 'pending', 'Hay contenido fuera de la superficie de una hoja o secciones repetidas. Revisá la salida multipágina.');
    return finish();
  }
  if (!resourcesReady || errors.some(d => d.code === 'resource-error') || !rect.width || !rect.height) return finish();
  update('TEC-04', 'pass', 'Se inspeccionó la misma superficie que usa el botón Imprimir.');

  const readable = (node: Element) => {
    if (!node.textContent?.trim() || !hasPlainPrintedText(node)) return false;
    const id = node.getAttribute('data-render-element');
    const measured = layout?.content.filter(c => c.elementId === id && c.page === pageNumber && c.kind === 'text') ?? [];
    if (!measured.length || measured.some(c => c.certainty !== 'measured' || c.clipped) ||
        evidence.elements.filter(e => e.id === id).length !== 1) return false;
    if (view.getComputedStyle(node).color === 'rgba(0, 0, 0, 0)') return false;
    const range = doc.createRange();
    range.selectNodeContents(node);
    const bounds = Array.from(range.getClientRects());
    return bounds.length > 0 && bounds.every(b => contained(b, rect) &&
      (!view.getComputedStyle(node).overflow.match(/hidden|clip/) || contained(b, node.getBoundingClientRect())) &&
      !overlaps(b, node));
  };
  const textNodes = nodes.filter(node => node.matches('.element-text,.element-datafield,.element-formula') && readable(node));
  const matchingText = (value: string | undefined, role: string) => value && textNodes.find(node =>
    evidence.elements.some(element => element.id === node.getAttribute('data-render-element') && element.roles.includes(role)) &&
    normalize(node.textContent ?? '') === normalize(value));
  const label = page.querySelector('[data-render-page-label]');
  if (label?.textContent?.trim()) {
    update('EXT-03', 'pending', 'Se generó la hoja numerada. Falta confirmar la identificación repetida o el sello digital.');
  }
  // Confirm new omissions only on the two inspected domestic profiles with an explicit blank support.
  const scoped = (type === 111 && template.page.paperType === 'a4' && template.compliance?.medium === 'sheet') ||
    (type === 101 && template.page.paperType === 'ticket-80' && template.compliance?.medium === 'roll');
  let complete: boolean | undefined;
  const canConfirmAbsence = () => scoped && context.printSupport?.kind === 'blank' &&
    template.compliance?.printingMode === 'blank-paper' && fiscalValue(context.facts.issuerRegime) === 'general' && !context.diagnostics.length &&
    fiscalValue(context.facts.exportOperation) === false && !conflicts.some(c => c.page === pageNumber) &&
    (complete ??= hasCompletePrintedText(page, pageNumber, evidence, layout));

  const issuer = [context.facts.issuerName, context.facts.issuerTradeName, context.facts.issuerAddress]
    .map((fact, i) => matchingText(fiscalValue(fact), ['issuer.name', 'issuer.trade-name', 'issuer.address'][i]));
  const name = fiscalValue(context.facts.issuerName);
  // Also accept a literal or a resolved formula in the header. A coincident value in another role is ambiguous.
  if (!issuer[0] && name) issuer[0] = textNodes.find(node => {
    if (!node.closest('.section-header') ||
        normalize(node.textContent ?? '').replace(/^RAZ[ÓO]N SOCIAL\s*:\s*/, '') !== normalize(name)) return false;
    const field = template.sections.header.elements.find(el => el.id === node.getAttribute('data-render-element'));
    if (!field || field.fiscalRoles?.some(role => role !== 'issuer.name')) return false;
    return field.type === 'text' || field.fiscalRoles?.includes('issuer.name') ||
      (field.type === 'dataField' && field.binding.source === 'fiscal.issuerName') ||
      (field.type === 'formula' && field.expression.trim() === 'fiscal.issuerName');
  });
  const trade = context.facts.issuerTradeName;
  if (issuer[0] && issuer[2] && (issuer[1] || (trade.state === 'unknown' && !trade.candidates.length))) {
    update('ID-01', 'pass', issuer[1] ? 'Razón social, nombre comercial y domicilio fiscal coinciden con el origen.' :
      'Razón social y domicilio coinciden con el origen. El escenario no aporta nombre comercial.',
      issuer.flatMap(node => node ? address(node) : []));
  } else if (!name) {
    update('ID-01', 'pending', 'Falta una razón social inequívoca en los datos del emisor.',
      [], 'Revisar la razón social en los datos del escenario.');
  } else if (!issuer[0]) {
    const comparable = (value: string) => normalize(value).replace(/[^\p{L}\p{N}]/gu, '');
    const possibleName = comparable(page.textContent ?? '').includes(comparable(name));
    const ambiguousHeader = textNodes.some(node => {
      if (!node.closest('.section-header')) return false;
      const roles = evidence.elements.find(el => el.id === node.getAttribute('data-render-element'))?.roles ?? [];
      return roles.includes('issuer.name') || (!roles.length &&
        !/^(SERIE|NÚMERO|PAGO|FECHA DE EMISIÓN)$/.test(normalize(node.textContent ?? '')));
    });
    if (!possibleName && !ambiguousHeader && canConfirmAbsence()) {
      update('ID-01', 'fail', 'Falta la razón social del emisor en esta hoja de papel en blanco. Valor esperado: ' + name,
        [], 'Incorporar la razón social del emisor en la cabecera y volver a comprobar la salida.');
    } else {
      update('ID-01', 'pending', 'No se pudo confirmar la razón social del emisor en esta hoja.',
        [], 'Revisar el texto impreso, los datos de origen y el soporte declarado.');
    }
  }
  const date = fiscalValue(context.facts.issueDate)?.slice(0, 10);
  const printedDate = matchingText(date, 'document.date') || matchingText(date?.split('-').reverse().join('/'), 'document.date');
  if (printedDate) update('CON-01', 'pass', 'La fecha de emisión visible coincide con el origen.', address(printedDate));
  const regime = fiscalValue(context.facts.issuerRegime);
  const legends = [
    { id: 'REG-01', regime: 'exempt', text: 'Contribuyente Exonerado' },
    { id: 'REG-02', regime: 'vat-minimum', text: 'Contribuyente IVA MINIMO' },
    { id: 'REG-03', regime: 'monotributo', text: 'MONOTRIBUTO' },
    { id: 'REG-04', regime: 'monotributo-mides', text: 'MONOTRIBUTO SOCIAL MIDES' }
  ];
  for (const legend of type === 181 || type === 182 ? [] : legends) {
    if (regime && regime !== legend.regime) {
      update(legend.id, 'not-applicable', 'El régimen del comprobante es otro.');
    } else if (regime === legend.regime) {
      const label = matchingText(legend.text, 'issuer.regime-legend');
      const basis = legend.id === 'REG-01' && matchingText(fiscalValue(context.facts.exemptionLegalReference), 'issuer.exemption-basis');
      if (label && (legend.id !== 'REG-01' || (basis && fiscalValue(context.facts.partialExemption) === false))) update(legend.id, 'pass',
        'Se encontró el texto visible exigido para el régimen.', [...address(label), ...(basis ? address(basis) : [])]);
    }
  }
  update('CON-05.07', 'pending', 'AMT-FIELD informa la correspondencia del monto no facturable con su campo de origen.');
  update('REF-03.02', 'pending', 'La correspondencia de cada razón se informa en REF-FIELD. La suficiencia y cobertura integral de referencias conserva su revisión específica.');

  const qrNodes = Array.from(page.querySelectorAll('svg[data-qr-modules]')).filter(visible);
  const otherGraphics = Array.from(page.querySelectorAll('img, canvas, object, svg:not([data-qr-modules])')).some(visible) ||
    Array.from(page.querySelectorAll('*')).some(node => visible(node) && view.getComputedStyle(node).backgroundImage !== 'none');
  const expected = expectedQr(context);
  if (qrNodes.length === 0 && !otherGraphics && !errors.length && expected) {
    update('QR-01', 'fail', 'La salida del CFE no contiene un símbolo QR ni un recurso gráfico que pueda contenerlo.');
  }
  if (qrNodes.length !== 1) return finish();
  const qr = qrNodes[0];
  const owner = qr.closest('[data-render-element]');
  const box = qr.getBoundingClientRect();
  if (!owner || !contained(box, owner.getBoundingClientRect()) || !contained(box, rect) || overlaps(box, owner)) return finish();
  const ink = qr.querySelector('path');
  const background = qr.querySelector('rect');
  if (!ink || !background || view.getComputedStyle(ink).fill !== 'rgb(0, 0, 0)' ||
      view.getComputedStyle(background).fill !== 'rgb(255, 255, 255)') return finish();
  const target = address(qr);
  const actual = evidence.qrPayloads?.filter(entry => entry.elementId === target[0]?.id) ?? [];
  if (actual.length !== 1 || !expected) return finish();
  if (actual[0].payload !== expected) {
    if (!otherGraphics) update('QR-03', 'fail', 'El único QR generado codifica un valor distinto del contenido de consulta informado por el origen.', target);
    return finish();
  }
  update('QR-01', 'pass', 'Hay un símbolo generado con el contenido de consulta del origen.', target);
  update('QR-03', 'pass', 'El contenido codificado coincide con el valor de consulta informado por el origen.', target);
  if (label?.textContent?.trim() && visible(label) && readable(label)) {
    const required = [
      fiscalValue(context.facts.issuerName), fiscalValue(context.facts.issuerRut),
      fiscalValue(context.facts.receiverName), fiscalValue(context.facts.receiverDocumentNumber),
      CFE_TYPES.find(candidate => candidate.value === type)?.label,
      fiscalValue(context.facts.series), fiscalValue(context.facts.number)
    ].map((value, i) => matchingText(value, ['issuer.name', 'issuer.rut', 'recipient.name', 'recipient.document', 'document.type', 'document.series', 'document.number'][i]));
    if (required.every((node): node is Element => !!node) &&
        !evidence.diagnostics.some(d => d.code === 'unsupported-feature' && /repetición/i.test(d.message))) {
      update('EXT-03', 'pending', 'Se identificaron datos repetidos y QR; falta verificar sello completo, numeración y excepciones por hoja.', [
        ...required.flatMap(address), ...target
      ]);
    }
  }
  const shortCode = fiscalValue(context.facts.signatureHash)?.slice(0, 6);
  const codes = textNodes.filter(node => labelledSecurityCode(node.textContent ?? '') !== undefined || evidence.elements.some(el =>
    el.id === node.getAttribute('data-render-element') && el.roles.includes('security.code')));
  const code = codes.length === 1 ? codes[0] : undefined;
  if (shortCode?.length === 6 && code && code.getBoundingClientRect().top >= box.bottom - epsilon) {
    const footer = owner.closest('.section-footer');
    const captions = footer && footer.contains(code) ? sealCaptionCandidates(footer, qr, code) : [];
    const combined = labelledSecurityCode(code.textContent ?? '');
    const legend = combined ? code : captions.find(node => textNodes.includes(node) && isSecurityLegend(node.textContent ?? ''));
    const matchesHash = (combined ?? code.textContent?.trim()) === shortCode;
    const possibleOtherLegend = () => nodes.some(node => {
      if (node === code || !node.matches('.element-text,.element-formula,.element-datafield')) return false;
      const wording = normalize(node.textContent ?? '');
      if (!wording) return false;
      const source = template.sections.footer.elements.find(el => el.id === node.getAttribute('data-render-element'));
      if (isSecurityLegend(wording) || (source && isSecurityLegend(source.name))) return true;
      if (!footer?.contains(node) || node.getBoundingClientRect().top < box.bottom - epsilon || source?.fiscalRoles?.length) return false;
      // The other fixed captions below the symbol in these two recipes have identifiable purposes.
      // Unfamiliar free text could be another abbreviation, even when it sits after the hash.
      return !/^(FECHA EMISOR|CAE|NÚMERO DE CAE|RANGO(?: AUTORIZADO)?|FECHA DE VENCIMIENTO|PUEDE VERIFICAR COMPROBANTE EN(?: WWW\.DGI\.GUB\.UY)?)$/.test(wording);
    });
    const elements = [...target, ...address(code), ...(legend && legend !== code ? address(legend) : [])];
    if (matchesHash && legend) {
      update('QR-04', 'pass', 'La leyenda y los seis primeros caracteres del hash están visibles debajo del QR.', elements);
    } else if (!matchesHash && legend && canConfirmAbsence() && !page.textContent?.includes(shortCode)) {
      update('QR-04', 'fail', 'El código impreso debajo del QR difiere de los seis primeros caracteres del hash.', elements,
        'Corregir el campo de código de seguridad según el hash del comprobante.');
    } else if (matchesHash && footer?.contains(code) && !captions.length &&
        !possibleOtherLegend() &&
        canConfirmAbsence()) {
      update('QR-04', 'fail', 'El hash está impreso. Falta la leyenda del código de seguridad debajo del QR.', elements,
        'Agregar «Código de seguridad» o una abreviatura identificable junto al código, debajo del QR.');
    } else {
      update('QR-04', 'pending', matchesHash ? 'Hash verificado. Revisá la leyenda o su abreviatura y su ubicación debajo del QR.' :
        'No se pudo verificar la correspondencia del código impreso con el hash.', elements);
    }
  }
  const modules = Number(qr.getAttribute('data-qr-modules'));
  const quiet = Number(qr.getAttribute('data-qr-quiet-modules'));
  if (modules > 0 && quiet > 0) {
    const scale = Math.min(box.width, box.height) / (modules + 2 * quiet) / mmToPx(1);
    const size = scale * modules;
    const margin = scale * quiet;
    const tolerance = epsilon / mmToPx(1);
    const measurement = `Símbolo de ${size.toFixed(2)} mm y margen de ${margin.toFixed(2)} mm por lado.`;
    if ((size < 22 - tolerance || size > 30 + tolerance || margin < 3 - tolerance || margin > 5 + tolerance) && !otherGraphics) {
      update('QR-02', 'fail', measurement + ' La medida queda fuera de los límites del catálogo.', target);
    } else {
      const endpoint = [[22, 3], [30, 5]].some(([s, m]) => Math.abs(size - s) <= tolerance && Math.abs(margin - m) <= tolerance);
      update('QR-02', endpoint ? 'pass' : 'pending', measurement + (endpoint ? '' : ' Requiere revisión del par de medidas.'), target);
    }
  }
  return finish();
}

export { confirmedPrintFailures } from './print-validation-policy';
