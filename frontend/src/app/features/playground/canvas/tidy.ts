/**
 * Auto-arrange using dagre. Each group is one layout vertex with the bounding
 * box of its members. Internal links stay intact but do not constrain ranks.
 */
import dagre from '@dagrejs/dagre';
import type { DesignEdge, DesignNode, StickyNote } from '../../../core/models.js';

export const NODE_WIDTH = 184;
export const NODE_HEIGHT = 84;

export function tidyLayout(
  nodes: DesignNode[],
  edges: DesignEdge[],
  portrait = false,
  notes: StickyNote[] = [],
  sizes: ReadonlyMap<string, { width: number; height: number }> = new Map(),
): Map<string, { x: number; y: number }> {
  const positions = new Map<string, { x: number; y: number }>();
  const blocks = new Map<string, (DesignNode | StickyNote)[]>();
  const blockById = new Map<string, string>();
  // Leave independent sticky notes in place, as before.
  for (const item of [...nodes, ...notes.filter((note) => note.groupId)]) {
    const key = item.groupId ? 'group:' + item.groupId : 'node:' + item.id;
    blockById.set(item.id, key);
    if (!blocks.has(key)) blocks.set(key, []);
    blocks.get(key)!.push(item);
  }
  if (!blocks.size) return positions;

  const g = new dagre.graphlib.Graph();
  g.setGraph({
    rankdir: portrait ? 'TB' : 'LR',
    nodesep: 36,
    ranksep: portrait ? 44 : 90,
    marginx: 24,
    marginy: 24,
  });
  g.setDefaultEdgeLabel(() => ({}));

  const origins = new Map<string, { x: number; y: number }>();
  for (const [key, items] of blocks) {
    const x = Math.min(...items.map((item) => item.x));
    const y = Math.min(...items.map((item) => item.y));
    origins.set(key, { x, y });
    let width = 0;
    let height = 0;
    for (const item of items) {
      const size = sizes.get(item.id);
      width = Math.max(width, item.x - x + Math.max(size?.width ?? 0, NODE_WIDTH));
      const minHeight = 'text' in item ? 90 : NODE_HEIGHT;
      height = Math.max(height, item.y - y + Math.max(size?.height ?? 0, minHeight));
    }
    g.setNode(key, { width, height });
  }
  for (const e of edges) {
    const source = blockById.get(e.sourceNodeId);
    const target = blockById.get(e.targetNodeId);
    if (source && target && source !== target) g.setEdge(source, target);
  }

  dagre.layout(g);
  for (const [key, items] of blocks) {
    const node = g.node(key);
    const origin = origins.get(key)!;
    const dx = node.x - node.width / 2 - origin.x;
    const dy = node.y - node.height / 2 - origin.y;
    for (const item of items) {
      positions.set(item.id, { x: Math.round(item.x + dx), y: Math.round(item.y + dy) });
    }
  }
  return positions;
}
