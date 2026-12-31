import type { DesignEdge, DesignNode } from '../../../core/models.js';
import { NODE_HEIGHT, NODE_WIDTH } from './tidy.js';

type Point = { x: number; y: number };
type Rect = Point & { width: number; height: number };

/** Stay in the same tier as the source. Slide past occupied intervals on either side
 * of it, preferring a slot in view before falling back to a fit. */
export function replicaSlot(source: Rect, items: Rect[], view: Rect, portrait: boolean) {
  const width = Math.max(source.width, NODE_WIDTH);
  const height = Math.max(source.height + 18, NODE_HEIGHT); // allow a wrapped name
  const gap = 32;
  const start = portrait ? source.x : source.y;
  const size = portrait ? width : height;
  const occupied = items
    .filter((item) =>
      portrait
        ? item.y < source.y + height + 16 && item.y + item.height + 16 > source.y
        : item.x < source.x + width + 16 && item.x + item.width + 16 > source.x,
    )
    .map((item) => {
      const from = portrait ? item.x : item.y;
      return { from, to: from + (portrait ? item.width : item.height) };
    })
    .sort((a, b) => a.from - b.from);

  let after = start;
  let before = start;
  for (const { from, to } of occupied) {
    if (after < to + gap && after + size + gap > from) after = to + gap;
  }
  for (const { from, to } of occupied.reverse()) {
    if (before < to + gap && before + size + gap > from) before = from - gap - size;
  }
  const slots = [after, before]
    .sort((a, b) => Math.abs(a - start) - Math.abs(b - start))
    .map((value) => {
      const x = Math.round(portrait ? value : source.x);
      const y = Math.round(portrait ? source.y : value);
      const fit =
        x < view.x ||
        x + width > view.x + view.width ||
        y < view.y ||
        y + height > view.y + view.height;
      return { position: { x, y }, fit };
    });
  return slots.find((slot) => !slot.fit) ?? slots[0];
}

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
