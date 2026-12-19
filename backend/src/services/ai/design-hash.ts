import { createHash } from 'node:crypto';
import type { DesignEdge, DesignNode, Level } from '../../models/index.js';

/**
 * Version the cache without touching existing rows. Layout and sticky notes stay local.
 * Component notes are part of the review, so editing them must invalidate the advice.
 * Include depth even when both requests go to the very same Flash model.
 */
export function designHash(
  nodes: DesignNode[],
  edges: DesignEdge[],
  context?: { level: Level; model: string; effort: string },
): string {
  const canonicalNodes = nodes
    .slice()
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
    .map(({ id, componentId, displayName, note }) => [id, componentId, displayName, note]);
  const canonicalEdges = edges
    .map(({ sourceNodeId, targetNodeId }) => JSON.stringify([sourceNodeId, targetNodeId]))
    .sort();
  return createHash('sha256')
    .update(JSON.stringify(['coach-v2', context, canonicalNodes, canonicalEdges]))
    .digest('hex');
}
