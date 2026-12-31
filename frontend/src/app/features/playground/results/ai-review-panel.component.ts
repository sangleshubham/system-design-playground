import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  OnDestroy,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
  viewChild,
} from '@angular/core';
import { type Subscription, type Observable, of, switchMap, defaultIfEmpty } from 'rxjs';
import { AiReviewApi, type AiReviewApiError } from '../../../core/api/ai-review.api.js';
import { prerequisites } from '../context-panel/live-guidance.js';
import { PlaygroundStore } from '../state/playground.store.js';
import { AppIcon } from '../../../shared/app-icon.component.js';
import type { AiReview } from '../../../core/models.js';

const RETRYABLE_CODES = new Set([
  'ai_review_in_flight',
  'ai_rate_limited',
  'ai_upstream_error',
  'ai_malformed_output',
  'ai_timeout',
]);

@Component({
  selector: 'app-ai-review-panel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AppIcon],
  host: { '(keydown)': '$event.stopPropagation()' },
  templateUrl: './ai-review-panel.component.html',
  styleUrl: './ai-review-panel.component.scss',
})
export class AiReviewPanelComponent implements OnInit, AfterViewInit, OnDestroy {
  private readonly api = inject(AiReviewApi);
  private readonly store = inject(PlaygroundStore);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private subscription?: Subscription;

  readonly levelId = input.required<string>();
  readonly save = input<() => Observable<void>>(() => of(undefined));
  readonly canvasEmpty = input(false);
  readonly closed = output<void>();

  readonly running = signal(false);
  readonly deep = signal(false);
  readonly review = signal<AiReview | null>(null);
  readonly error = signal<AiReviewApiError | null>(null);
  readonly fromCache = signal(false);
  readonly retryable = computed(() => RETRYABLE_CODES.has(this.error()?.code ?? ''));

  // Render the next local mission immediately, even if the provider is slow or offline.
  readonly preview = computed(() => {
    if (this.canvasEmpty()) return null;
    const mission = this.store
      .missionStates()
      .find((s) => !s.satisfied && !s.mission.bonus)?.mission;
    if (!mission) return null;
    const name = (id: string) => this.store.component(id)?.name ?? id;
    const { additions, both } = prerequisites(
      mission,
      this.store.level(),
      this.store.nodes(),
      name,
    );
    if (mission.kind === 'add') return additions;
    return `${additions} Connect ${name(mission.fromComponentId)} → ${name(mission.toComponentId)}${both ? ' for both copies' : ''}.`.trim();
  });

  ngOnInit(): void {
    // A single POST checks the cache for exactly this mode, then runs only on a miss.
    this.start(false);
  }

  ngAfterViewInit(): void {
    this.dialog().nativeElement.showModal();
  }

  ngOnDestroy(): void {
    this.subscription?.unsubscribe();
  }

  start(deep: boolean, force = false): void {
    if (this.running()) return;
    if (this.canvasEmpty()) {
      this.error.set({
        code: 'design_empty',
        message: 'Add at least one component to the canvas to get feedback.',
      });
      return;
    }
    // Keep the quick answer visible while the deeper assessment runs, even if it fails.
    this.deep.set(deep);
    this.running.set(true);
    this.error.set(null);
    const body = force ? { deep, force } : { deep };
    this.subscription = this.save()()
      .pipe(
        switchMap(() => this.api.requestReview(this.levelId(), body)),
        defaultIfEmpty(null),
      )
      .subscribe({
        next: (res) => {
          if (!res) {
            this.running.set(false);
            this.error.set({
              code: 'ai_upstream_error',
              message: 'Save your latest changes before requesting feedback.',
            });
            return;
          }
          this.review.set(res.review);
          this.fromCache.set(res.cached);
          this.running.set(false);
        },
        error: (err: AiReviewApiError) => {
          this.error.set(err);
          this.running.set(false);
        },
      });
  }

  dismiss(): void {
    this.subscription?.unsubscribe();
    this.dialog().nativeElement.close();
    this.closed.emit();
  }
}
