import { afterNextRender, Directive, ElementRef, inject } from '@angular/core';

/** Focus only a newly opened editor, without panning the diagram or stealing focus on updates. */
@Directive({ selector: 'textarea[appFocusNote]' })
export class FocusNoteDirective {
  constructor() {
    const area = inject<ElementRef<HTMLTextAreaElement>>(ElementRef).nativeElement;
    afterNextRender(() => area.focus({ preventScroll: true }));
  }
}
