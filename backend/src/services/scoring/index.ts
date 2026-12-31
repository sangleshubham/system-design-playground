/**
 * Scoring engine entry point. Scale credit for quality by required mission coverage
 * (Missions .30, Flow .20, Topology .20, Efficiency .15, Resilience .15).
 */
import type {
  Component,
  DesignEdge,
  DesignNode,
  DimensionFeedback,
  Level,
  Scores,
} from '../../models/index.js';
import { resolveGraph, type ScoreInput } from './graph.js';
import { scoreMissions } from './missions.rule.js';
import { scoreFlow } from './flow.rule.js';
import { scoreTopology } from './topology.rule.js';
import { scoreEfficiency } from './efficiency.rule.js';
import { scoreResilience } from './resilience.rule.js';

export const WEIGHTS = {
  missions: 0.3,
  flow: 0.2,
  topology: 0.2,
  efficiency: 0.15,
  resilience: 0.15,
} as const;

export const PASS_THRESHOLD = 90;

export interface EvaluationResult {
  scores: Scores;
  total: number;
  passed: boolean;
  feedback: DimensionFeedback[];
}

export interface EvaluateArgs {
  level: Level;
  nodes: DesignNode[];
  edges: DesignEdge[];
  componentsById: Map<string, Component>;
}

export function evaluateDesign(args: EvaluateArgs): EvaluationResult {
  const input: ScoreInput = {
    level: args.level,
    nodes: args.nodes,
    edges: args.edges,
    componentsById: args.componentsById,
  };
  const g = resolveGraph(input);

  const missions = scoreMissions(args.level, g);
  const flow = scoreFlow(g);
  const topology = scoreTopology(args.level, g);
  const efficiency = scoreEfficiency(args.level, g);
  const resilience = scoreResilience(args.level, g);

  // Only award quality points for what the learner has built. Otherwise even a
  // single client earns points for low cost and avoiding forbidden connections.
  const credit = (score: number) => Math.round(score * missions.coverage);
  const scores: Scores = {
    missions: missions.score,
    flow: credit(flow.score),
    topology: credit(topology.score),
    efficiency: credit(efficiency.score),
    resilience: credit(resilience.score),
  };

  const totalRaw =
    scores.missions * WEIGHTS.missions +
    scores.flow * WEIGHTS.flow +
    scores.topology * WEIGHTS.topology +
    scores.efficiency * WEIGHTS.efficiency +
    scores.resilience * WEIGHTS.resilience;
  // Required missions and architectural constraints cannot be traded for
  // savings elsewhere. Preserve the single pass threshold in stored history.
  const complete =
    missions.coverage === 1 &&
    flow.score === 100 &&
    topology.score === 100 &&
    resilience.score === 100;
  const total = Math.min(complete ? 100 : PASS_THRESHOLD - 1, Math.round(totalRaw * 10) / 10);

  const feedback: DimensionFeedback[] = [
    { dimension: 'missions', score: scores.missions, findings: missions.findings },
    { dimension: 'flow', score: scores.flow, findings: flow.findings },
    { dimension: 'topology', score: scores.topology, findings: topology.findings },
    { dimension: 'efficiency', score: scores.efficiency, findings: efficiency.findings },
    { dimension: 'resilience', score: scores.resilience, findings: resilience.findings },
  ];

  return { scores, total, passed: total >= PASS_THRESHOLD, feedback };
}
