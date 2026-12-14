import { EditorIconComponent } from '../../../../shared/components/editor-icon.component';
import { CommonModule } from '@angular/common';
import {
  Component,
  EventEmitter,
  Input,
  OnChanges,
  Output,
  SimpleChanges
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  LabelBarcodeElement,
  LabelElement,
  LabelImageElement,
  LabelPriceElement,
  LabelTextElement
} from '../../../../core/models/price-label-template.model';

type BindingField = 'textBinding' | 'priceBinding' | 'priceCurrencyPath' | 'barcodeBinding' | 'imageBinding';
type BindingOption = { path: string; label: string };

@Component({
  selector: 'app-price-label-properties',
  standalone: true,
  imports: [EditorIconComponent, CommonModule, FormsModule],
  templateUrl: './price-label-properties.component.html',
  styleUrl: './price-label-properties.component.scss'
})
export class PriceLabelPropertiesComponent implements OnChanges {
  @Input() element: LabelElement | null = null;

  @Output() elementChanged = new EventEmitter<{ id: string; changes: Partial<LabelElement> }>();
  @Output() deleteRequested = new EventEmitter<string>();
  @Output() duplicateRequested = new EventEmitter<string>();

  activeTab: 'general' | 'style' | 'data' = 'general';
  name = '';
  x = 0;
  y = 0;
  width = 0;
  height = 0;
  locked = false;
  zIndex = 1;

  fontFamily = 'Arial';
  fontSize = 9;
  fontWeight: 'normal' | 'bold' = 'normal';
  fontStyle: 'normal' | 'italic' = 'normal';
  fontColor = '#111111';
  textAlign: 'left' | 'center' | 'right' = 'left';
  verticalAlign: 'top' | 'middle' | 'bottom' = 'top';
  backgroundColor = '';
  borderColor = '';
  borderWidth = 0;
  borderStyle: 'solid' | 'dashed' | 'dotted' = 'solid';
  borderRadius = 0;
  opacity = 1;

  textContent = '';
  textBinding = 'article.name';
  priceBinding = 'article.price';
  priceCurrencyPath = 'company.currencySymbol';
  pricePrefix = '';
  priceDecimals = 2;
  barcodeBinding = 'article.barcode';
  barcodeType: 'CODE128' | 'EAN13' | 'EAN8' | 'CODE39' = 'CODE128';
  barcodeShowText = true;
  imageSourceType: 'binding' | 'url' = 'binding';
  imageBinding = 'company.logo';
  imageUrl = '';
  imageFit: 'contain' | 'cover' | 'stretch' = 'contain';

  readonly fontFamilies = ['Arial', 'Helvetica', 'Verdana', 'Tahoma', 'Times New Roman', 'Courier New'];
  readonly barcodeTypes = ['CODE128', 'EAN13', 'EAN8', 'CODE39'];
  readonly bindingLabels: Record<BindingField, string> = {
    textBinding: 'Campo de datos', priceBinding: 'Precio', priceCurrencyPath: 'Moneda',
    barcodeBinding: 'Datos del código de barras', imageBinding: 'Imagen'
  };
  readonly bindingOptions: Record<BindingField, BindingOption[]> = {
    textBinding: [
      { path: '', label: 'Texto fijo' },
      { path: 'article.name', label: 'Nombre del artículo' },
      { path: 'article.code', label: 'Código del artículo' },
      { path: 'article.price', label: 'Precio de la lista elegida al imprimir' },
      { path: 'article.barcode', label: 'Código de barras del artículo' },
      { path: 'company.name', label: 'Nombre de empresa' },
      { path: 'company.logo', label: 'Logo de empresa' },
      { path: 'company.currencySymbol', label: 'Símbolo de moneda' }
    ],
    priceBinding: [{ path: 'article.price', label: 'Precio de la lista elegida al imprimir' }],
    priceCurrencyPath: [
      { path: '', label: 'Sin moneda' },
      { path: 'company.currencySymbol', label: 'Símbolo de la moneda del precio' },
      { path: 'article.currencyCode', label: 'Código de moneda (por ejemplo, UYU)' }
    ],
    barcodeBinding: [{ path: 'article.barcode', label: 'Código de barras del artículo' }],
    imageBinding: [
      { path: 'company.logo', label: 'Logo de empresa' },
      { path: 'article.image', label: 'Imagen del artículo' }
    ]
  };
  advancedField?: BindingField;

  selectsKnownBinding(field: BindingField): boolean {
    return this.bindingOptions[field].some(option => option.path === this[field]);
  }

  bindingLabel(field: BindingField): string { return this.bindingLabels[field]; }
  optionsForBinding(field: BindingField): BindingOption[] { return this.bindingOptions[field]; }
  bindingPath(field: BindingField): string { return this[field]; }

  updateBindingPath(field: BindingField, path: string): void {
    if (path === this[field]) return;
    this[field] = path;
    this.applyChanges();
  }

  selectBinding(field: BindingField, path: string): void {
    this[field] = path;
    if (this.advancedField === field) this.advancedField = undefined;
    this.applyChanges();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['element']) {
      this.validationError = '';
      if (changes['element'].previousValue?.id !== this.element?.id) this.advancedField = undefined;
      this.loadElement();
    }
  }

  get elementTypeLabel(): string {
    if (!this.element) return '';
    const labels: Record<string, string> = {
      text: 'Texto / nombre',
      price: 'Precio',
      barcode: 'Codigo de barras',
      image: 'Imagen / logo'
    };
    return labels[this.element.type] || this.element.type;
  }

  get hasFont(): boolean {
    return this.element?.type === 'text' || this.element?.type === 'price';
  }

  validationError = '';
  applyChanges(): void {
    if (!this.element) return;

    const valid = (v: number, min: number, max = Infinity) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
    if (!valid(this.x,0) || !valid(this.y,0) || !valid(this.width,2) || !valid(this.height,2) || !valid(this.zIndex,0) || !valid(this.opacity,0,1) || !valid(this.borderWidth,0,2) || !valid(this.borderRadius,0,10) || (this.hasFont && !valid(this.fontSize,4,72)) || (this.element.type==='price' && (!Number.isInteger(this.priceDecimals) || !valid(this.priceDecimals,0,4)))) { this.validationError='Revisa los valores numéricos. Decimales: entero entre 0 y 4.'; return; }
    this.validationError='';
    const style: any = {
      ...this.element.style,
      textAlign: this.textAlign,
      verticalAlign: this.verticalAlign,
      backgroundColor: this.backgroundColor || undefined,
      borderColor: this.borderColor || undefined,
      borderWidth: this.borderWidth || undefined,
      borderStyle: this.borderStyle,
      borderRadius: this.borderRadius || undefined,
      opacity: this.opacity
    };

    if (this.hasFont) {
      style.font = {
        family: this.fontFamily,
        size: this.fontSize,
        weight: this.fontWeight,
        style: this.fontStyle,
        color: this.fontColor
      };
    }

    const changes: any = {
      name: this.name,
      position: { x: this.x, y: this.y },
      size: { width: this.width, height: this.height },
      locked: this.locked,
      zIndex: this.zIndex,
      style
    };

    if (this.element.type === 'text') {
      changes.content = this.textContent;
      changes.binding = this.textBinding || undefined;
    }
    if (this.element.type === 'price') {
      changes.binding = this.priceBinding;
      changes.currencyPath = this.priceCurrencyPath || undefined;
      changes.prefix = this.pricePrefix;
      changes.decimals = this.priceDecimals;
    }
    if (this.element.type === 'barcode') {
      changes.binding = this.barcodeBinding;
      changes.barcodeType = this.barcodeType;
      changes.showText = this.barcodeShowText;
    }
    if (this.element.type === 'image') {
      changes.sourceType = this.imageSourceType;
      changes.binding = this.imageBinding || undefined;
      changes.url = this.imageUrl || undefined;
      changes.fit = this.imageFit;
    }

    this.elementChanged.emit({ id: this.element.id, changes });
  }

  deleteElement(): void {
    if (this.element) this.deleteRequested.emit(this.element.id);
  }

  duplicateElement(): void {
    if (this.element) this.duplicateRequested.emit(this.element.id);
  }

  toggleBold(): void {
    this.fontWeight = this.fontWeight === 'bold' ? 'normal' : 'bold';
    this.applyChanges();
  }

  toggleItalic(): void {
    this.fontStyle = this.fontStyle === 'italic' ? 'normal' : 'italic';
    this.applyChanges();
  }

  private loadElement(): void {
    const element = this.element;
    if (!element) return;

    this.name = element.name;
    this.x = element.position.x;
    this.y = element.position.y;
    this.width = element.size.width;
    this.height = element.size.height;
    this.locked = element.locked;
    this.zIndex = element.zIndex;

    const style = element.style || {};
    const font = style.font;
    if (font) {
      this.fontFamily = font.family;
      this.fontSize = font.size;
      this.fontWeight = font.weight;
      this.fontStyle = font.style;
      this.fontColor = font.color;
    }
    this.textAlign = style.textAlign || 'left';
    this.verticalAlign = style.verticalAlign || 'top';
    this.backgroundColor = style.backgroundColor || '';
    this.borderColor = style.borderColor || '';
    this.borderWidth = style.borderWidth || 0;
    this.borderStyle = style.borderStyle || 'solid';
    this.borderRadius = style.borderRadius || 0;
    this.opacity = style.opacity ?? 1;

    if (element.type === 'text') {
      const text = element as LabelTextElement;
      this.textContent = text.content || '';
      this.textBinding = text.binding || '';
    }
    if (element.type === 'price') {
      const price = element as LabelPriceElement;
      this.priceBinding = price.binding;
      this.priceCurrencyPath = price.currencyPath || '';
      this.pricePrefix = price.prefix || '';
      this.priceDecimals = price.decimals;
    }
    if (element.type === 'barcode') {
      const barcode = element as LabelBarcodeElement;
      this.barcodeBinding = barcode.binding;
      this.barcodeType = barcode.barcodeType;
      this.barcodeShowText = barcode.showText;
    }
    if (element.type === 'image') {
      const image = element as LabelImageElement;
      this.imageSourceType = image.sourceType;
      this.imageBinding = image.binding || '';
      this.imageUrl = image.url || '';
      this.imageFit = image.fit;
    }
  }
}
