import { SERVICE_ICONS } from '../../../shared/icon.registry';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { FocusNoteDirective } from './focus-note.directive.js';
import { FFlowModule } from '@foblex/flow';
import { AppIcon } from '../../../shared/app-icon.component.js';
import { COMPONENT_ICONS, componentIconName } from '../../../shared/component-icon.registry.js';
import type { Component as CatalogComponent, DesignNode } from '../../../core/models.js';

/**
 * A single design node: a category-colored card with an input connector (left) and an
 * output connector (right). Double-click the label to rename (Enter commits, Esc cancels;
 * componentId is never changed — FR-016). The note affordance edits the per-node note.
 * (T031 renders + connectors; T039 adds rename + note.)
 */
@Component({
  selector: 'app-design-node',
  host: { '[class.portrait]': 'portrait()' },
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [{ provide: SERVICE_ICONS, useValue: COMPONENT_ICONS }],
  imports: [FocusNoteDirective, FFlowModule, AppIcon],
  template: `
    <button
      type="button"
      class="conn conn-in"
      fNodeInput
      [fInputId]="inId()"
      fInputMultiple
      [fInputConnectableSide]="portrait() ? 'top' : 'left'"
      title="Input"
      [attr.aria-label]="'Input to ' + node().displayName"
      (click)="port.emit('in')"
    ></button>

    <div class="card" [attr.data-category]="category()">
      <span class="icon"><app-icon [name]="iconName()" /></span>
      <div class="body">
        @if (editing()) {
          <input
            #renameInput
            data-design-field
            fDragBlocker
            class="rename"
            [value]="node().displayName"
            (keydown.enter)="commitRename(renameInput.value)"
            (keydown.escape)="editing.set(false)"
            (blur)="commitRename(renameInput.value)"
          />
        } @else {
          <div class="name" (dblclick)="startRename()" title="Double-click to rename">
            {{ node().displayName }}
          </div>
        }
        <div class="tech" [title]="component()?.tech ?? ''">{{ component()?.tech }}</div>
      </div>
      <button
        type="button"
        fDragBlocker
        class="note-btn"
        [class.has-note]="!!node().note"
        (mousedown)="$event.preventDefault()"
        (click)="toggleNote()"
        title="Note"
        aria-label="Edit note"
      >
        <app-icon name="note" />
      </button>
    </div>

    @if (noteOpen()) {
      <div class="note-popover" fDragBlocker>
        <textarea
          #noteArea
          appFocusNote
          data-design-field
          aria-label="Component note"
          [value]="node().note"
          placeholder="Add a note…"
          (blur)="commitNote(noteArea.value)"
        ></textarea>
      </div>
    }

    <button
      type="button"
      class="conn conn-out"
      fNodeOutput
      [fOutputId]="outId()"
      fOutputMultiple
      [fOutputConnectableSide]="portrait() ? 'bottom' : 'right'"
      title="Output"
      [attr.aria-label]="'Output from ' + node().displayName"
      (click)="port.emit('out')"
    ></button>
  `,
  styleUrl: './design-node.component.scss',
})
export class DesignNodeComponent {
  readonly portrait = input(false);
  readonly node = input.required<DesignNode>();
  readonly component = input<CatalogComponent | undefined>(undefined);

  readonly port = output<'in' | 'out'>();
  readonly rename = output<string>();
  readonly noteChange = output<string>();

  readonly editing = signal(false);
  readonly noteOpen = signal(false);
  private readonly noteArea = viewChild<ElementRef<HTMLTextAreaElement>>('noteArea');
  private readonly renameInput = viewChild<ElementRef<HTMLInputElement>>('renameInput');

  readonly category = computed(() => this.component()?.category ?? 'services');
  readonly iconName = computed(() =>
    componentIconName(this.component()?.icon ?? '', this.category()),
  );
  readonly inId = computed(() => `${this.node().id}__in`);
  readonly outId = computed(() => `${this.node().id}__out`);

  startRename(): void {
    this.editing.set(true);
    setTimeout(() => {
      const el = this.renameInput()?.nativeElement;
      el?.focus();
      el?.select();
    });
  }

  commitRename(value: string): void {
    if (!this.editing()) return;
    this.editing.set(false);
    const trimmed = value.trim();
    if (trimmed && trimmed !== this.node().displayName) {
      this.rename.emit(trimmed);
    }
  }

  toggleNote(): void {
    const area = this.noteArea()?.nativeElement;
    if (area) this.commitNote(area.value);
    else this.noteOpen.set(true);
  }

  commitNote(value: string): void {
    if (!this.noteOpen()) return;
    this.noteOpen.set(false);
    if (value !== this.node().note) {
      this.noteChange.emit(value);
    }
  }
}
