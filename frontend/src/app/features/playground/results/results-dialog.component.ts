import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  output,
  viewChild,
} from '@angular/core';
import { AppIcon } from '../../../shared/app-icon.component.js';
import { PlaygroundStore } from '../state/playground.store.js';
import type { AttemptResult, Dimension } from '../../../core/models.js';

const LABELS: Record<Dimension, string> = {
  missions: 'Missions',
  flow: 'Request flow',
  topology: 'Routing',
  efficiency: 'Efficiency',
  resilience: 'Reliability',
};

@Component({
  selector: 'app-results-dialog',
  host: { '(keydown)': '$event.stopPropagation()' },
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AppIcon],
  templateUrl: './results-dialog.component.html',
  styleUrl: './results-dialog.component.scss',
})
export class ResultsDialogComponent implements AfterViewInit {
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly store = inject(PlaygroundStore, { optional: true });
  readonly result = input.required<AttemptResult>();
  readonly best = input<number | null>(null);
  readonly nextLevelId = input<string | null>(null);
  readonly aiAvailable = input(false);
  readonly aiReview = output<void>();
  readonly dismiss = output<void>();
  readonly next = output<string>();

  readonly checks = computed(() =>
    this.result().feedback.flatMap(({ dimension, findings }) =>
      findings.map((finding) => ({ ...finding, label: LABELS[dimension] })),
    ),
  );

  readonly summary = computed(() => this.checks().find((f) => f.kind === 'summary'));
  readonly steps = computed(() =>
    this.checks().filter(
      (f) => !f.ok && f.kind !== 'summary' && f.kind !== 'bonus' && f.kind !== 'advice',
    ),
  );
  readonly lesson = computed(() => this.store?.level()?.specs.tradeoff);
  readonly details = computed(() =>
    this.checks().filter((f) => {
      if (f.kind === 'summary' || f.kind === 'bonus') return false;
      // The first correction is already visible. Suppress premature praise about
      // routing and cost until the required request paths have been built.
      if (!this.result().passed && f === this.steps()[0]) return false;
      if (this.summary()?.ok === false && f.kind !== 'required') return !f.ok && !f.kind;
      return true;
    }),
  );

  ngAfterViewInit(): void {
    this.dialog().nativeElement.showModal();
  }

  close(): void {
    this.dialog().nativeElement.close();
    this.dismiss.emit();
  }

  onNext(): void {
    const id = this.nextLevelId();
    if (id) this.next.emit(id);
  }
}
