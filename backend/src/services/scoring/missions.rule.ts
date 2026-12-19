import type { Level, Mission } from '../../models/index.js';
import { evaluateMissions } from '../mission.service.js';
import type { ResolvedGraph, RuleResult, ScoreInput } from './graph.js';

// Keep concrete edits identical in instant checks and AI explanations.
export function missionAction(
  mission: Mission,
  level: Level,
  g: Pick<ScoreInput, 'componentsById' | 'nodes'>,
): string {
  const name = (id: string) => g.componentsById.get(id)?.name ?? id;
  const redundant = (id: string) =>
    level.resilienceRules.some((r) => r.kind === 'no-spof' && r.componentId === id);
  const add = (id: string) => (redundant(id) ? `Add two ${name(id)} nodes.` : `Add ${name(id)}.`);
  if (mission.kind === 'add') return add(mission.componentId);
  const { fromComponentId: from, toComponentId: to } = mission;
  const missing = [from, to].filter((id) => !g.nodes.some((n) => n.componentId === id));
  const both = missing.some(redundant) ? ' for both copies' : '';
  return [...missing.map(add), `Connect ${name(from)} → ${name(to)}${both}.`].join(' ');
}

/** Bonus exercises are optional enrichment. Only required work counts toward coverage. */
export function scoreMissions(level: Level, g: ResolvedGraph): RuleResult & { coverage: number } {
  const states = evaluateMissions(level.missions, g);
  const findings: RuleResult['findings'] = level.missions.map((mission, i) => {
    const ok = states[i]!.satisfied;
    return {
      ok,
      kind: mission.bonus ? 'bonus' : 'required',
      message: ok ? mission.label : missionAction(mission, level, g),
    };
  });

  const required = findings.filter((f) => f.kind === 'required');
  const done = required.filter((f) => f.ok).length;
  const coverage = required.length === 0 ? 1 : done / required.length;
  findings.unshift({
    kind: 'summary',
    ok: coverage === 1,
    message: `${done}/${required.length} required missions complete`,
  });

  return { score: Math.round(100 * coverage), coverage, findings };
}
