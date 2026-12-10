import { ChangeDetectionStrategy, Component, input } from '@angular/core';

const paths = {
  back: 'M13 8H3m4-4L3 8l4 4',
  left: 'm10 4-4 4 4 4',
  right: 'm6 4 4 4-4 4',
  undo: 'M6 3 2 7l4 4M2 7h8a4 4 0 0 1 0 8',
  redo: 'm10 3 4 4-4 4m4-4H6a4 4 0 0 0 0 8',
  plus: 'M3 8h10M8 3v10',
  minus: 'M3 8h10',
  copy: 'M5 5h8.5v8.5H5zM2.5 10V2.5H10',
  delete: 'M2.5 4.5h11M6 4.5v-2h4v2m2 0-.7 9h-6.6l-.7-9M6.7 7v4m2.6-4v4',
  lock: 'M4 7h8v7H4zm1 0V5a3 3 0 0 1 6 0v2',
  unlock: 'M4 7h8v7H4zm1 0V5a3 3 0 0 1 5.5-1.6'
};

@Component({
  selector: 'app-editor-icon',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path [attr.d]="paths[name()]" /></svg>',
  styles: [':host{display:inline-flex;flex:0 0 16px}svg{width:16px;height:16px;fill:none;stroke:currentColor;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}']
})
export class EditorIconComponent {
  readonly name = input.required<keyof typeof paths>();
  readonly paths = paths;
}
