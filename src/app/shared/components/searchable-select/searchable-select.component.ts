import { ChangeDetectionStrategy, Component, ElementRef, HostListener, OnDestroy, ViewChild, computed, input, output, signal } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { CdkConnectedOverlay, CdkOverlayOrigin, ConnectedPosition } from '@angular/cdk/overlay';

export interface SearchableOption {
  value: string;
  label: string;
  description?: string;
  group?: string;
  disabled?: boolean;
  disabledLabel?: string;
}

function normalize(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

@Component({
  selector: 'app-searchable-select',
  standalone: true,
  imports: [CdkOverlayOrigin, CdkConnectedOverlay],
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: SearchableSelectComponent, multi: true }],
  templateUrl: './searchable-select.component.html',
  styleUrl: './searchable-select.component.scss',
  host: { '[class.regular]': 'density() === "regular"' },
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class SearchableSelectComponent implements ControlValueAccessor, OnDestroy {
  readonly inputId = input.required<string>();
  readonly options = input.required<readonly SearchableOption[]>();
  readonly placeholder = input('Seleccionar…');
  readonly density = input<'compact' | 'regular'>('compact');
  readonly selectedLabel = input<string>();
  readonly action = input(false);
  readonly loading = input(false);
  readonly error = input('');
  readonly hasMore = input(false);
  readonly emptyMessage = input('Sin coincidencias.');
  readonly optionSelected = output<string>();
  readonly loadMore = output<void>();
  readonly retry = output<void>();

  @ViewChild('control', { static: true }) private control!: ElementRef<HTMLInputElement>;
  @ViewChild('field', { static: true }) private field!: ElementRef<HTMLElement>;
  @ViewChild(CdkConnectedOverlay, { static: true }) private overlay!: CdkConnectedOverlay;
  private modalOverlay?: HTMLElement;
  private anchorResize?: ResizeObserver;
  readonly open = signal(false);
  readonly query = signal('');
  readonly value = signal('');
  readonly disabled = signal(false);
  private readonly activeValue = signal<string | null>(null);
  private readonly confirmation = signal('');

  readonly positions: ConnectedPosition[] = [
    { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 4 },
    { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom', offsetY: -4 },
    { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top', offsetY: 4 },
    { originX: 'end', originY: 'top', overlayX: 'end', overlayY: 'bottom', offsetY: -4 }
  ];
  readonly listId = computed(() => this.inputId() + '-options');
  readonly currentLabel = computed(() => {
    const value = this.value();
    return value ? this.options().find(option => option.value === value)?.label ?? this.selectedLabel() ?? value : '';
  });
  readonly groups = computed(() => {
    const query = normalize(this.query().trim());
    const groups = new Map<string, SearchableOption[]>();
    for (const option of this.options()) {
      const group = option.group ?? '';
      const text = [option.label, option.description, option.value, group].join(' ');
      if (query && !normalize(text).includes(query)) continue;
      if (!groups.has(group)) groups.set(group, []);
      groups.get(group)!.push(option);
    }
    return [...groups].map(([label, options]) => ({ label, options }));
  });
  private readonly available = computed(() => this.groups().flatMap(group => group.options).filter(option => !option.disabled));
  readonly active = computed(() => this.available().find(option => option.value === this.activeValue()));
  readonly announcement = computed(() => {
    if (!this.open()) return this.confirmation();
    if (this.loading()) return 'Cargando opciones…';
    if (this.error()) return this.error();
    return this.groups().length ? '' : this.emptyMessage();
  });
  private onChange: (value: string) => void = () => {};
  private onTouched: () => void = () => {};

  writeValue(value: string | null | undefined): void {
    this.value.set(value ?? '');
    this.close();
  }

  registerOnChange(change: (value: string) => void): void { this.onChange = change; }
  registerOnTouched(touched: () => void): void { this.onTouched = touched; }
  setDisabledState(disabled: boolean): void {
    this.disabled.set(disabled);
    if (disabled) this.close();
  }

  optionId(option: SearchableOption): string {
    return this.listId() + '-' + encodeURIComponent(option.value);
  }

  show(): void {
    if (this.open() || this.disabled()) return;
    this.confirmation.set('');
    this.open.set(true);
    this.activeValue.set(this.value() || null);
  }

  toggle(): void {
    this.control.nativeElement.focus();
    if (this.open()) this.close();
    else this.show();
  }

  search(query: string): void {
    this.show();
    this.query.set(query);
    this.activeValue.set(this.available()[0]?.value ?? null);
  }

  choose(option: SearchableOption): void {
    if (option.disabled || this.disabled()) return;
    this.close();
    if (!this.action() && this.value() !== option.value) {
      this.value.set(option.value);
      this.onChange(option.value);
      this.confirmation.set('Seleccionado: ' + option.label);
    }
    this.optionSelected.emit(option.value);
    this.control.nativeElement.focus({ preventScroll: true });
  }

  close(): void {
    this.open.set(false);
    this.query.set('');
    this.activeValue.set(null);
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.isComposing || this.disabled()) return;
    if (event.target !== this.control.nativeElement && event.key !== 'Escape') return;
    if (event.key === 'Escape' && this.open()) {
      event.preventDefault();
      event.stopPropagation();
      this.close();
      this.confirmation.set(this.currentLabel() ? 'Se conservó la selección: ' + this.currentLabel() : 'Selector cerrado.');
    } else if (event.key === 'Enter' && this.open()) {
      event.preventDefault();
      const active = this.active();
      if (active) this.choose(active);
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const wasOpen = this.open();
      this.show();
      const options = this.available();
      const index = options.findIndex(option => option.value === this.activeValue());
      const next = index >= 0 && !wasOpen ? index : event.key === 'ArrowDown'
        ? Math.min(index + 1, options.length - 1)
        : index < 0 ? options.length - 1 : Math.max(0, index - 1);
      const option = options[next];
      if (option) {
        this.activeValue.set(option.value);
        this.control.nativeElement.ownerDocument.getElementById(this.optionId(option))
          ?.scrollIntoView({ block: 'nearest' });
      }
    }
  }

  focusLeft(event: FocusEvent, field: HTMLElement): void {
    if (event.relatedTarget instanceof Node && field.contains(event.relatedTarget)) return;
    this.close();
    this.onTouched();
  }

  outsidePointer(event: MouseEvent, field: HTMLElement): void {
    if (event.target instanceof Node && !field.contains(event.target)) this.close();
  }

  requestOptions(retry: boolean): void {
    if (this.loading()) return;
    this.control.nativeElement.focus({ preventScroll: true });
    (retry ? this.retry : this.loadMore).emit();
  }

  onAttach(): void {
    const ref = this.overlay.overlayRef;
    this.anchorResize = new ResizeObserver(() => ref.updatePosition());
    this.anchorResize.observe(this.field.nativeElement);
    const dialog = this.control.nativeElement.closest('dialog[open]');
    if (dialog) {
      // Keep the panel inside the modal's top layer and coordinate it against the viewport.
      this.modalOverlay = dialog.ownerDocument.createElement('div');
      Object.assign(this.modalOverlay.style, { position: 'fixed', inset: '0', pointerEvents: 'none' });
      dialog.appendChild(this.modalOverlay);
      this.modalOverlay.appendChild(ref.hostElement);
      ref.updatePosition();
    }
    const active = this.active();
    if (active) this.control.nativeElement.ownerDocument.getElementById(this.optionId(active))
      ?.scrollIntoView({ block: 'nearest' });
  }

  onDetach(): void {
    this.anchorResize?.disconnect();
    this.modalOverlay?.remove();
    this.modalOverlay = undefined;
  }

  @HostListener('window:blur')
  closeOnWindowBlur(): void { this.close(); }

  ngOnDestroy(): void { this.onDetach(); }
}
