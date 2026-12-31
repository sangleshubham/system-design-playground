import { describe, expect, it } from 'vitest';
import { freeSlot, replicaSlot, traceHops } from './bench.js';
import type { DesignEdge, DesignNode } from '../../../core/models.js';

describe('Tap placement', () => {
  it('places adjacent items left to right, accounting for panning', () => {
    const view = { x: -560, y: 90, width: 880, height: 610 };
    const first = freeSlot(view, []);
    const next = freeSlot(view, [first.position]);
    expect(first.position.x).toBeLessThan(0);
    expect(first.position.x).toBeGreaterThan(view.x);
    expect(next.position.y).toEqual(first.position.y);
    expect(next.position.x - first.position.x).toBeGreaterThan(200);
    expect(next.fit).toBe(false);
  });

  it('uses the available height before zooming a phone diagram out', () => {
    const view = { x: 0, y: 0, width: 390, height: 700 };
    const items: { x: number; y: number }[] = [];
    for (let i = 0; i < 4; i++) {
      const slot = freeSlot(view, items, true);
      expect(slot.fit).toBe(false);
      expect(slot.position.y).toBeGreaterThan(i ? items[i - 1].y : 100);
      items.push(slot.position);
    }
    expect(freeSlot(view, items, true).fit).toBe(true);
  });

  it('adds a row and requests a fit when no space remains', () => {
    const view = { x: 0, y: 0, width: 310, height: 230 };
    const first = freeSlot(view, []);
    const next = freeSlot(view, [first.position]);
    expect(next.fit).toBe(true);
    expect(next.position.y).toBeGreaterThan(first.position.y);
  });
});

describe('Replica placement', () => {
  const source = { x: 310, y: 210, width: 184, height: 64 };
  const view = { x: 0, y: 0, width: 800, height: 600 };

  it('uses the other side of the tier when a tall note blocks the closest slot', () => {
    const note = { x: 300, y: 310, width: 160, height: 240 };
    const slot = replicaSlot(source, [source, note], view, false);
    expect(slot.fit).toBe(false);
    expect(slot.position.x).toBe(source.x);
    expect(slot.position.y + 84).toBeLessThan(source.y);
  });

  it('skips occupied rows and stays visible in a panned view', () => {
    const note = { x: 300, y: 310, width: 160, height: 140 };
    const slot = replicaSlot(source, [source, note], { ...view, y: 180 }, false);
    expect(slot.fit).toBe(false);
    expect(slot.position.y).toBeGreaterThan(note.y + note.height);
  });

  it('places portrait replicas side by side and requests a fit when space runs out', () => {
    const slot = replicaSlot(source, [source], { ...view, x: 210, width: 390 }, true);
    expect(slot.fit).toBe(true);
    expect(slot.position.y).toBe(source.y);
    expect(slot.position.x).toBeGreaterThan(source.x + source.width);
  });
});

describe('Flow trace', () => {
  const nodes = ['a', 'b', 'c', 'd', 'e'].map((id) => ({
    id,
    componentId: id,
    displayName: id,
    note: '',
    x: 0,
    y: 0,
  })) satisfies DesignNode[];
  const edges = ['ab', 'ac', 'bd', 'cd', 'da'].map((id) => ({
    id,
    sourceNodeId: id[0],
    targetNodeId: id[1],
  })) satisfies DesignEdge[];

  it('follows branches together and terminates on cycles', () => {
    const hops = traceHops('a', nodes, edges);
    expect(hops.map((hop) => hop.nodes.map((n) => n.id))).toEqual([['a'], ['b', 'c'], ['d']]);
    expect([...hops[2].via]).toEqual(['bd', 'cd']);
  });

  it('does not trace deleted nodes or invent links to disconnected ones', () => {
    expect(traceHops('missing', nodes, edges)).toEqual([]);
    expect(traceHops('e', nodes, edges)).toHaveLength(1);
  });
});
