import { describe, expect, it } from 'vitest';
import { simulateLoad, type LoadStep } from './load-test.js';
import { routesFrom } from './routes.js';

function step(id: string, latencyMs: number, ...targets: string[]): LoadStep {
  return { id, targets, component: { id, latencyMs, costPerHr: 0.5 } };
}

describe('Load model', () => {
  it('splits across equal paths, ignoring longer routes, cycles and unrelated branches', () => {
    const nodes = [...'abcdefg'].map((id) => ({
      id,
      componentId: id,
      displayName: id,
      note: '',
      x: 0,
      y: 0,
    }));
    const edges = ['ab', 'ac', 'ae', 'bd', 'cd', 'da', 'ef', 'fd', 'cg'].map((id) => ({
      id,
      sourceNodeId: id[0],
      targetNodeId: id[1],
    }));
    const routes = routesFrom(nodes, edges, 'a');
    expect(routes.stepsTo('d')).toEqual([
      { id: 'a', targets: ['b', 'c'] },
      { id: 'b', targets: ['d'] },
      { id: 'c', targets: ['d'] },
      { id: 'd', targets: [] },
    ]);
    expect(routes.stepsTo('missing')).toEqual([]);
  });

  const balanced = [
    step('client', 0, 'lb'),
    step('lb', 5, 'a', 'b'),
    step('a', 25, 'db'),
    step('b', 25, 'db'),
    step('db', 20),
  ];

  it('merges parallel traffic before applying the shared database limit', () => {
    const test = simulateLoad(balanced, 1500);
    expect(test.rows.map((r) => r.rate)).toEqual([1500, 1500, 750, 750, 1500]);
    expect(test.worst).toMatchObject({ id: 'db', dropped: 500, utilization: 1 });
    expect(test).toMatchObject({ served: 1000, dropped: 500, meanMs: 50 });
    const scaled = simulateLoad(balanced, 1500, new Map([['db', 2]]));
    expect(scaled).toMatchObject({ served: 1500, dropped: 0, extraCost: 0.5 });
    expect(scaled.worst).toBeUndefined();
  });

  it('counts each rejected request once across successive bottlenecks', () => {
    const test = simulateLoad(balanced, 5000);
    expect(test.rows.map((r) => r.dropped)).toEqual([0, 1000, 1200, 1200, 600]);
    expect(test.dropped + test.served).toBe(5000);
    expect(test.worst?.id).toBe('a');
  });

  it('weights time by traffic surviving branches of different speeds', () => {
    const test = simulateLoad(
      [step('client', 0, 'a', 'b'), step('a', 10, 'db'), step('b', 50, 'db'), step('db', 5)],
      2000,
    );
    expect(test.served).toBe(1400);
    expect(test.meanMs).toBeCloseTo((1000 * 15 + 400 * 55) / 1400);
  });

  it.each(['cdn', 'cache'])('finishes hits at %s and forwards only misses', (id) => {
    const route = [step('client', 0, id), step(id, 10, 'db'), step('db', 40)];
    const test = simulateLoad(route, 1000, new Map(), 75);
    expect(test.rows[2].rate).toBe(250);
    expect(test).toMatchObject({ served: 1000, meanMs: 20, dropped: 0 });
    const allHits = simulateLoad(route, 1000, new Map(), 100);
    expect(allHits.rows[2].rate).toBe(0);
    expect(allHits.meanMs).toBe(10);
  });
});
