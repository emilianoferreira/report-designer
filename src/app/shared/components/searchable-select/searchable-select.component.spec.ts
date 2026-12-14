import { Component } from '@angular/core';
import { ComponentFixture, TestBed, fakeAsync, flush } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { SearchableOption, SearchableSelectComponent } from './searchable-select.component';

@Component({
  standalone: true,
  imports: [FormsModule, SearchableSelectComponent],
  template: `
    <dialog>
      <label id="selector-label" for="selector">Campo</label>
      <app-searchable-select inputId="selector" [options]="options" [selectedLabel]="'Valor recuperado'"
        [hasMore]="true" (loadMore)="moreRequests = moreRequests + 1"
        [(ngModel)]="selected" (ngModelChange)="changes = changes + 1" />
    </dialog>
  `
})
class TestHost {
  options: SearchableOption[] = [
    { value: 'disabled', label: 'Razón sin acceso', disabled: true },
    { value: 'company.name', label: 'Razón social' }
  ];
  selected = 'from-another-page';
  changes = 0;
  moreRequests = 0;
}

describe(SearchableSelectComponent.name, () => {
  let fixture: ComponentFixture<TestHost>;
  let dialog: HTMLDialogElement;
  let input: HTMLInputElement;

  function update(): void {
    fixture.detectChanges();
    flush();
    fixture.detectChanges();
  }

  function type(query: string): void {
    input.value = query;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    update();
  }

  function press(key: string, target: HTMLElement = input): void {
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    update();
  }

  beforeEach(fakeAsync(() => {
    TestBed.configureTestingModule({ imports: [TestHost] });
    fixture = TestBed.createComponent(TestHost);
    fixture.detectChanges();
    dialog = fixture.nativeElement.querySelector('dialog');
    input = dialog.querySelector('input')!;
    dialog.showModal();
    update();
  }));

  afterEach(() => dialog.close());

  it('keeps the popup in the modal and preserves a value that is outside the results', fakeAsync(() => {
    update();
    expect(input.value).toBe('Valor recuperado');
    type('sin coincidencias');
    expect(dialog.querySelector('[role="listbox"]')).not.toBeNull();
    expect(dialog.querySelector('[role="status"]')?.textContent).toContain('Sin coincidencias');
    expect(dialog.querySelector('.selection')?.textContent).toContain('Valor recuperado');
    press('Escape');
    expect(dialog.querySelector('[role="listbox"]')).toBeNull();
    expect(input.value).toBe('Valor recuperado');
    expect(fixture.componentInstance.changes).toBe(0);
    press('ArrowDown');
    expect(dialog.querySelectorAll('[role="listbox"]').length).toBe(1);
  }));

  it('skips disabled results and only writes the confirmed option', fakeAsync(() => {
    update();
    type('razon');
    expect(dialog.querySelectorAll('[role="option"]').length).toBe(2);
    expect(input.getAttribute('aria-activedescendant')).toBe('selector-options-company.name');
    expect(fixture.componentInstance.changes).toBe(0);
    press('Enter');
    expect(fixture.componentInstance.selected).toBe('company.name');
    expect(fixture.componentInstance.changes).toBe(1);
    expect(input.value).toBe('Razón social');
  }));

  it('requests more results independently from committing the current option', fakeAsync(() => {
    update();
    press('ArrowDown');
    const loadMore = dialog.querySelector<HTMLButtonElement>('.recovery')!;
    press('Enter', loadMore);
    loadMore.click();
    update();
    expect(fixture.componentInstance.moreRequests).toBe(1);
    expect(fixture.componentInstance.changes).toBe(0);
  }));
});
