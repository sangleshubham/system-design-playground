import { ChangeDetectionStrategy, Component, output, signal } from '@angular/core';
import { AppIcon } from '../../../shared/app-icon.component.js';
import { LoadTestDialogComponent } from './load-test-dialog.component.js';
import { OutageDialogComponent } from './outage-dialog.component.js';

@Component({
  selector: 'app-flow-tools',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AppIcon, LoadTestDialogComponent, OutageDialogComponent],
  template: `
    <div class="trace-trigger">
      <button
        type="button"
        (click)="trace.emit()"
        title="Follow each connection from the Client or first link"
      >
        <app-icon name="play" /> Trace flow
      </button>
      <button type="button" (click)="experiment.set('load')" aria-haspopup="dialog">
        <app-icon name="gauge" /> Load test
      </button>
      <button type="button" (click)="experiment.set('outage')" aria-haspopup="dialog">
        <app-icon name="pulse" /> Test outage
      </button>
    </div>
    @switch (experiment()) {
      @case ('load') {
        <app-load-test-dialog (dismiss)="experiment.set(null)" />
      }
      @case ('outage') {
        <app-outage-dialog (dismiss)="experiment.set(null)" />
      }
    }
  `,
  styles: `
    .trace-trigger {
      display: flex;
      position: absolute;
      top: 14px;
      right: 14px;
      z-index: 9;
      height: 40px;
      background: var(--surface-0);
      border: 1px solid var(--border);
      border-radius: 10px;
      box-shadow: var(--shadow-soft);
    }
    button {
      display: flex;
      align-items: center;
      gap: 7px;
      padding: 0 10px;
      background: transparent;
      border: 0;
      font-size: 13px;
      color: var(--text);
      font-weight: 600;
      cursor: pointer;
    }
    button + button {
      border-left: 1px solid var(--border);
    }
    button:hover {
      color: var(--accent-text);
    }
    app-icon {
      font-size: 16px;
      line-height: 0;
      color: var(--accent);
    }
    @container (max-width: 680px) {
      .trace-trigger {
        top: 64px;
      }
    }
    @container (max-width: 640px) {
      button {
        font-size: 12px;
        padding: 0 6px;
      }
      app-icon {
        display: none;
      }
    }
  `,
})
export class FlowToolsComponent {
  readonly trace = output<void>();
  readonly experiment = signal<'outage' | 'load' | null>(null);
}
