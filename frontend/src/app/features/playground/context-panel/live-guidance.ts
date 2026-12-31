import type { DesignNode, DesignEdge, Level, Mission } from '../../../core/models.js';

/** Point to one change while editing. The server remains authoritative for scoring. */
export function liveGuidance(
  level: Level,
  nodes: DesignNode[],
  edges: DesignEdge[],
  missionsComplete: boolean,
  name: (id: string) => string,
): string | undefined {
  const type = new Map(nodes.map((n) => [n.id, n.componentId]));
  const out = new Map(nodes.map((n) => [n.id, new Set<string>()]));
  for (const edge of edges) out.get(edge.sourceNodeId)?.add(edge.targetNodeId);

  function reachable(from: string, excluding?: string) {
    const seen = new Set(nodes.filter((n) => n.componentId === from).map((n) => n.id));
    for (const id of seen) {
      for (const next of out.get(id) ?? []) {
        if (type.get(next) !== excluding) seen.add(next);
      }
    }
    return seen;
  }

  // Flag shortcuts as soon as they appear, even if missions are still incomplete.
  for (const rule of level.topologyRules) {
    const { fromComponentId: from, toComponentId: to } = rule;
    if (rule.kind === 'forbidden-edge') {
      const bypass = edges.some(
        (edge) => type.get(edge.sourceNodeId) === from && type.get(edge.targetNodeId) === to,
      );
      if (bypass) return `Remove ${name(from)} → ${name(to)}. ${rule.message}`;
    } else {
      const bypass = reachable(from, rule.viaComponentId);
      if (nodes.some((n) => n.componentId === to && bypass.has(n.id))) return rule.message;
    }
  }

  // Avoid warning about unconnected components while a learner is placing them.
  if (!missionsComplete) return;
  const fromClient = reachable('client');
  const orphan = nodes.find((n) => !fromClient.has(n.id));
  if (orphan) return `Connect ${orphan.displayName} to the request path or remove it.`;

  for (const rule of level.resilienceRules) {
    const id = rule.componentId;
    if (rule.kind === 'requires-companion') {
      const companion = rule.companionComponentId;
      const found = edges.some((edge) => {
        const src = type.get(edge.sourceNodeId);
        const dest = type.get(edge.targetNodeId);
        return (src === id && dest === companion) || (src === companion && dest === id);
      });
      if (!found) return `Connect ${name(id)} and ${name(companion)}. ${rule.message}`;
    } else {
      const replicas = nodes.filter((n) => n.componentId === id);
      if (replicas.length < 2) {
        const source = replicas[0];
        if (
          source &&
          !source.groupId &&
          edges.some((edge) => edge.sourceNodeId === source.id || edge.targetNodeId === source.id)
        ) {
          return `${rule.message} Select ${source.displayName} and choose “Add replica” to copy its connections.`;
        }
        return rule.message;
      }
      // Tell the learner which connection a replica still needs.
      const missing = replicas.map((replica) =>
        level.missions.find((m) => {
          if (m.bonus || m.kind !== 'connect') return false;
          if (m.fromComponentId === id) {
            return !edges.some(
              (e) => e.sourceNodeId === replica.id && type.get(e.targetNodeId) === m.toComponentId,
            );
          }
          return (
            m.toComponentId === id &&
            !edges.some(
              (e) =>
                e.targetNodeId === replica.id && type.get(e.sourceNodeId) === m.fromComponentId,
            )
          );
        }),
      );
      if (missing.filter((m) => !m).length < 2) {
        const task = missing.find((m) => m !== undefined);
        if (task?.kind === 'connect') {
          return `Both ${name(id)} instances need this connection. ${name(task.fromComponentId)} → ${name(task.toComponentId)}.`;
        }
      }
    }
  }
  return;
}

/** Show the same prerequisites in the mission list and the instant review heading. */
export function prerequisites(
  mission: Mission,
  level: Level | null,
  nodes: DesignNode[],
  name: (id: string) => string,
) {
  const types =
    mission.kind === 'add'
      ? [mission.componentId]
      : [mission.fromComponentId, mission.toComponentId];
  const missing = types.filter((id) => !nodes.some((node) => node.componentId === id));
  const redundant = (id: string) =>
    level?.resilienceRules.some((r) => r.kind === 'no-spof' && r.componentId === id);
  return {
    additions: missing
      .map((id) => (redundant(id) ? `Add two ${name(id)} nodes.` : `Add ${name(id)}.`))
      .join(' '),
    both: missing.some(redundant),
  };
}
