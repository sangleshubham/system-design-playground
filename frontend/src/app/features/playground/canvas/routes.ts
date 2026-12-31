import type { DesignEdge, DesignNode } from '../../../core/models.js';

export function requestStart(nodes: DesignNode[], edges: DesignEdge[]): string | undefined {
  const sources = new Set(edges.map((edge) => edge.sourceNodeId));
  const client = nodes.find((node) => node.componentId === 'client' && sources.has(node.id));
  return client?.id ?? edges[0]?.sourceNodeId;
}

/** One shortest route per reachable node. Edge order breaks ties between equal paths. */
export function routesFrom(
  nodes: DesignNode[],
  edges: DesignEdge[],
  source: string,
  offline: ReadonlySet<string> = new Set(),
) {
  const outgoing = new Map<string, string[]>();
  for (const node of nodes) {
    if (!offline.has(node.id)) outgoing.set(node.id, []);
  }
  for (const edge of edges) {
    if (outgoing.has(edge.targetNodeId)) outgoing.get(edge.sourceNodeId)?.push(edge.targetNodeId);
  }

  const parent = new Map<string, string | null>();
  const depth = new Map([[source, 0]]);
  const queue: string[] = [];
  if (outgoing.has(source)) {
    parent.set(source, null);
    queue.push(source);
  }
  for (const id of queue) {
    for (const target of outgoing.get(id)!) {
      if (parent.has(target)) continue;
      parent.set(target, id);
      depth.set(target, depth.get(id)! + 1);
      queue.push(target);
    }
  }

  return {
    farthest: queue.at(-1),
    reaches: (id: string) => parent.has(id),
    /** Keep every shortest branch in hop order, without enumerating individual paths. */
    stepsTo(destination: string) {
      if (!parent.has(destination)) return [];
      const next = new Map<string, string[]>([[destination, []]]);
      // Work backwards so a step is included only if it leads to the destination.
      for (let i = queue.length - 1; i >= 0; i--) {
        const id = queue[i];
        const targets = outgoing
          .get(id)!
          .filter((target) => next.has(target) && depth.get(target) === depth.get(id)! + 1);
        if (targets.length) next.set(id, targets);
      }
      return queue.filter((id) => next.has(id)).map((id) => ({ id, targets: next.get(id)! }));
    },
    pathTo(destination: string): string[] {
      if (!parent.has(destination)) return [];
      const path = [];
      for (let id: string | null = destination; id !== null; id = parent.get(id)!) {
        path.push(id);
      }
      return path.reverse();
    },
  };
}
