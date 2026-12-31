/**
 * Debounced autosave for a design canvas (T047, FR-027). The core `Autosaver` is a
 * framework-agnostic debouncer (unit-tested for debounce + flush); `createAutosave` wires
 * it to a PlaygroundStore via an Angular effect, flushes on tab-hide and route teardown,
 * and re-baselines on `prime()` so a fresh hydrate never triggers a spurious save.
 *
 * RUN flushes through the same path (`flush()`), so the evaluated design always matches
 * the canvas (contract: RUN scores the saved design).
 */
import { DestroyRef, type Signal, computed, effect, inject, signal } from '@angular/core';
import { type Observable, EMPTY, from, of, shareReplay, switchMap, ignoreElements } from 'rxjs';
import { catchError, finalize, map, tap } from 'rxjs/operators';
import type { PlaygroundStore } from './playground.store.js';
import type { Design } from '../../../core/models.js';
import { StaleWriteError } from '../../../core/stale-write.js';

export type SaveStatus = 'idle' | 'saving' | 'saved' | 'unsaved';

export const AUTOSAVE_DEBOUNCE_MS = 2000;

/** Resolve a 409 stale_write (FR-011): open the dialog, then reload/overwrite/dismiss. */
export type ConflictHandler = (current: Design) => Promise<void>;

export interface CreateAutosaveOptions {
  debounceMs?: number;
  name?: Signal<string>;
  onConflict?: ConflictHandler;
}

export interface AutosaveHandle {
  /** 'idle' before any save, 'saving' while a change is pending/in-flight, 'saved' after success. */
  readonly status: Signal<SaveStatus>;
  /** Persist immediately if there are unsaved changes; completes when the save settles. */
  flush(): Observable<void>;
  forceSave(): void;
  /** Re-baseline: call after hydrating the graph so it is treated as clean. */
  prime(): void;
}

/** The pure debouncer. No Angular dependency beyond `signal`, so it unit-tests with fake timers. */
export class Autosaver {
  readonly status = signal<SaveStatus>('idle');
  private timer: ReturnType<typeof setTimeout> | null = null;
  private dirty = false;
  private saving?: Observable<void>;
  // Set while a stale-write conflict is being resolved: no autosave fires until it settles,
  // so the dialog is never raised twice concurrently and no silent retry slips through (T024).
  private paused = false;

  constructor(
    private readonly save: () => Observable<unknown>,
    private readonly debounceMs = AUTOSAVE_DEBOUNCE_MS,
    private readonly onConflict?: ConflictHandler,
  ) {}

  /** Mark the canvas dirty and (re)start the debounce window. */
  notifyDirty(): void {
    if (this.paused) return;
    this.dirty = true;
    this.status.set('saving');
    if (this.timer) clearTimeout(this.timer);
    this.timer = setTimeout(() => this.flush().subscribe(), this.debounceMs);
  }

  /** Always send the current design, serializing with any outstanding write. */
  forceSave(): void {
    if (this.paused) return;
    this.dirty = true;
    this.flush().subscribe();
  }

  /** Save now if dirty; returns an observable that completes when the save settles. */
  flush(): Observable<void> {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.paused) return EMPTY;
    // A check must wait for the actual write, even when the debounce timer
    // has fired already. Serialize newer edits behind that write.
    if (this.saving) return this.saving.pipe(switchMap(() => this.flush()));
    return this.dirty ? this.persist() : of(undefined);
  }

  dispose(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  private persist(): Observable<void> {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    this.dirty = false;
    this.status.set('saving');
    this.saving = this.save().pipe(
      map(() => undefined),
      tap(() => {
        this.saving = undefined;
        if (!this.dirty) this.status.set('saved');
      }),
      catchError((err: unknown) => {
        this.saving = undefined;
        // Stale write: hand off to the conflict handler and pause autosave until it resolves.
        if (err instanceof StaleWriteError && this.onConflict) {
          this.paused = true;
          this.status.set('idle');
          return from(this.onConflict(err.current)).pipe(
            ignoreElements(),
            catchError(() => EMPTY),
            finalize(() => {
              this.paused = false;
            }),
          );
        }
        // A failed write must never release a check against an older graph.
        this.dirty = true;
        this.status.set('unsaved');
        return EMPTY;
      }),
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    return this.saving;
  }
}

/**
 * Wire an Autosaver to a store. Must be called in an injection context (component
 * constructor) so `inject(DestroyRef)` and `effect` resolve.
 */
export function createAutosave(
  store: PlaygroundStore,
  save: () => Observable<unknown>,
  options: CreateAutosaveOptions = {},
): AutosaveHandle {
  const autosaver = new Autosaver(
    save,
    options.debounceMs ?? AUTOSAVE_DEBOUNCE_MS,
    options.onConflict,
  );
  const destroyRef = inject(DestroyRef);
  // A shortcut can blur an editor and save before Angular runs the effect. Track the
  // signal snapshot so that same edit does not schedule another write two seconds later.
  const revision = computed(() => [
    store.nodes(),
    store.edges(),
    store.stickyNotes(),
    store.revealedHintCount(),
    options.name?.(),
  ]);
  let observed = revision();

  const ref = effect(() => {
    const current = revision();
    if (current === observed) return;
    observed = current;
    autosaver.notifyDirty();
  });

  const onVisibility = (): void => {
    if (document.visibilityState === 'hidden') autosaver.flush().subscribe();
  };
  document.addEventListener('visibilitychange', onVisibility);

  destroyRef.onDestroy(() => {
    ref.destroy();
    document.removeEventListener('visibilitychange', onVisibility);
    autosaver.flush().subscribe(); // persist pending edits on route deactivation
    autosaver.dispose();
  });

  return {
    status: autosaver.status,
    flush: () => autosaver.flush(),
    forceSave: () => {
      observed = revision();
      autosaver.forceSave();
    },
    prime: () => {
      observed = revision();
    },
  };
}
