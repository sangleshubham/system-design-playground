import { describe, it, expect, beforeEach, vi } from 'vitest';
import { TestBed } from '@angular/core/testing';
import { Observable, of, throwError } from 'rxjs';
import { AiReviewPanelComponent } from './ai-review-panel.component';
import { PlaygroundStore } from '../state/playground.store';
import { AiReviewApi } from '../../../core/api/ai-review.api';
import type { AiReview, AiReviewPostResponse } from '../../../core/models';

const review: AiReview = {
  id: 'r1',
  levelId: 'level-2',
  designHash: 'hash1',
  model: 'deepseek-flash',
  reasoningEffort: 'none',
  payload: {
    nextStep: 'Connect both web servers to the database.',
    why: 'One server cannot return data today.',
  },
  usage: { promptTokens: 100, completionTokens: 80, latencyMs: 1200 },
  createdAt: new Date().toISOString(),
};

const response: AiReviewPostResponse = { review, cached: false };

function setup(requestReview: AiReviewApi['requestReview'], store = new PlaygroundStore()) {
  TestBed.configureTestingModule({
    imports: [AiReviewPanelComponent],
    providers: [
      { provide: AiReviewApi, useValue: { requestReview } },
      { provide: PlaygroundStore, useValue: store },
    ],
  });
  const fixture = TestBed.createComponent(AiReviewPanelComponent);
  fixture.componentRef.setInput('levelId', 'level-2');
  return fixture;
}

function text(fixture: ReturnType<typeof setup>): string {
  return (fixture.nativeElement as HTMLElement).textContent ?? '';
}

describe('AiReviewPanelComponent', () => {
  beforeEach(() => {
    // jsdom has the dialog element but no modal implementation.
    HTMLDialogElement.prototype.showModal ??= function () {
      this.open = true;
    };
    HTMLDialogElement.prototype.close ??= function () {
      this.open = false;
    };
  });

  it('shows guidance without a request for an empty canvas', () => {
    const requestReview = vi.fn();
    const fixture = setup(requestReview);
    fixture.componentRef.setInput('canvasEmpty', true);
    fixture.detectChanges();
    expect(requestReview).not.toHaveBeenCalled();
    expect(text(fixture)).toContain('Add at least one component');
  });

  it('runs immediately and aborts when dismissed, including via Escape', () => {
    const cancel = vi.fn();
    const requestReview = vi.fn(() => new Observable<AiReviewPostResponse>(() => cancel));
    const fixture = setup(requestReview);
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    fixture.detectChanges();
    expect(requestReview).toHaveBeenCalledWith('level-2', { deep: false });
    expect(text(fixture)).toContain('Tracing your request path');
    fixture.nativeElement.querySelector('dialog').dispatchEvent(new Event('cancel'));
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(closed).toHaveBeenCalledTimes(1);
  });

  it('shows the first required connection before the network responds', () => {
    const store = new PlaygroundStore();
    vi.spyOn(store, 'missionStates').mockReturnValue([
      {
        mission: { id: '1', kind: 'add', componentId: 'client', label: 'Place a client' },
        satisfied: true,
      },
      {
        mission: { id: '2', kind: 'add', componentId: 'monitor', label: 'Monitor', bonus: true },
        satisfied: false,
      },
      {
        mission: {
          id: '3',
          kind: 'connect',
          fromComponentId: 'Client',
          toComponentId: 'CDN',
          label: 'Route requests',
        },
        satisfied: false,
      },
    ]);
    const fixture = setup(() => new Observable(), store);
    fixture.detectChanges();
    expect(text(fixture)).toContain('Connect Client → CDN.');
    expect(fixture.componentInstance.running()).toBe(true);
  });

  it('skips the extra GET and shows one cached edit and its reason', () => {
    const requestReview = vi.fn(() => of({ review, cached: true }));
    const fixture = setup(requestReview);
    fixture.detectChanges();
    expect(requestReview).toHaveBeenCalledTimes(1);
    const rendered = text(fixture);
    expect(rendered).toContain('Saved');
    expect(rendered).toContain(review.payload.nextStep);
    expect(rendered).toContain(review.payload.why);
    expect(rendered).not.toContain('Trade-offs');
  });

  it('keeps Flash feedback while a deep request is in progress and after a timeout', () => {
    const requestReview = vi
      .fn()
      .mockReturnValueOnce(of(response))
      .mockReturnValueOnce(
        throwError(() => ({ code: 'ai_timeout', message: 'The AI review timed out.' })),
      )
      .mockReturnValueOnce(
        of({
          review: {
            ...review,
            reasoningEffort: 'low',
            payload: {
              ...review.payload,
              findings: ['Failover needs health checks.', 'Load doubles.', 'Storage is missing.'],
              tradeoffs: ['One server can fail.', 'Two servers cost more.'],
              test: 'Take one server offline.',
            },
          },
          cached: false,
        }),
      );
    const fixture = setup(requestReview);
    fixture.detectChanges();
    fixture.nativeElement.querySelector('footer button').click();
    fixture.detectChanges();
    expect(requestReview).toHaveBeenCalledWith('level-2', { deep: true });
    expect(text(fixture)).toContain(review.payload.nextStep);
    expect(text(fixture)).toContain('The AI review timed out.');
    expect(text(fixture)).toContain('Retry');
    fixture.nativeElement.querySelector('footer button').click();
    fixture.detectChanges();
    expect(requestReview).toHaveBeenLastCalledWith('level-2', { deep: true, force: true });
    expect(fixture.nativeElement.querySelectorAll('ul:first-of-type li')).toHaveLength(3);
    expect(fixture.nativeElement.querySelectorAll('ul:last-of-type li')).toHaveLength(2);
    expect(text(fixture)).toContain('Two servers cost more.');
    expect(text(fixture)).toContain('Take one server offline.');
    expect(text(fixture)).not.toContain('timed out');
  });

  it('does not suggest retrying a disabled service', () => {
    const fixture = setup(() =>
      throwError(() => ({
        code: 'ai_not_configured',
        message: 'AI review is not configured.',
      })),
    );
    fixture.detectChanges();
    expect(text(fixture)).toContain('not configured');
    expect(text(fixture)).not.toContain('Retry');
  });
});
