import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { of, Subject, throwError } from 'rxjs';
import { Autosaver } from './autosave';

describe('Autosaver (debounce + flush)', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('coalesces rapid changes into a single save after the debounce window', () => {
    const save = vi.fn(() => of({ updatedAt: 'x' }));
    const a = new Autosaver(save, 2000);

    a.notifyDirty();
    a.notifyDirty();
    a.notifyDirty();
    expect(save).not.toHaveBeenCalled();
    expect(a.status()).toBe('saving');

    vi.advanceTimersByTime(2000);
    expect(save).toHaveBeenCalledTimes(1);
    expect(a.status()).toBe('saved');
  });

  it('forces a clean write and queues the next explicit save behind it', () => {
    const first = new Subject<void>();
    const save = vi.fn().mockReturnValueOnce(first).mockReturnValueOnce(of({}));
    const a = new Autosaver(save);
    a.forceSave();
    expect(a.status()).toBe('saving');
    a.forceSave();
    expect(save).toHaveBeenCalledTimes(1);
    first.next();
    expect(save).toHaveBeenCalledTimes(2);
    expect(a.status()).toBe('saved');
  });

  it('does nothing while idle', () => {
    const save = vi.fn(() => of({ updatedAt: 'x' }));
    const a = new Autosaver(save, 2000);
    vi.advanceTimersByTime(5000);
    expect(save).not.toHaveBeenCalled();
    expect(a.status()).toBe('idle');
  });

  it('flush() saves immediately and cancels the pending debounce (no double save)', () => {
    const save = vi.fn(() => of({ updatedAt: 'x' }));
    const a = new Autosaver(save, 2000);

    a.notifyDirty();
    a.flush().subscribe();
    expect(save).toHaveBeenCalledTimes(1);
    expect(a.status()).toBe('saved');

    vi.advanceTimersByTime(2000);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('flush() is a no-op that still completes when there are no unsaved changes', () => {
    const save = vi.fn(() => of({ updatedAt: 'x' }));
    const a = new Autosaver(save, 2000);

    let completed = false;
    a.flush().subscribe({ complete: () => (completed = true) });
    expect(save).not.toHaveBeenCalled();
    expect(completed).toBe(true);
  });

  it('re-arms after a save so a later change schedules another save', () => {
    const save = vi.fn(() => of({ updatedAt: 'x' }));
    const a = new Autosaver(save, 2000);

    a.notifyDirty();
    vi.advanceTimersByTime(2000);
    expect(save).toHaveBeenCalledTimes(1);

    a.notifyDirty();
    vi.advanceTimersByTime(2000);
    expect(save).toHaveBeenCalledTimes(2);
  });

  it('waits for an in-flight write and any queued edits before checking', () => {
    const first = new Subject<void>(),
      second = new Subject<void>();
    const save = vi.fn().mockReturnValueOnce(first).mockReturnValueOnce(second);
    const a = new Autosaver(save, 100);
    a.notifyDirty();
    vi.advanceTimersByTime(100);
    a.notifyDirty();
    const check = vi.fn();
    a.flush().subscribe(check);
    expect(save).toHaveBeenCalledTimes(1);
    first.next();
    expect(save).toHaveBeenCalledTimes(2);
    expect(check).not.toHaveBeenCalled();
    second.next();
    expect(check).toHaveBeenCalledTimes(1);
    expect(a.status()).toBe('saved');
  });

  it('never scores a failed save and retries on the next check', () => {
    const save = vi
      .fn()
      .mockReturnValueOnce(throwError(() => new Error('offline')))
      .mockReturnValueOnce(of({}));
    const a = new Autosaver(save);
    a.notifyDirty();
    const check = vi.fn();
    a.flush().subscribe(check);
    expect(check).not.toHaveBeenCalled();
    expect(a.status()).toBe('unsaved');
    a.flush().subscribe(check);
    expect(check).toHaveBeenCalledTimes(1);
  });
});
