import { Directive, ElementRef, HostListener, Input, OnDestroy, inject } from '@angular/core';

@Directive({ selector: 'details[appFloatingDisclosure]', standalone: true })
export class FloatingDisclosureDirective implements OnDestroy {
  @Input({ required: true }) appFloatingDisclosure!: HTMLElement;
  private readonly details = inject<ElementRef<HTMLDetailsElement>>(ElementRef).nativeElement;
  private frame = 0;
  private positioned = false;
  private get summary(): HTMLElement | null { return this.details.querySelector('summary'); }

  @HostListener('toggle')
  onToggle(): void {
    if (!this.details.open) {
      this.release();
      return;
    }
    const panel = this.appFloatingDisclosure;
    if (typeof panel.showPopover !== 'function' || !this.summary || this.positioned) return;
    panel.setAttribute('popover', 'manual');
    panel.showPopover();
    this.positioned = true;
    this.position();
    window.addEventListener('scroll', this.schedulePosition, { capture: true, passive: true });
    window.addEventListener('resize', this.schedulePosition);
  }

  @HostListener('keydown.escape', ['$event'])
  onEscape(event: KeyboardEvent): void {
    if (!this.details.open || event.defaultPrevented) return;
    event.preventDefault();
    event.stopPropagation();
    this.close();
    this.summary?.focus({ preventScroll: true });
  }

  @HostListener('document:pointerdown', ['$event'])
  @HostListener('document:focusin', ['$event'])
  onOutside(event: Event): void {
    if (this.details.open && !event.composedPath().includes(this.details)) this.close();
  }

  @HostListener('window:blur')
  close(): void {
    this.details.open = false;
    this.release();
  }

  private readonly schedulePosition = (): void => {
    if (this.frame) return;
    this.frame = window.requestAnimationFrame(() => {
      this.frame = 0;
      this.position();
    });
  };

  private position(): void {
    const anchor = this.summary?.getBoundingClientRect();
    if (!anchor || !anchor.width || !anchor.height) {
      this.close();
      return;
    }
    const panel = this.appFloatingDisclosure;
    const viewport = this.details.ownerDocument.documentElement;
    const margin = 8;
    const gap = 4;
    const spaceBelow = viewport.clientHeight - anchor.bottom - margin - gap;
    const spaceAbove = anchor.top - margin - gap;
    if (anchor.bottom < margin || anchor.top > viewport.clientHeight - margin) {
      this.close();
      return;
    }
    panel.style.maxWidth = Math.max(0, viewport.clientWidth - 2 * margin) + 'px';
    const naturalHeight = panel.scrollHeight + panel.offsetHeight - panel.clientHeight;
    const opensAbove = spaceBelow < naturalHeight && spaceAbove > spaceBelow;
    panel.style.maxHeight = Math.max(0, opensAbove ? spaceAbove : spaceBelow) + 'px';
    const left = Math.min(anchor.right - panel.offsetWidth, viewport.clientWidth - margin - panel.offsetWidth);
    panel.style.left = Math.max(margin, left) + 'px';
    panel.style.top = (opensAbove ? anchor.top - gap - panel.offsetHeight : anchor.bottom + gap) + 'px';
  }

  private release(): void {
    if (!this.positioned) return;
    const panel = this.appFloatingDisclosure;
    panel.hidePopover();
    panel.removeAttribute('popover');
    for (const property of ['top', 'left', 'max-width', 'max-height']) panel.style.removeProperty(property);
    window.removeEventListener('scroll', this.schedulePosition, true);
    window.removeEventListener('resize', this.schedulePosition);
    window.cancelAnimationFrame(this.frame);
    this.frame = 0;
    this.positioned = false;
  }

  ngOnDestroy(): void { this.release(); }
}
