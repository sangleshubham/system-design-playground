import { describe, expect, it } from 'vitest';
import { requestStart, routesFrom } from './routes.js';

describe('Directed request routes', () => {
  const nodes = ['x', 'a', 'b', 'c', 'd', 'e'].map((id) => ({
    id,
    displayName: 'Replica',
    componentId: id === 'a' || id === 'x' ? 'client' : 'web-server',
    note: '',
    x: 0,
    y: 0,
  }));
  const edges = ['bd', 'ab', 'ac', 'cd', 'da', 'be', 'ez', 'zx'].map((id) => ({
    id,
    sourceNodeId: id[0],
    targetNodeId: id[1],
  }));

  it('uses a connected client, falling back to the first edge', () => {
    expect(requestStart(nodes, edges)).toBe('a');
    expect(requestStart(nodes, edges.slice(0, 1))).toBe('b');
    expect(requestStart(nodes, [])).toBeUndefined();
  });

  it('resolves equal paths consistently, stops at cycles and ignores missing nodes', () => {
    const routes = routesFrom(nodes, edges, 'a');
    expect(routes.pathTo('d')).toEqual(['a', 'b', 'd']);
    expect(routes.pathTo('a')).toEqual(['a']);
    expect(routes.reaches('x')).toBe(false);
    expect(routes.pathTo('z')).toEqual([]);
    expect(routes.farthest).toBe('e');
    expect(routesFrom(nodes, edges, 'e').pathTo('b')).toEqual([]);
  });

  it('reroutes, including through a longer path, and reports lost destinations', () => {
    const links = [...edges, { id: 'ed', sourceNodeId: 'e', targetNodeId: 'd' }].filter(
      (edge) => edge.id !== 'bd',
    );
    const routes = routesFrom(nodes, links, 'a', new Set(['b']));
    expect(routes.pathTo('d')).toEqual(['a', 'c', 'd']);
    expect(routes.reaches('e')).toBe(false);
    expect(routesFrom(nodes, links, 'a', new Set(['c'])).pathTo('d')).toEqual(['a', 'b', 'e', 'd']);
    expect(routesFrom(nodes, edges, 'a', new Set(['b', 'c'])).pathTo('d')).toEqual([]);
  });

  it('does not traverse an offline or missing endpoint', () => {
    for (const id of ['a', 'd']) {
      expect(routesFrom(nodes, edges, 'a', new Set([id])).pathTo('d')).toEqual([]);
    }
    expect(routesFrom(nodes, edges, 'gone').farthest).toBeUndefined();
  });
});
