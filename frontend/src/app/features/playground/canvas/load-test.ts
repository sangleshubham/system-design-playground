import type { Component } from '../../../core/models.js';

export interface LoadStep {
  id: string;
  targets: string[];
  component: Pick<Component, 'id' | 'latencyMs' | 'costPerHr'>;
}

export const CONCURRENCY = 20;

export function canCache(step: LoadStep): boolean {
  return step.targets.length > 0 && ['cache', 'cdn'].includes(step.component.id);
}

/** Steady-state rates on the shortest-path DAG. Carry total service milliseconds per
 * second alongside traffic, so merged branches and early cache hits are weighted by rate. */
export function simulateLoad(
  steps: LoadStep[],
  traffic: number,
  instances: ReadonlyMap<string, number> = new Map(),
  hitPercent = 0,
) {
  const incoming = new Map<string, { rate: number; work: number }>();
  if (steps.length) incoming.set(steps[0].id, { rate: traffic, work: 0 });
  let served = 0;
  let totalMs = 0;
  let extraCost = 0;
  const rows = steps.map((step) => {
    const { id, targets, component } = step;
    const { rate, work } = incoming.get(id)!;
    const count = instances.get(id) ?? 1;
    const unit = component.latencyMs ? (CONCURRENCY * 1000) / component.latencyMs : Infinity;
    const capacity = unit * count;
    const admitted = Math.min(rate, capacity);
    const elapsed = (rate ? work / rate : 0) + component.latencyMs;
    const fraction = !targets.length ? 1 : canCache(step) ? hitPercent / 100 : 0;
    const completed = admitted * fraction;
    served += completed;
    totalMs += completed * elapsed;
    extraCost += (count - 1) * component.costPerHr;
    for (const target of targets) {
      const share = (admitted - completed) / targets.length;
      const flow = incoming.get(target) ?? { rate: 0, work: 0 };
      flow.rate += share;
      flow.work += share * elapsed;
      incoming.set(target, flow);
    }
    return {
      id,
      count,
      capacity: Number.isFinite(capacity) ? capacity : null,
      rate,
      utilization: admitted / capacity,
      needed: Math.ceil(rate / unit),
      dropped: rate - admitted > 1e-8 ? rate - admitted : 0,
    };
  });
  const worst = rows.reduce<(typeof rows)[number] | undefined>(
    (max, row) => (row.dropped > (max?.dropped ?? 0) ? row : max),
    undefined,
  );
  return {
    rows,
    worst,
    served,
    dropped: Math.max(0, traffic - served),
    meanMs: served ? totalMs / served : 0,
    extraCost,
  };
}
