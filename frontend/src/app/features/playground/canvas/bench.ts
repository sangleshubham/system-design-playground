import type { DesignEdge, DesignNode } from '../../../core/models.js';
import { NODE_HEIGHT, NODE_WIDTH } from './tidy.js';

type Point = { x: number; y: number };

/** Pack tap-added items in visible rows, leaving room for wires and the floating controls.
 * If the view is full put the next item in the nearest free row and fit the view. */
export function freeSlot(
  view: Point & { width: number; height: number },
  items: Point[],
  portrait = false,
) {
  const stepX = NODE_WIDTH + 64;
  const stepY = NODE_HEIGHT + 36;
  const cols = portrait ? 1 : Math.max(1, Math.floor((view.width + 16) / stepX));
  const rows = Math.max(1, Math.floor((view.height - (portrait ? 180 : 96)) / stepY));
  const left = view.x + (view.width - NODE_WIDTH - stepX * (cols - 1)) / 2;
  const top = view.y + (view.height - NODE_HEIGHT) / 2;
  for (let row = 0; ; row++) {
    const y = portrait
      ? top + 24 + (row - (rows - 1) / 2) * stepY
      : top + (row % 2 ? 1 : -1) * Math.ceil(row / 2) * stepY;
    for (let col = 0; col < cols; col++) {
      const x = left + col * stepX;
      if (
        !items.some(
          (p) => Math.abs(p.x - x) < NODE_WIDTH + 30 && Math.abs(p.y - y) < NODE_HEIGHT + 20,
        )
      ) {
        return {
          position: { x, y },
          fit: portrait ? row >= rows : Math.ceil(row / 2) > Math.floor((rows - 1) / 2),
        };
      }
    }
  }
}

/** Follow directed links from one source, one hop at a time. Each component is
 * visited once so cycles terminate, and branches appear in the same step. */
export function traceHops(start: string, nodes: DesignNode[], edges: DesignEdge[]) {
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const origin = byId.get(start);
  if (!origin) return [];
  const visited = new Set([start]);
  const hops = [{ nodes: [origin], via: new Set<string>() }];
  for (let i = 0; i < hops.length; i++) {
    const from = new Set(hops[i].nodes.map((n) => n.id));
    const next = new Set<DesignNode>();
    const via = new Set<string>();
    for (const edge of edges) {
      const target = byId.get(edge.targetNodeId);
      if (from.has(edge.sourceNodeId) && target && !visited.has(target.id)) {
        next.add(target);
        via.add(edge.id);
      }
    }
    if (next.size) {
      for (const node of next) visited.add(node.id);
      hops.push({ nodes: [...next], via });
    }
  }
  return hops;
}
