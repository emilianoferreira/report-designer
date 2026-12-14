import { ChangeDetectionStrategy, Component, Input, OnChanges } from '@angular/core';
import { FiscalRole, FISCAL_ROLE_LABELS } from '../../../../core/models/fiscal.model';
import { TemplateElement } from '../../../../core/models/template.model';
import { TemplateStateService } from '../../services/template-state.service';
import { suggestFiscalRoles } from '../../utils/fiscal-roles';
import { SearchableOption, SearchableSelectComponent } from '../../../../shared/components/searchable-select/searchable-select.component';

@Component({
  selector: 'app-fiscal-roles', standalone: true, imports: [SearchableSelectComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <fieldset>
      <legend>Roles fiscales</legend>
      <p>Declaración de la función del elemento. No acredita cumplimiento DGI.</p>
      @for (role of element.fiscalRoles ?? []; track $index) {
        <div class="assigned"><span>{{ label(role) }}</span>
          <button type="button" (click)="remove(role)" [attr.aria-label]="'Quitar rol ' + label(role)">Quitar</button>
        </div>
      } @empty { <p>Sin roles asignados.</p> }
      <label id="report-fiscal-role-label" for="report-fiscal-role">Agregar rol</label>
      <app-searchable-select inputId="report-fiscal-role" [options]="options" [action]="true"
        placeholder="Buscar o seleccionar rol" emptyMessage="No hay roles que coincidan."
        (optionSelected)="add($event)" />
      @for (role of suggestions; track role) {
        <p>Sugerencia por el campo vinculado: {{ label(role) }}.
          <button type="button" (click)="add(role)">Asignar sugerencia</button>
        </p>
      }
    </fieldset>
  `,
  styles: `
    fieldset { margin: 0 0 18px; padding: 10px; border: 1px solid #cbd5e1; border-radius: 4px; min-width: 0; }
    legend { font-weight: 600; } p { font-size: 12px; line-height: 1.5; }
    label { display: block; margin-bottom: 4px; font-size: 12px; }
    .assigned { display: flex; align-items: center; justify-content: space-between; gap: 6px; margin-bottom: 8px; font-size: 12px; }
    button { cursor: pointer; background: white; border: 1px solid #b5c2d2; border-radius: 3px; padding: 4px; color: #273444; }
  `
})
export class FiscalRolesComponent implements OnChanges {
  @Input({ required: true }) element!: TemplateElement;
  @Input({ required: true }) section!: 'header' | 'detail' | 'footer';
  private readonly roles = Object.entries(FISCAL_ROLE_LABELS).map(([value, label]) => ({ value: value as FiscalRole, label }));
  options: SearchableOption[] = [];

  ngOnChanges(): void {
    this.options = this.roles.map(({ value, label }) => {
      const disabled = this.element.fiscalRoles?.includes(value) ?? false;
      return { value, label, description: value, disabled, disabledLabel: disabled ? 'Ya asignado' : undefined };
    });
  }
  constructor(private state: TemplateStateService) {}
  get suggestions(): FiscalRole[] { return suggestFiscalRoles(this.element); }
  label(role: FiscalRole): string {
    return Object.prototype.hasOwnProperty.call(FISCAL_ROLE_LABELS, role) ? FISCAL_ROLE_LABELS[role] : `${role} (no reconocido)`;
  }
  add(value: string): void {
    if (!Object.prototype.hasOwnProperty.call(FISCAL_ROLE_LABELS, value)) return;
    const role = value as FiscalRole;
    const current = this.state.getElement(this.section, this.element.id);
    if (!current || current.fiscalRoles?.includes(role)) return;
    this.state.updateElement(this.section, current.id, { fiscalRoles: [...(current.fiscalRoles ?? []), role] });
  }
  remove(role: FiscalRole): void {
    const current = this.state.getElement(this.section, this.element.id);
    if (!current) return;
    this.state.updateElement(this.section, current.id, { fiscalRoles: (current.fiscalRoles ?? []).filter(r => r !== role) });
  }
}
