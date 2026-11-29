/**
 * HTML Renderer Service
 * Converts a ReportTemplate (JSON) + InvoiceData into a complete HTML document.
 *
 * This is the core render engine. It takes the visual template designed in the
 * canvas and produces HTML output that matches the Zureo ERP template format.
 *
 * The output HTML can be:
 *   1. Displayed in the preview iframe (with data already resolved)
 *   2. Sent to Puppeteer for PDF generation
 *   3. Exported as an HTML template with Zureo directives (z-code, z-if)
 */
import { Injectable } from '@angular/core';
import {
  ReportTemplate,
  TemplateElement,
  TextElement,
  DataFieldElement,
  FormulaElement,
  ImageElement,
  LineElement,
  RectangleElement,
  QRCodeElement,
  BarcodeElement,
  InvoiceData,
  FontSettings,
  ElementStyle,
  FormatDefinition,
  SectionDefinition,
  DetailSectionDefinition
} from '../../../core/models/template.model';
import { mmToPx } from '../utils/coordinate-utils';
import { evaluateExpression } from '../utils/expression-evaluator';
import QRCode from 'qrcode';
import JsBarcode from 'jsbarcode';
import { RenderArtifact, RenderEvidence } from './render-evidence';
import { FiscalRole } from '../../../core/models/fiscal.model';
import { fiscalZones, GENERATED_DETAIL_ROLES } from '../utils/fiscal-identification';
import { describeFieldEvidence } from '../utils/fiscal-field-evidence';

/** Options for HTML generation */
export interface RenderOptions {
  /** Optional observation sink, scoped to a single synchronous render. */
  evidence?: RenderEvidence;
  printSurface?: boolean;
  /** If true, resolve data bindings. If false, output z-code directives */
  resolveData: boolean;
  /** If true, include @media print styles */
  includePrintStyles: boolean;
  /** Page size for CSS @page */
  pageSize: 'A4' | 'Letter';
  /** Include grid/guides for design mode */
  designMode: boolean;
}

const DEFAULT_RENDER_OPTIONS: RenderOptions = {
  resolveData: true,
  includePrintStyles: true,
  pageSize: 'A4',
  designMode: false
};

@Injectable({
  providedIn: 'root'
})
export class HtmlRendererService {
  renderWithEvidence(template: ReportTemplate, data: InvoiceData, printSurface = false): RenderArtifact {
    const evidence: RenderEvidence = { version: '1.0', printSurface, elements: [], content: [], diagnostics: [] };
    for (const key of ['header', 'detail', 'footer'] as const) {
      const section = template.sections[key];
      for (const element of section.elements) if (element.style.namedStyle) evidence.diagnostics.push({
        code: 'unsupported-feature', elementId: element.id, section: key,
        message: 'El renderer usa estilos directos; el estilo con nombre todavía no se aplica.' });
      if (!section.printOnEveryPage || !section.printOnFirstPage || !section.printOnLastPage) evidence.diagnostics.push({
        code: 'unsupported-feature', section: key, coverageImpact: 'repetition', message: 'Las opciones de repetición de sección requieren revisión manual.' });
    }
    if (this.isTicketFormat(template)) for (const el of template.sections.detail.elements) {
      evidence.elements.push({ id: el.id, section: 'detail', emitted: false, roles: [...(el.fiscalRoles ?? [])] });
      evidence.diagnostics.push({ code: 'omitted-element', elementId: el.id, section: 'detail',
        message: 'El formato ticket usa detalle generado y omite el elemento posicionado.' });
    }
    if (template.sections.footer.elements.length) evidence.diagnostics.push({ code: 'unsupported-feature', section: 'footer', coverageImpact: 'informational',
      message: 'El pie personalizado sustituye los subtotales automáticos, incluso si sus elementos resultan ocultos.' });
    for (const key of ['pageHeader', 'pageFooter'] as const) {
      if (template.sections[key]) evidence.diagnostics.push({ code: 'unsupported-feature', section: key,
        message: 'La sección repetida personalizada requiere revisión manual.' });
    }
    if (template.page.dynamicHeight) evidence.diagnostics.push({ code: 'unsupported-feature', coverageImpact: 'physical-support',
      message: 'La salida del navegador usa el ancho del molde y la longitud medida. Confirmá el tamaño y el corte en el controlador de impresión.' });
    let html = this.renderToHtml(template, data, { evidence, printSurface });
    // Controlled renderer output: annotate generated blocks without a DOM round trip.
    html = html.replace(/<(div|table)( class="(detail-table|ticket-item|subtotals-block|ticket-subtotals-block)")/g,
      (match, tag: string, cls: string, kind: string) => {
        const id = `generated-block-${evidence.generated?.length ?? 0}`;
        (evidence.generated ??= []).push({ id, kind });
        return `<${tag} data-render-generated="${id}"${cls}`;
      });
    html = html.replace(/class="section section-(header|detail|footer)"/g,
      (match, section: string) => `${match} data-render-section="${section}"`);
    html = html.replace(/<tr(?=[\s>])/g, () => {
      const id = `generated-block-${evidence.generated?.length ?? 0}`;
      (evidence.generated ??= []).push({ id, kind: 'generated-row' });
      return `<tr data-render-generated="${id}"`;
    });
    const fiscalPaths = new Set(evidence.content?.flatMap(content => content.fields?.flatMap(field => field.fiscalPath ? [field.fiscalPath] : []) ?? []));
    if (fiscalPaths.size) evidence.fieldCoverage = [...fiscalPaths].map(fiscalPath => ({
      fiscalPath, state: 'partial',
      evidenceIds: evidence.content!.filter(content => content.fields?.some(field => field.fiscalPath === fiscalPath)).map(content => content.instanceId),
      reason: 'Binding explícito observado; falta verificar salida visible y cobertura de todo el campo.'
    }));
    return { html, evidence, inputSnapshot: JSON.stringify({ template, data }) };
  }

  /**
   * Render a complete HTML document from template + data
   */
  renderToHtml(
    template: ReportTemplate,
    data: InvoiceData,
    options: Partial<RenderOptions> = {}
  ): string {
    const opts = { ...DEFAULT_RENDER_OPTIONS, ...options };
    const page = template.page;

    const css = this.generateCSS(template, opts);
    const headerHtml = this.renderSection(template.sections.header, 'header', template, data, opts);
    const detailHtml = this.renderDetailSection(template.sections.detail, template, data, opts);
    const footerHtml = this.renderSection(template.sections.footer, 'footer', template, data, opts);

    return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${this.escapeHtml(template.metadata.name)}</title>
  <style type="text/css">
${css}
  </style>
</head>
<body>
  <div class="page">
    <div class="section section-header">
${headerHtml}
    </div>
    <div class="section section-detail">
${detailHtml}
    </div>
    <div class="section section-footer">
${footerHtml}
    </div>
  </div>
</body>
</html>`;
  }

  /**
   * Render only the preview HTML (for iframe srcdoc)
   */
  renderPreview(template: ReportTemplate, data: InvoiceData): string {
    return this.renderToHtml(template, data, {
      resolveData: true,
      includePrintStyles: true,
      designMode: false
    });
  }

  /**
   * Export as Zureo HTML template (with z-code directives, no data resolved)
   */
  exportAsZureoTemplate(template: ReportTemplate): string {
    const emptyData: InvoiceData = {
      invoice: {},
      invoiceLines: [],
      company: {}
    };
    return this.renderToHtml(template, emptyData, {
      resolveData: false,
      includePrintStyles: true,
      designMode: false
    });
  }

  // ─────────────────────────────────────────────────────────────────
  // CSS Generation
  // ─────────────────────────────────────────────────────────────────

  private generateCSS(template: ReportTemplate, opts: RenderOptions): string {
    const page = template.page;
    const widthPx = mmToPx(page.width);
    const heightPx = mmToPx(page.height);
    const defaultFont = page.defaultFont;

    let css = `
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: ${defaultFont.family}, sans-serif;
      font-size: ${defaultFont.size}pt;
      color: ${defaultFont.color};
      background: ${opts.designMode ? '#e8e8e8' : '#fff'};
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .page {
      width: ${widthPx}px;
      min-height: ${heightPx}px;
      margin: 0 auto;
      background: #fff;
      position: relative;
      padding: ${mmToPx(page.margins.top)}px ${mmToPx(page.margins.right)}px ${mmToPx(page.margins.bottom)}px ${mmToPx(page.margins.left)}px;
      ${opts.designMode ? 'box-shadow: 0 2px 12px rgba(0,0,0,0.15);' : ''}
    }
    .section {
      position: relative;
      width: 100%;
      overflow: visible;
    }
    .section-header {
      min-height: ${mmToPx(template.sections.header.height)}px;
    }
    .section-detail {
      min-height: ${mmToPx(template.sections.detail.height)}px;
    }
    .section-footer {
      min-height: ${mmToPx(template.sections.footer.height)}px;
    }
    .element {
      position: absolute;
      overflow: hidden;
    }
    .element-text {
      white-space: pre-wrap;
      word-break: break-word;
      line-height: 1.3;
    }
    .element-datafield {
      line-height: 1.3;
    }
    .element-formula {
      line-height: 1.3;
    }
    .element-image img {
      width: 100%;
      height: 100%;
      display: block;
    }
    .element-line {
      overflow: visible;
    }
    .detail-table {
      width: 100%;
      border-collapse: collapse;
      font-size: ${defaultFont.size}pt;
    }
    .detail-table th {
      font-weight: 600;
      border-bottom: 1px solid #b1b1b1;
      padding: 4px 6px;
      text-align: left;
    }
    .detail-table td {
      padding: 3px 6px;
      border-bottom: 1px solid #e8e8e8;
    }
    .subtotals-block {
      margin-top: 12px;
      text-align: right;
    }
    .subtotals-table {
      width: 100%;
      max-width: 400px;
      float: right;
      font-size: 13px;
      text-align: right;
    }
    .subtotals-table td {
      padding: 2px 4px;
    }
    .st-lbl { width: 50%; }
    .st-val { text-align: right; width: 50%; }
    .total-row td {
      font-weight: bold;
      font-size: 14px;
      border-top: 1px solid #333;
      padding-top: 4px;
    }
    .comentario {
      border-top: 1px solid #b1b1b1;
      border-bottom: 1px solid #b1b1b1;
      margin-top: 10px;
      padding: 5px;
      text-align: left;
      font-size: 12px;
      white-space: pre-line;
    }
    /* ─── Ticket detail styles ─── */
    .ticket-detail-header {
      display: flex;
      justify-content: space-between;
      font-weight: 600;
      font-size: ${defaultFont.size}pt;
      border-bottom: 1px solid #b1b1b1;
      padding: 2px 0 4px 0;
      margin-bottom: 4px;
    }
    .ticket-item {
      padding: 4px 0;
      border-bottom: 1px solid #e8e8e8;
      font-size: ${defaultFont.size}pt;
    }
    .ticket-item-name {
      font-size: ${defaultFont.size}pt;
      line-height: 1.3;${opts.resolveData && this.isTicketFormat(template) ? '\n      overflow-wrap: anywhere;' : ''}
    }
    .ticket-item-date {
      font-size: ${Math.max(defaultFont.size - 1, 7)}pt;
      color: #555;
      line-height: 1.3;
    }
    .ticket-item-qty-row {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      line-height: 1.3;
    }
    .ticket-item-qty {
      font-size: ${defaultFont.size}pt;
    }
    .ticket-item-subtotal {
      font-size: ${defaultFont.size}pt;
      text-align: right;
      font-weight: 500;
    }
    .ticket-subtotals-block {
      margin-top: 6px;
      text-align: right;
    }
    .ticket-subtotals-table {
      width: 100%;
      font-size: ${defaultFont.size}pt;
      text-align: right;
    }
    .ticket-subtotals-table td {
      padding: 1px 0;
    }
    .tst-lbl { text-align: left; width: 60%; }
    .tst-val { text-align: right; width: 40%; }
    .ticket-total-row td {
      font-weight: bold;
      font-size: ${Math.min(defaultFont.size + 2, 14)}pt;
      border-top: 1px solid #333;
      padding-top: 3px;
    }`;

    if (opts.resolveData && template.metadata.fiscalOrigin?.recipeVersion === 1 && page.paperType === 'a4') {
      css += '\n    .detail-table td, .element-datafield { overflow-wrap: anywhere; }';
    }

    if (opts.printSurface) {
      css += `
    .page { margin: 0; min-height: 0; box-shadow: none; }
    .element-screen-only { display: none !important; }
    @page { size: ${page.dynamicHeight ? 'auto' : `${page.width}mm ${page.height}mm`}; margin: 0; }`;
      return css;
    }

    if (opts.includePrintStyles) {
      css += `
    @media print {
      body { background: #fff; }
      .page {
        width: 100%;
        min-height: auto;
        margin: 0;
        padding: ${mmToPx(page.margins.top)}px ${mmToPx(page.margins.right)}px ${mmToPx(page.margins.bottom)}px ${mmToPx(page.margins.left)}px;
        box-shadow: none;
      }
      @page {
        size: ${page.dynamicHeight ? 'auto' : `${page.width}mm ${page.height}mm`};
        margin: 0;
      }
    }`;
    }

    css += `\n @media screen { .element-print-only { display: none !important; } }
      @media print { .element-screen-only { display: none !important; } }`;
    return css;
  }

  // ─────────────────────────────────────────────────────────────────
  // Section Rendering
  // ─────────────────────────────────────────────────────────────────

  private renderSection(
    section: SectionDefinition,
    sectionName: string,
    template: ReportTemplate,
    data: InvoiceData,
    opts: RenderOptions
  ): string {
    if (!section || !section.elements.length) return '';

    let html = '';
    // Sort by zIndex for correct layering
    const sortedElements = [...section.elements].sort((a, b) => a.zIndex - b.zIndex);

    for (const element of sortedElements) {
      html += this.renderElement(element, template, data, opts);
    }

    return html;
  }

  private renderDetailSection(
    section: DetailSectionDefinition,
    template: ReportTemplate,
    data: InvoiceData,
    opts: RenderOptions
  ): string {
    const isTicket = this.isTicketFormat(template);
    // Check if the footer section has elements — if so, the user controls
    // subtotals/totals via footer elements and we should NOT auto-render them
    // inside the detail table to avoid duplication.
    const footerHasElements = (template.sections.footer?.elements?.length ?? 0) > 0 ||
      (opts.resolveData && (data.fiscal?.cfeType === 181 || data.fiscal?.cfeType === 182));
    let html = '';

    // Render any positioned elements in the detail section (column headers, etc.)
    // For ticket format, skip positioned column headers — we use our own layout
    if (section.elements.length > 0 && !isTicket) {
      const sortedElements = [...section.elements].sort((a, b) => a.zIndex - b.zIndex);
      for (const element of sortedElements) {
        html += this.renderElement(element, template, data, opts);
      }
    }

    // Calculate offset to clear positioned elements (column headers, lines)
    let tableOffsetMm = 0;
    if (section.elements.length > 0 && !isTicket) {
      tableOffsetMm = Math.max(
        ...section.elements.map(el => el.position.y + el.size.height)
      );
    }
    const tableOffsetPx = tableOffsetMm > 0 ? mmToPx(tableOffsetMm + 1) : 0;

    // Render the detail lines
    if (opts.resolveData && data.invoiceLines && data.invoiceLines.length > 0) {
      if (isTicket) {
        html += this.renderTicketDetailTable(section, template, data, opts, footerHasElements);
      } else {
        html += this.renderDetailTable(section, data, opts, tableOffsetPx, footerHasElements);
      }
    } else if (!opts.resolveData) {
      // Export mode: output z-code directives for the detail table
      if (isTicket) {
        html += this.renderTicketDetailDirectives(section);
      } else {
        html += this.renderDetailTableDirectives(section);
      }
    }

    return html;
  }

  /**
   * Detect if the template uses a ticket format
   */
  private isTicketFormat(template: ReportTemplate): boolean {
    return template.page.dynamicHeight === true ||
      template.page.paperType === 'ticket-58' ||
      template.page.paperType === 'ticket-80';
  }

  /**
   * Render the articles detail table with resolved data
   */
  /**
   * Build inline CSS from a dataField element's style (font, color, alignment).
   */
  private buildCellStyle(el: DataFieldElement | undefined, fallbackAlign: string): string {
    if (!el) return `text-align:${fallbackAlign}`;
    const parts: string[] = [];
    parts.push(`text-align:${el.style.textAlign || fallbackAlign}`);
    const font = el.style.font;
    if (font) {
      if (font.family) parts.push(`font-family:${font.family}, sans-serif`);
      if (font.size) parts.push(`font-size:${font.size}pt`);
      if (font.weight && font.weight !== 'normal') parts.push(`font-weight:${font.weight}`);
      if (font.style && font.style !== 'normal') parts.push(`font-style:${font.style}`);
      if (font.color) parts.push(`color:${font.color}`);
    }
    if (el.style.backgroundColor) parts.push(`background-color:${el.style.backgroundColor}`);
    return parts.join(';');
  }

  /** Render-local identities never change stored template elements. */
  private generatedContent(opts: RenderOptions, path?: string, explicitRoles?: FiscalRole[], extraPaths: string[] = []): string {
    if (!opts.evidence) return '';
    const content = opts.evidence.content ??= [];
    const field = path?.replace(/^(invoiceLines|Articulos)\.\d+\./, '');
    const roles = explicitRoles ?? (field ? GENERATED_DETAIL_ROLES[field] ?? [] : []);
    const instanceId = 'generated-content-' + content.length;
    content.push({ instanceId, origin: 'generated', section: 'detail',
      sourcePaths: path ? [path, ...extraPaths] : [], roles: [...roles], zones: fiscalZones(roles),
      fields: describeFieldEvidence(path ? [path, ...extraPaths] : []),
      emitted: true, semanticSource: 'renderer-contract', association: roles.length > 1 ? 'composite' : 'whole' });
    return ' data-render-content="' + instanceId + '"';
  }

  private renderDetailTable(
    section: DetailSectionDefinition,
    data: InvoiceData,
    opts: RenderOptions,
    tableOffsetPx: number = 0,
    skipSubtotals: boolean = false
  ): string {
    const lines = data.invoiceLines || data.Articulos || [];
    const isImpIncluidos = data.isImpIncluidos;

    // Find dataField elements to extract their styles for each column
    const dataFields = section.elements.filter(
      (el): el is DataFieldElement => el.type === 'dataField'
    );
    const fieldByBinding = (binding: string) =>
      dataFields.find(f => f.binding.source === binding);

    const colCodigo = fieldByBinding('Articulo.Codigo');
    const colNombre = fieldByBinding('Articulo.Nombre');
    const colCantidad = fieldByBinding('Cantidad');
    const colUnitario = fieldByBinding('PrecioUnitario') || fieldByBinding('PrecioUnitarioNeto');
    const colDescuento = fieldByBinding('Descuento');
    const colSubtotal = fieldByBinding('SubTotal');

    // Generate column CSS classes once instead of repeating inline styles per cell.
    const colDefs = [
      { cls: 'dc-cod', el: colCodigo, fallback: 'left' },
      { cls: 'dc-nom', el: colNombre, fallback: 'left' },
      { cls: 'dc-qty', el: colCantidad, fallback: 'center' },
      { cls: 'dc-unit', el: colUnitario, fallback: 'right' },
      { cls: 'dc-desc', el: colDescuento, fallback: 'right' },
      { cls: 'dc-sub', el: colSubtotal, fallback: 'right' }
    ];
    let colCss = '<style>';
    for (const col of colDefs) {
      colCss += `.${col.cls}{${this.buildCellStyle(col.el, col.fallback)}}`;
    }
    colCss += '</style>\n';

    // Wrap in a div with padding-top to clear the absolutely positioned headers.
    let html = colCss;
    if (tableOffsetPx > 0) {
      html += `      <div style="padding-top: ${tableOffsetPx}px;">\n`;
    }
    html += '      <table class="detail-table">\n';
    if (section.showColumnHeaders) {
      html += '        <thead><tr><th>Código</th><th>Descripción</th><th>Cant.</th><th>Unitario</th><th>Desc.</th><th>Importe</th></tr></thead>\n';
    }
    html += '        <tbody>\n';

    for (const [rowIndex, line] of lines.entries()) {
      const art = line['Articulo'] || {};
      const codigo = art['Codigo'] || '';
      const nombre = art['Nombre'] || '';
      const cantidad = line['Cantidad'] ?? 0;
      const unitario = isImpIncluidos
        ? (line['PrecioUnitario'] ?? 0)
        : (line['PrecioUnitarioNeto'] ?? 0);
      const descuento = line['Descuento'] ?? 0;
      const subtotal = line['SubTotal'] ?? 0;

      html += `          <tr${opts.evidence ? ` data-render-source="invoiceLines.${rowIndex}"` : ''}>
            <td class="dc-cod"${this.generatedContent(opts, `${data.invoiceLines ? 'invoiceLines' : 'Articulos'}.${rowIndex}.Articulo.Codigo`)}>${this.escapeHtml(String(codigo))}</td>
            <td class="dc-nom"${this.generatedContent(opts, `${data.invoiceLines ? 'invoiceLines' : 'Articulos'}.${rowIndex}.Articulo.Nombre`, ['detail.description'], [`${data.invoiceLines ? 'invoiceLines' : 'Articulos'}.${rowIndex}.Articulo.Codigo`])}>${this.escapeHtml(String(nombre))}</td>
            <td class="dc-qty"${this.generatedContent(opts, `${data.invoiceLines ? 'invoiceLines' : 'Articulos'}.${rowIndex}.Cantidad`)}>${this.escapeHtml(String(cantidad))}</td>
            <td class="dc-unit"${this.generatedContent(opts, `${data.invoiceLines ? 'invoiceLines' : 'Articulos'}.${rowIndex}.${isImpIncluidos ? 'PrecioUnitario' : 'PrecioUnitarioNeto'}`)}>${this.formatNumber(unitario)}</td>
            <td class="dc-desc"${this.generatedContent(opts, `${data.invoiceLines ? 'invoiceLines' : 'Articulos'}.${rowIndex}.Descuento`)}>${this.formatNumber(descuento)}</td>
            <td class="dc-sub"${this.generatedContent(opts, `${data.invoiceLines ? 'invoiceLines' : 'Articulos'}.${rowIndex}.SubTotal`)}>${this.formatNumber(subtotal)}</td>
          </tr>\n`;
    }

    html += `        </tbody>
      </table>\n`;

    // Subtotals block — only if footer doesn't have its own elements
    if (!skipSubtotals) {
      html += this.renderSubtotals(data, opts);
    }

    if (tableOffsetPx > 0) {
      html += `      </div>\n`;
    }

    return html;
  }

  /**
   * Render the articles detail for ticket format (grouped vertical layout).
   * Each article is a block:
   *   (Código) Nombre
   *   dd/MM/yyyy
   *   x{cantidad}   {unitario}           {subtotal}
   */
  private renderTicketDetailTable(
    section: DetailSectionDefinition,
    template: ReportTemplate,
    data: InvoiceData,
    opts: RenderOptions,
    skipSubtotals: boolean = false
  ): string {
    const lines = data.invoiceLines || data.Articulos || [];
    const isImpIncluidos = data.isImpIncluidos;

    let html = `      <div class="ticket-detail-header">
        <span>DESCRIPCI&Oacute;N</span>
        <span>SUBTOTAL</span>
      </div>\n`;

    for (const [rowIndex, line] of lines.entries()) {
      const art = line['Articulo'] || {};
      const codigo = art['Codigo'] || '';
      const nombre = art['Nombre'] || '';
      const cantidad = line['Cantidad'] ?? 0;
      const unitario = isImpIncluidos
        ? (line['PrecioUnitario'] ?? 0)
        : (line['PrecioUnitarioNeto'] ?? 0);
      const subtotal = line['SubTotal'] ?? 0;
      const fechaArt = line['FechaArticulo'] || '';

      html += `      <div class="ticket-item"${opts.evidence ? ` data-render-source="invoiceLines.${rowIndex}"` : ''}>\n`;
      // Line 1: (Code) Name
      html += `        <div class="ticket-item-name"${this.generatedContent(opts, `${data.invoiceLines ? 'invoiceLines' : 'Articulos'}.${rowIndex}.Articulo.Nombre`, ['detail.description'], [`${data.invoiceLines ? 'invoiceLines' : 'Articulos'}.${rowIndex}.Articulo.Codigo`])}>(${this.escapeHtml(String(codigo))}) ${this.escapeHtml(String(nombre))}</div>\n`;
      // Line 2: Date (if available)
      if (fechaArt) {
        html += `        <div class="ticket-item-date"${this.generatedContent(opts, `${data.invoiceLines ? 'invoiceLines' : 'Articulos'}.${rowIndex}.FechaArticulo`)}>${this.formatDate(String(fechaArt), 'dd/MM/yyyy')}</div>\n`;
      }
      // Line 3: x{qty}  {unit price}   |   {subtotal}
      html += `        <div class="ticket-item-qty-row">
          <span class="ticket-item-qty"${this.generatedContent(opts, `${data.invoiceLines ? 'invoiceLines' : 'Articulos'}.${rowIndex}.Cantidad`, ['detail.quantity', 'detail.unit-price'], [`${data.invoiceLines ? 'invoiceLines' : 'Articulos'}.${rowIndex}.${isImpIncluidos ? 'PrecioUnitario' : 'PrecioUnitarioNeto'}`])}>x${this.escapeHtml(String(cantidad))}\u00A0\u00A0\u00A0\u00A0\u00A0\u00A0${this.formatNumber(unitario)}</span>
          <span class="ticket-item-subtotal"${this.generatedContent(opts, `${data.invoiceLines ? 'invoiceLines' : 'Articulos'}.${rowIndex}.SubTotal`)}>${this.formatNumber(subtotal)}</span>
        </div>\n`;
      html += `      </div>\n`;
    }

    // Subtotals in ticket format — only if footer doesn't have its own elements
    if (!skipSubtotals) {
      html += this.renderTicketSubtotals(data, opts);
    }

    return html;
  }

  /**
   * Render subtotals for ticket format (full-width, compact)
   */
  private renderTicketSubtotals(data: InvoiceData, opts: RenderOptions): string {
    let html = `      <div class="ticket-subtotals-block">
        <div style="font-size: 9pt; text-align:left; margin: 6px 0 4px 0;">Moneda: ${data.Moneda?.ISO4217 || 'UYU'}</div>
        <table class="ticket-subtotals-table">
          <tbody>\n`;

    // Discount global
    if (data.hasDtoGlobal) {
      html += `            <tr>
              <td class="tst-lbl"${this.generatedContent(opts)}>Descuento:</td>
              <td class="tst-val"${this.generatedContent(opts, 'MontoDtoGlobal')}>${this.formatNumber(data.MontoDtoGlobal || 0)}</td>
            </tr>\n`;
    }

    // Subtotal
    if (!data.isCFE) {
      html += `            <tr>
              <td class="tst-lbl"${this.generatedContent(opts)}>Subtotal:</td>
              <td class="tst-val"${this.generatedContent(opts, 'Subtotal')}>${this.formatNumber(data.Subtotal || 0)}</td>
            </tr>\n`;

      // Impuestos
      const impuestos = data.Impuestos || [];
      for (const imp of impuestos) {
        html += `            <tr>
              <td class="tst-lbl"${this.generatedContent(opts)}>${this.escapeHtml(imp.Nombre)}:</td>
              <td class="tst-val"${this.generatedContent(opts, `Impuestos.${impuestos.indexOf(imp)}.Valor`)}>${this.formatNumber(imp.Valor)}</td>
            </tr>\n`;
      }
    } else {
      // CFE desglosados
      const desglosados = data.SubtotalesDesglosados || [];
      for (const s of desglosados) {
        html += `            <tr>
              <td class="tst-lbl"${this.generatedContent(opts)}>${this.escapeHtml(s.Key)}:</td>
              <td class="tst-val"${this.generatedContent(opts, `SubtotalesDesglosados.${desglosados.indexOf(s)}.Value`)}>${this.formatNumber(s.Value)}</td>
            </tr>\n`;
      }
    }

    // Redondeo
    if (data.hasRedondeo) {
      html += `            <tr>
              <td class="tst-lbl"${this.generatedContent(opts)}>Redondeo:</td>
              <td class="tst-val"${this.generatedContent(opts, 'Redondeo')}>${this.formatNumber(data.Redondeo || 0)}</td>
            </tr>\n`;
    }

    // Total
    const simbolo = data.Moneda?.Simbolo || '$';
    html += `            <tr class="ticket-total-row">
              <td class="tst-lbl"${this.generatedContent(opts)}>Total:</td>
              <td class="tst-val"${this.generatedContent(opts, 'Total')}>${simbolo} ${this.formatNumber(data.Total || 0)}</td>
            </tr>\n`;

    html += `          </tbody>
        </table>
      </div>\n`;

    return html;
  }

  /**
   * Render ticket detail as z-code directives (for template export)
   */
  private renderTicketDetailDirectives(section: DetailSectionDefinition): string {
    return `      <div class="ticket-detail-header">
        <span>DESCRIPCI&Oacute;N</span>
        <span>SUBTOTAL</span>
      </div>
      <div z-code="true" z-override-parent="true">
        HTML(\`<div class="ticket-item">
          <div class="ticket-item-name">(@cod) @nombre</div>
          <div class="ticket-item-date">@fecha</div>
          <div class="ticket-item-qty-row">
            <span class="ticket-item-qty">x@cant&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;@unitario</span>
            <span class="ticket-item-subtotal">@subtotal</span>
          </div>
        </div>\`, Articulos.map( function (art) {
          return { cod: art.Articulo.Codigo,
                   nombre: art.Articulo.Nombre,
                   fecha: art.FechaArticulo ? DateFormat(art.FechaArticulo, 'dd/MM/yyyy') : '',
                   cant: art.Cantidad,
                   unitario: Format(isImpIncluidos ? UnitarioBruto(art) : UnitarioNeto(art)),
                   subtotal: Format(TotalConDto(art)) }
        } ))
      </div>\n`;
  }

  /**
   * Render subtotals, taxes, total
   */
  private renderSubtotals(data: InvoiceData, opts: RenderOptions): string {
    let html = `      <div class="subtotals-block">
        <div style="font-size: 12px; text-align:left;">Moneda: ${data.Moneda?.ISO4217 || 'UYU'}</div>
        <table class="subtotals-table">
          <tbody>\n`;

    // Discount global
    if (data.hasDtoGlobal) {
      html += `            <tr>
              <td class="st-lbl"${this.generatedContent(opts)}>Descuento:</td>
              <td class="st-val"${this.generatedContent(opts, 'MontoDtoGlobal')}>(${this.formatNumber(data.invoice?.['PorcentajeDescGlobal'] || 0)} %) ${this.formatNumber(data.MontoDtoGlobal || 0)}</td>
            </tr>\n`;
    }

    // Subtotal
    if (!data.isCFE) {
      html += `            <tr>
              <td class="st-lbl"${this.generatedContent(opts)}>Subtotal:</td>
              <td class="st-val"${this.generatedContent(opts, 'Subtotal')}>${this.formatNumber(data.Subtotal || 0)}</td>
            </tr>\n`;

      // Impuestos
      const impuestos = data.Impuestos || [];
      for (const imp of impuestos) {
        html += `            <tr>
              <td class="st-lbl"${this.generatedContent(opts)}>${this.escapeHtml(imp.Nombre)} :</td>
              <td class="st-val"${this.generatedContent(opts, `Impuestos.${impuestos.indexOf(imp)}.Valor`)}>${this.formatNumber(imp.Valor)}</td>
            </tr>\n`;
      }
    } else {
      // CFE desglosados
      const desglosados = data.SubtotalesDesglosados || [];
      for (const s of desglosados) {
        html += `            <tr>
              <td class="st-lbl"${this.generatedContent(opts)}>${this.escapeHtml(s.Key)} :</td>
              <td class="st-val"${this.generatedContent(opts, `SubtotalesDesglosados.${desglosados.indexOf(s)}.Value`)}>${this.formatNumber(s.Value)}</td>
            </tr>\n`;
      }
    }

    // Redondeo
    if (data.hasRedondeo) {
      html += `            <tr>
              <td class="st-lbl"${this.generatedContent(opts)}>Redondeo:</td>
              <td class="st-val"${this.generatedContent(opts, 'Redondeo')}>${this.formatNumber(data.Redondeo || 0)}</td>
            </tr>\n`;
    }

    // Total
    const simbolo = data.Moneda?.Simbolo || '$';
    html += `            <tr class="total-row">
              <td class="st-lbl"${this.generatedContent(opts)}>Total:</td>
              <td class="st-val"${this.generatedContent(opts, 'Total')}>${simbolo} ${this.formatNumber(data.Total || 0)}</td>
            </tr>\n`;

    html += `          </tbody>
        </table>
      </div>\n`;

    return html;
  }

  /**
   * Render detail table as z-code directives (for template export)
   */
  private renderDetailTableDirectives(section: DetailSectionDefinition): string {
    return `      <table class="detail-table">
        <tr>
          <div z-code="true" z-override-parent="true"> HTML(\`<th style="@estilos">@campo</th>\`,
            [{estilos: "width: 18%; text-align:left", campo:"CÓDIGO" },
            {estilos: "width: 35%; text-align:left", campo:"DESCRIPCIÓN" },
            {estilos: "width: 8%; text-align:center", campo:"CANT." },
            {estilos: "width: 14%; text-align:right", campo:"UNITARIO" },
            {estilos: "width: 10%; text-align:right", campo:"DESC" },
            {estilos: "width: 15%; text-align:right", campo:"IMPORTE" }
            ]) </div>
        </tr>
      </table>
      <table class="detail-table">
        <div z-code="true" z-override-parent="true">
          HTML('<tr><td style="@codstyle">@cod</td>
                <td style="@nomstyle">@nombre</td>
                <td style="@cantstyle">@cant</td>
                <td style="@unitstyle">@unitario</td>
                <td style="@descstyle">@desc</td>
                <td style="@subtstyle">@subtotal</td></tr>', Articulos.map( function (art) {
                  return { codstyle:"width: 18%; text-align:left", cod: art.Articulo.Codigo,
                           nomstyle:"width: 35%; text-align:left", nombre: art.Articulo.Nombre,
                           cantstyle:"width: 8%; text-align:center", cant: art.Cantidad,
                           unitstyle:"width: 14%; text-align:right", unitario: Format(isImpIncluidos ? UnitarioBruto(art) : UnitarioNeto(art)),
                           descstyle: "width: 10%; text-align:right", desc: Format(Dto(art)),
                           subtstyle: "width: 15%; text-align:right", subtotal: Format(TotalConDto(art)) }
                } ))
        </div>
      </table>\n`;
  }

  // ─────────────────────────────────────────────────────────────────
  // Element Rendering
  // ─────────────────────────────────────────────────────────────────

  private renderElement(
    element: TemplateElement, template: ReportTemplate, data: InvoiceData, opts: RenderOptions
  ): string {
    const section = (['header', 'detail', 'footer'] as const).find(key => template.sections[key].elements.includes(element)) ?? 'unknown';
    const start = opts.evidence?.diagnostics.length ?? 0;
    let html = this.renderElementContent(element, template, data, opts);
    const classes = `${element.screenOnly ? ' element-screen-only' : ''}${element.printOnly ? ' element-print-only' : ''}`;
    if (html && classes) html = html.replace('class="element', `class="element${classes}`);
    if (opts.evidence) {
      const roles = [...(element.fiscalRoles ?? [])];
      opts.evidence.content?.push({ instanceId: 'element:' + section + ':' + element.id, origin: 'template',
        elementId: element.id, section, roles, zones: fiscalZones(roles),
        fields: describeFieldEvidence(element.type === 'dataField' ? [element.binding.source] :
          element.type === 'qrCode' || element.type === 'barcode' ? [element.dataBinding] : []).map(field => ({ ...field,
            ...(element.type === 'dataField' ? { presentation: element.binding.format ? 'formatted' as const : 'raw' as const,
              ...(element.binding.format?.type === 'date' && ['yyyy-MM-dd', 'dd/MM/yyyy'].includes(element.binding.format.pattern ?? 'dd/MM/yyyy') ? {
                dateFormat: (element.binding.format.pattern ?? 'dd/MM/yyyy') as 'yyyy-MM-dd' | 'dd/MM/yyyy'
              } : {}),
              ...(element.binding.format && ['number', 'currency'].includes(element.binding.format.type) ? { numericFormat: {
                decimalSeparator: ',' as const, groupingSeparator: '.' as const, fractionDigits: element.binding.format.decimals ?? 2,
                prefix: element.binding.format.type === 'currency' ? element.binding.format.currencyCode === 'USD' ? 'US$ ' : '$ ' : ''
              } } : {}) } : {}) })),
        sourcePaths: element.type === 'dataField' ? [element.binding.source] :
          element.type === 'qrCode' || element.type === 'barcode' ? [element.dataBinding] : [],
        emitted: !!html, semanticSource: 'declared', association: roles.length > 1 ? 'composite' : 'whole' });
      opts.evidence.elements.push({ id: element.id, section, emitted: !!html, roles: [...(element.fiscalRoles ?? [])] });
      for (const diagnostic of opts.evidence.diagnostics.slice(start)) {
        diagnostic.elementId = element.id; diagnostic.section = section;
      }
      if (html) html = html.replace('<div ', `<div data-render-element="${this.escapeHtml(element.id)}" data-render-section="${section}" `);
    }
    return html;
  }

  private renderElementContent(
    element: TemplateElement,
    template: ReportTemplate,
    data: InvoiceData,
    opts: RenderOptions
  ): string {
    // Check visibility
    if (!this.evaluateVisibility(element, data, opts)) {
      return '';
    }

    const posStyle = this.getPositionCSS(element);
    const contentStyle = this.getContentCSS(element, template);

    switch (element.type) {
      case 'text':
        return this.renderTextElement(element, posStyle, contentStyle);
      case 'dataField':
        return this.renderDataFieldElement(element, posStyle, contentStyle, data, opts);
      case 'formula':
        return this.renderFormulaElement(element, posStyle, contentStyle, data, opts);
      case 'image':
        return this.renderImageElement(element, posStyle, contentStyle, data, opts);
      case 'line':
        return this.renderLineElement(element, posStyle);
      case 'rectangle':
        return this.renderRectangleElement(element, posStyle);
      case 'qrCode':
        return this.renderQRElement(element, posStyle, data, opts);
      case 'barcode':
        return this.renderBarcodeElement(element, posStyle, data, opts);
      default:
        return '';
    }
  }

  private renderTextElement(el: TextElement, pos: string, content: string): string {
    return `      <div class="element element-text" style="${pos}${content}">${this.escapeHtml(el.content)}</div>\n`;
  }

  private renderDataFieldElement(
    el: DataFieldElement, pos: string, content: string,
    data: InvoiceData, opts: RenderOptions
  ): string {
    if (opts.resolveData) {
      const value = this.resolveBinding(el.binding.source, data);
      if (value == null && el.binding.defaultValue == null) opts.evidence?.diagnostics.push({
        code: 'missing-value', message: `Campo sin valor: ${el.binding.source}` });
      const formatted = this.formatFieldValue(el.binding, value);
      return `      <div class="element element-datafield" style="${pos}${content}">${this.escapeHtml(formatted)}</div>\n`;
    } else {
      // Export as z-code directive
      return `      <div class="element element-datafield" style="${pos}${content}" z-code="true">${el.binding.source}</div>\n`;
    }
  }

  formatFieldValue(binding: DataFieldElement['binding'], value: unknown): string {
    if (value == null) return binding.defaultValue ?? '';
    // Treat a fiscal YYYY-MM-DD value as a civil day when formatting it.
    const civilDate = binding.format?.type === 'date' && binding.source.startsWith('fiscal.') &&
      typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
    return binding.format ? this.applyFormat(civilDate ? value + 'T00:00:00' : value, binding.format) : String(value);
  }

  private renderFormulaElement(
    el: FormulaElement, pos: string, content: string,
    data: InvoiceData, opts: RenderOptions
  ): string {
    if (opts.resolveData) {
      const value = this.evaluateExpr(el.expression, data, opts);
      const formatted = el.format
        ? this.applyFormat(value, el.format)
        : String(value ?? '');
      return `      <div class="element element-formula" style="${pos}${content}">${this.escapeHtml(formatted)}</div>\n`;
    } else {
      return `      <div class="element element-formula" style="${pos}${content}" z-code="true">${this.escapeHtml(el.expression)}</div>\n`;
    }
  }

  private renderImageElement(
    el: ImageElement, pos: string, content: string,
    data: InvoiceData, opts: RenderOptions
  ): string {
    let src = '';
    if (el.source.url) {
      // Static URL always takes priority
      src = el.source.url;
    } else if (el.source.type === 'dataField' && el.source.binding && opts.resolveData) {
      src = this.resolveBinding(el.source.binding, data) || '';
    }

    if (src) {
      return `      <div class="element element-image" style="${pos}"><img src="${this.escapeHtml(src)}" style="object-fit: ${el.fit};" /></div>\n`;
    }
    if (opts.resolveData) opts.evidence?.diagnostics.push({ code: 'missing-value', message: 'La imagen no tiene un origen resuelto; se muestra un marcador.' });
    return `      <div class="element element-image" style="${pos} background: #f5f5f5; border: 1px dashed #ccc; display: flex; align-items: center; justify-content: center; font-size: 10px; color: #999;">Imagen</div>\n`;
  }

  private renderLineElement(el: LineElement, pos: string): string {
    const borderStyle = `${mmToPx(el.lineStyle.width)}px ${el.lineStyle.style} ${el.lineStyle.color}`;
    if (el.direction === 'horizontal') {
      return `      <div class="element element-line" style="${pos} border-top: ${borderStyle};"></div>\n`;
    } else {
      return `      <div class="element element-line" style="${pos} border-left: ${borderStyle};"></div>\n`;
    }
  }

  private renderRectangleElement(el: RectangleElement, pos: string): string {
    const shape = el.shapeType || 'rectangle';
    let style = pos;

    if (el.fillColor) style += ` background-color: ${el.fillColor};`;

    if (shape === 'ellipse') {
      style += ` border-radius: 50%;`;
      if (el.strokeColor) {
        style += ` border: ${mmToPx(el.strokeWidth || 0.3)}px ${el.strokeStyle || 'solid'} ${el.strokeColor};`;
      }
    } else if (shape === 'triangle') {
      style += ` clip-path: polygon(50% 0%, 0% 100%, 100% 100%);`;
    } else if (shape === 'diamond') {
      style += ` clip-path: polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%);`;
    } else {
      // rectangle
      if (el.strokeColor) {
        style += ` border: ${mmToPx(el.strokeWidth || 0.3)}px ${el.strokeStyle || 'solid'} ${el.strokeColor};`;
      }
      if (el.style.borderRadius) {
        style += ` border-radius: ${mmToPx(el.style.borderRadius)}px;`;
      }
    }

    let inner = '';
    // SVG stroke for triangle/diamond (clip-path clips borders)
    if ((shape === 'triangle' || shape === 'diamond') && el.strokeColor) {
      const path = shape === 'triangle'
        ? 'M 50,0 L 100,100 L 0,100 Z'
        : 'M 50,0 L 100,50 L 50,100 L 0,50 Z';
      inner = `<svg viewBox="0 0 100 100" preserveAspectRatio="none" style="position:absolute;inset:0;width:100%;height:100%;pointer-events:none;"><path d="${path}" fill="none" stroke="${el.strokeColor}" stroke-width="${mmToPx(el.strokeWidth || 0.3)}" vector-effect="non-scaling-stroke"/></svg>`;
    }

    return `      <div class="element element-rectangle" style="${style}">${inner}</div>\n`;
  }

  private renderQRElement(
    el: QRCodeElement, pos: string,
    data: InvoiceData, opts: RenderOptions
  ): string {
    if (opts.resolveData) {
      const qrData = this.resolveBinding(el.dataBinding, data);
      if (qrData == null || qrData === '') {
        opts.evidence?.diagnostics.push({ code: 'missing-value', message: 'El QR no tiene contenido resuelto.' });
        return `      <div class="element element-qrcode" style="${pos}" data-render-error="missing-value"></div>\n`;
      }
      const fgColor = el.foregroundColor || '#000000';
      const bgColor = el.backgroundColor || '#ffffff';
      const preset = opts.printSurface && el.size.width === el.size.height
        ? el.size.width === 28 ? { symbol: 22, margin: 3 } : el.size.width === 40 ? { symbol: 30, margin: 5 } : undefined
        : undefined;
      const svg = this.generateQRSvg(String(qrData), fgColor, bgColor, el.errorCorrection, opts, preset);
      if (svg.startsWith('<svg') && opts.evidence) {
        opts.evidence.qrPayloads ??= [];
        opts.evidence.qrPayloads.push({ elementId: el.id, payload: String(qrData) });
      }
      return `      <div class="element element-qrcode" style="${pos} overflow: hidden;">${svg}</div>\n`;
    }
    // Zureo directive mode — server-side QR generation
    return `      <div class="element" style="${pos}" z-code="true">HTML(\`<img src="data:image/png;base64,@base64" style="width:100%;height:100%;" />\`, { base64: QRBase64 })</div>\n`;
  }

  private renderBarcodeElement(
    el: BarcodeElement, pos: string,
    data: InvoiceData, opts: RenderOptions
  ): string {
    if (opts.resolveData) {
      const barcodeData = this.resolveBinding(el.dataBinding, data);
      if (barcodeData == null || barcodeData === '') {
        opts.evidence?.diagnostics.push({ code: 'missing-value', message: 'El código de barras no tiene contenido resuelto.' });
        return `      <div class="element element-barcode" style="${pos}" data-render-error="missing-value"></div>\n`;
      }
      const svg = this.generateBarcodeSvg(String(barcodeData), el.barcodeType, el.showText, el.barWidth, el.barHeight, opts);
      return `      <div class="element element-barcode" style="${pos} overflow: hidden; background: #fff;">${svg}</div>\n`;
    }
    // Zureo directive mode
    return `      <div class="element" style="${pos}" z-code="true">HTML(\`<svg class="barcode"></svg><script>JsBarcode(".barcode", @data, {format: "${el.barcodeType}", displayValue: ${el.showText}});</script>\`)</div>\n`;
  }

  /**
   * Generate an inline SVG for a QR code using qrcode library's sync API.
   */
  private generateQRSvg(data: string, fgColor: string, bgColor: string, ecLevel: string, opts: RenderOptions,
    preset?: { symbol: number; margin: number }): string {
    try {
      const qr = (QRCode as any).create(data, { errorCorrectionLevel: ecLevel || 'M' });
      const modules = qr.modules;
      const moduleCount = modules.size;
      const size = moduleCount;

      // Build a single <path> using run-length encoding per row
      // instead of one <rect> per dark module (~70% smaller SVG)
      let path = '';
      for (let row = 0; row < moduleCount; row++) {
        let col = 0;
        while (col < moduleCount) {
          if (modules.get(row, col)) {
            const startCol = col;
            while (col < moduleCount && modules.get(row, col)) col++;
            const width = col - startCol;
            path += `M${startCol} ${row}h${width}v1h-${width}z`;
          } else {
            col++;
          }
        }
      }
      const quiet = preset ? size * preset.margin / preset.symbol : 4;
      const outer = size + 2 * quiet;
      return `<svg xmlns="http://www.w3.org/2000/svg" data-qr-modules="${size}" data-qr-quiet-modules="${quiet}" viewBox="${-quiet} ${-quiet} ${outer} ${outer}" style="width:100%;height:100%;"><rect x="${-quiet}" y="${-quiet}" width="${outer}" height="${outer}" fill="${bgColor}"/><path d="${path}" fill="${fgColor}"/></svg>`;
    } catch (e) {
      opts.evidence?.diagnostics.push({ code: 'generation-error', message: 'No se pudo generar el símbolo QR.' });
      return `<div style="display:flex;align-items:center;justify-content:center;width:100%;height:100%;background:#f5f5f5;font-size:10px;color:#999;">QR Error</div>`;
    }
  }

  /**
   * Generate an inline SVG for a barcode using JsBarcode on an offscreen SVG element.
   */
  private generateBarcodeSvg(data: string, format: string, showText: boolean, barWidth?: number, barHeight?: number, opts?: RenderOptions): string {
    try {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      (JsBarcode as any)(svg, data, {
        format: format || 'CODE128',
        displayValue: showText !== false,
        width: barWidth || 2,
        height: barHeight ? mmToPx(barHeight) : 50,
        margin: 2,
        fontSize: 12,
        background: '#ffffff',
        lineColor: '#000000'
      });
      return svg.outerHTML;
    } catch (e) {
      opts?.evidence?.diagnostics.push({ code: 'generation-error', message: 'No se pudo generar el código de barras.' });
      return `<div style="display:flex;align-items:center;justify-content:center;width:100%;height:100%;background:#f5f5f5;font-size:10px;color:#999;">Barcode Error</div>`;
    }
  }

  // ─────────────────────────────────────────────────────────────────
  // CSS Helpers
  // ─────────────────────────────────────────────────────────────────

  private getPositionCSS(el: TemplateElement): string {
    const left = mmToPx(el.position.x);
    const top = mmToPx(el.position.y);
    const width = mmToPx(el.size.width);
    const height = mmToPx(el.size.height);

    return `left: ${left}px; top: ${top}px; width: ${width}px; height: ${height}px; z-index: ${el.zIndex};${el.style.opacity != null && el.style.opacity < 1 ? ` opacity: ${el.style.opacity};` : ''}`;
  }

  private getContentCSS(el: TemplateElement, template: ReportTemplate): string {
    let css = '';
    const font = el.style.font;
    const defaultFont = template.page.defaultFont;

    if (font) {
      // Only emit font properties that differ from the page default (body inherits defaultFont)
      const family = font.family !== defaultFont.family ? font.family : '';
      const size = font.size !== defaultFont.size ? font.size : 0;
      const weight = font.weight && font.weight !== 'normal' && font.weight !== defaultFont.weight ? font.weight : '';
      const style = font.style && font.style !== 'normal' && font.style !== defaultFont.style ? font.style : '';

      if (family) css += ` font-family: ${family}, sans-serif;`;
      if (size) css += ` font-size: ${size}pt;`;
      if (weight) css += ` font-weight: ${weight};`;
      if (style) css += ` font-style: ${style};`;
      if (font.color && font.color !== defaultFont.color) css += ` color: ${font.color};`;
    }

    if (el.style.textAlign && el.style.textAlign !== 'left') css += ` text-align: ${el.style.textAlign};`;
    if (el.style.backgroundColor) css += ` background-color: ${el.style.backgroundColor};`;


    if (el.style.verticalAlign) {
      css += ` display: flex;`;
      css += ` align-items: ${el.style.verticalAlign === 'top' ? 'flex-start' : el.style.verticalAlign === 'middle' ? 'center' : 'flex-end'};`;
    }

    if (el.style.padding) {
      css += ` padding: ${mmToPx(el.style.padding.top)}px ${mmToPx(el.style.padding.right)}px ${mmToPx(el.style.padding.bottom)}px ${mmToPx(el.style.padding.left)}px;`;
    }

    if (el.style.borders) {
      const b = el.style.borders;
      if (b.top) css += ` border-top: ${mmToPx(b.top.width)}px ${b.top.style} ${b.top.color};`;
      if (b.right) css += ` border-right: ${mmToPx(b.right.width)}px ${b.right.style} ${b.right.color};`;
      if (b.bottom) css += ` border-bottom: ${mmToPx(b.bottom.width)}px ${b.bottom.style} ${b.bottom.color};`;
      if (b.left) css += ` border-left: ${mmToPx(b.left.width)}px ${b.left.style} ${b.left.color};`;
    }

    if (el.style.borderRadius) css += ` border-radius: ${mmToPx(el.style.borderRadius)}px;`;
    if (el.style.overflow === 'hidden') css += ` overflow: hidden;`;
    if (el.style.overflow === 'ellipsis') css += ` overflow: hidden; text-overflow: ellipsis; white-space: nowrap;`;

    return css;
  }

  // ─────────────────────────────────────────────────────────────────
  // Data Resolution
  // ─────────────────────────────────────────────────────────────────

  /**
   * Resolve a dot-notation binding path against the data object.
   * e.g., "invoice.Tipo.Nombre" → data.invoice.Tipo.Nombre
   *        "comp.Fecha" → data.invoice.Fecha (comp is alias for invoice)
   */
  resolveBinding(path: string, data: InvoiceData): any {
    if (!path || !data) return undefined;

    // Normalize common Zureo aliases
    let normalizedPath = path
      .replace(/^comp\./, 'invoice.')
      .replace(/^data\./, '');

    const parts = normalizedPath.split('.');
    let current: any = data;

    for (const part of parts) {
      if (current == null) return undefined;
      current = current[part];
    }

    return current;
  }

  /**
   * Evaluate an expression against the data context using the safe evaluator.
   * Supports arithmetic, property access, ternary, and whitelisted functions.
   */
  private evaluateExpr(expression: string, data: InvoiceData, opts?: RenderOptions): any {
    if (!expression) return '';

    // Build context with data + utility functions
    const context: Record<string, any> = {
      ...data,
      comp: data.invoice,
      Format: (v: number) => this.formatNumber(v),
      DateFormat: (d: string, fmt: string) => this.formatDate(d, fmt)
    };

    const result = evaluateExpression(expression, context);
    if (result.error) {
      opts?.evidence?.diagnostics.push({ code: 'expression-error', message: result.error });
      console.warn(`Expression evaluation failed: "${expression}" — ${result.error}`);
      return undefined;
    }
    return result.value;
  }

  /**
   * Check element visibility rule
   */
  private evaluateVisibility(
    element: TemplateElement,
    data: InvoiceData,
    opts: RenderOptions
  ): boolean {
    if (!element.visibility || element.visibility.type === 'always') return true;
    if (!opts.resolveData) return true; // In export mode, always include

    if (element.visibility.expression) {
      const result = this.evaluateExpr(element.visibility.expression, data, opts);
      return !!result;
    }
    opts.evidence?.diagnostics.push({ code: 'expression-error', message: 'Condición de visibilidad vacía.' });
    return false;
  }

  // ─────────────────────────────────────────────────────────────────
  // Formatting
  // ─────────────────────────────────────────────────────────────────

  private applyFormat(value: any, format: FormatDefinition): string {
    if (value == null) return '';

    switch (format.type) {
      case 'number':
        return this.formatNumber(Number(value), format.decimals);
      case 'currency': {
        const symbol = format.currencyCode === 'USD' ? 'US$ ' : '$ ';
        return symbol + this.formatNumber(Number(value), format.decimals ?? 2);
      }
      case 'date':
        return this.formatDate(String(value), format.pattern || 'dd/MM/yyyy');
      case 'percentage':
        return this.formatNumber(Number(value) * 100, format.decimals ?? 1) + '%';
      default:
        return String(value);
    }
  }

  formatNumber(value: number, decimals: number = 2): string {
    if (value == null || isNaN(value)) return '0,00';
    return value.toLocaleString('es-UY', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    });
  }

  formatDate(dateStr: string, pattern: string = 'dd/MM/yyyy'): string {
    if (!dateStr) return '';
    try {
      const date = new Date(dateStr);
      const day = date.getDate().toString().padStart(2, '0');
      const month = (date.getMonth() + 1).toString().padStart(2, '0');
      const year = date.getFullYear();
      const hours = date.getHours().toString().padStart(2, '0');
      const mins = date.getMinutes().toString().padStart(2, '0');

      return pattern
        .replace('dd', day)
        .replace('MM', month)
        .replace('yyyy', String(year))
        .replace('HH', hours)
        .replace('mm', mins);
    } catch {
      return dateStr;
    }
  }

  // ─────────────────────────────────────────────────────────────────
  // Utilities
  // ─────────────────────────────────────────────────────────────────

  private escapeHtml(text: string): string {
    if (!text) return '';
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }
}
