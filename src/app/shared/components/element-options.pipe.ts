import { Pipe, PipeTransform } from '@angular/core';
import { SearchableOption } from './searchable-select/searchable-select.component';

@Pipe({ name: 'elementOptions', standalone: true })
export class ElementOptionsPipe implements PipeTransform {
  transform(elements: readonly { id: string; name: string }[]): SearchableOption[] {
    const counts = new Map<string, number>();
    for (const element of elements) counts.set(element.name, (counts.get(element.name) ?? 0) + 1);
    return [
      ...elements.map((element, index) => ({
        value: element.id,
        label: element.name,
        description: (counts.get(element.name) ?? 0) > 1 ? 'Elemento ' + (index + 1) : undefined
      })),
      { value: '', label: 'Quitar selección' }
    ];
  }
}
