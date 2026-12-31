import { beforeEach, describe, expect, it } from 'vitest';
import type { Design } from '../../../core/models';
import { PlaygroundStore } from '../state/playground.store';
import { tidyLayout } from './tidy';

const design: Design = {
  id: 'd',
  name: 'Test',
  levelId: null,
  updatedAt: '',
  revealedHintCount: 0,
  nodes: [
    { id: 'a', componentId: 'client', displayName: 'Client', note: '', x: 30, y: 80 },
    { id: 'b', componentId: 'cdn', displayName: 'CDN', note: '', x: 310, y: 80 },
    { id: 'c', componentId: 'web-server', displayName: 'App', note: '', x: 630, y: 80 },
  ],
  notes: [
    { id: 'n', text: 'Keep with client', x: 10, y: -60 },
    { id: 'other', text: 'Independent', x: 500, y: 500 },
  ],
  edges: [
    { id: 'ab', sourceNodeId: 'a', targetNodeId: 'b' },
    { id: 'bc', sourceNodeId: 'b', targetNodeId: 'c' },
  ],
};

describe('Canvas grouping', () => {
  let store: PlaygroundStore;
  const select = (...nodes: string[]) => store.setSelection({ nodes, edges: [] });

  beforeEach(() => {
    store = new PlaygroundStore();
    store.hydrate(null, design);
    select('a', 'n');
    store.groupSelection();
  });

  it('selects a whole group from any member and toggles the group off together', () => {
    select('n');
    expect([...store.selection().nodes].sort()).toEqual(['a', 'n']);
    expect(store.canGroup()).toBe(false);
    expect(store.canUngroup()).toBe(true);
    store.nudgeSelection(7, -2);
    expect(store.nodes()[0]).toMatchObject({ x: 37, y: 78 });
    expect(store.stickyNotes()[0]).toMatchObject({ x: 17, y: -62 });
    store.setSelection({ nodes: ['a'], edges: [] }, true);
    expect(store.selection().nodes).toEqual([]);
  });

  it('moves the whole group once when dragging one or both members and undoes in one step', () => {
    store.moveStickyNote('n', 20, -30);
    expect(store.nodes()[0]).toMatchObject({ x: 40, y: 110 });
    const first = store.toUpsertRequest();
    store.moveNodes([
      { id: 'a', x: 60, y: 130 },
      { id: 'n', x: 40, y: -10 },
    ]);
    expect(store.nodes()[0]).toMatchObject({ x: 60, y: 130 });
    expect(store.stickyNotes()[0]).toMatchObject({ x: 40, y: -10 });
    store.undo();
    expect(store.toUpsertRequest()).toEqual(first);
  });

  it.each([false, true])('tidies a group as a block, portrait=%s', (portrait) => {
    select('a', 'b');
    store.groupSelection();
    const before = store.toUpsertRequest();
    store.applyLayout(tidyLayout(store.nodes(), store.edges(), portrait, store.stickyNotes()));
    const [a, b, c] = store.nodes();
    const [n, other] = store.stickyNotes();
    expect([b.x - a.x, b.y - a.y]).toEqual([280, 0]);
    expect([n.x - a.x, n.y - a.y]).toEqual([-20, -140]);
    expect(other).toEqual(design.notes[1]);
    expect(portrait ? c.y > b.y + 84 : c.x > b.x + 184).toBe(true);
    expect(store.edges()).toEqual(design.edges);
    store.undo();
    expect(store.toUpsertRequest()).toEqual(before);
  });

  it('keeps copied groups independent and ungrouping undoable', () => {
    const original = store.nodes()[0].groupId;
    expect(original).toBeTruthy();
    store.copySelection();
    store.pasteClipboard();
    const pasted = store.nodes().at(-1)!.groupId;
    expect(pasted).toBeTruthy();
    expect(pasted).not.toBe(original);
    expect(store.stickyNotes().at(-1)!.groupId).toBe(pasted);
    store.ungroupSelection();
    expect(store.nodes().at(-1)!.groupId).toBeUndefined();
    expect(store.stickyNotes().at(-1)!.groupId).toBeUndefined();
    expect(store.nodes()[0].groupId).toBe(original);
    store.undo();
    expect(store.nodes().at(-1)!.groupId).toBe(pasted);
  });

  it('respects the canvas lock and rejects grouping singletons', () => {
    select('b');
    store.groupSelection();
    expect(store.nodes()[1].groupId).toBeUndefined();
    select('a', 'b');
    store.toggleLock();
    const before = store.toUpsertRequest();
    store.groupSelection();
    store.ungroupSelection();
    expect(store.toUpsertRequest()).toEqual(before);
  });
});
