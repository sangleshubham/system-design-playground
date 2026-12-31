import type { Design } from '../../core/models';

export interface Example {
  name: string;
  icon: string;
  exercise: string;
  // Component type, label and grid coordinates. Edge endpoints index this list.
  nodes: [string, string, number, number][];
  edges: [number, number][];
}

export const examples: Example[] = [
  {
    name: 'Load balancing',
    icon: 'layers',
    exercise: 'Use “Test outage” to stop A, then B. Can the client still reach the database?',
    nodes: [
      ['client', 'Client', 0, 1],
      ['load-balancer', 'Load Balancer', 1, 1],
      ['web-server', 'Server A', 2, 0],
      ['web-server', 'Server B', 2, 2],
      ['sql-database', 'SQL Database', 3, 1],
    ],
    edges: [
      [0, 1],
      [1, 2],
      [1, 3],
      [2, 4],
      [3, 4],
    ],
  },
  {
    name: 'Cache aside',
    icon: 'caching',
    exercise:
      'Follow a cache miss. Where should the app look next, and how would it refresh the cache?',
    nodes: [
      ['client', 'Client', 0, 1],
      ['web-server', 'Web Server', 1, 1],
      ['cache', 'Cache', 2, 0],
      ['sql-database', 'SQL Database', 2, 2],
    ],
    edges: [
      [0, 1],
      [1, 2],
      [1, 3],
    ],
  },
  {
    name: 'Background jobs',
    icon: 'tidy',
    exercise: 'Jobs are piling up in the queue. Connect another Lambda function to share the work.',
    nodes: [
      ['client', 'Client', 0, 1],
      ['web-server', 'Web Server', 1, 1],
      ['message-queue', 'Message Queue', 2, 1],
      ['worker', 'Lambda', 3, 1],
    ],
    edges: [
      [0, 1],
      [1, 2],
      [2, 3],
    ],
  },
];

export function exampleGraph(
  example: Example,
  portrait = false,
): Pick<Design, 'nodes' | 'edges' | 'notes'> {
  const nodes = example.nodes.map(([componentId, displayName, column, row], i) => ({
    id: 'node-' + i,
    componentId,
    displayName,
    x: portrait ? 24 + row * 104 : 48 + 262 * column,
    y: portrait ? 166 + column * 116 : 160 + row * 106,
    note: '',
  }));
  return {
    nodes,
    edges: example.edges.map(([from, to], i) => ({
      id: 'edge-' + i,
      sourceNodeId: nodes[from].id,
      targetNodeId: nodes[to].id,
    })),
    notes: [
      { id: 'exercise', x: portrait ? 128 : 50, y: portrait ? 24 : 100, text: example.exercise },
    ],
  };
}
