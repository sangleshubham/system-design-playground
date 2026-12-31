import { describe, expect, it } from 'vitest';
import type { DesignNode, Level } from '../../../core/models.js';
import { liveGuidance } from './live-guidance';

const level = {
  topologyRules: [
    {
      kind: 'forbidden-edge',
      fromComponentId: 'client',
      toComponentId: 'web',
      message: 'Use CDN.',
    },
    {
      kind: 'required-between',
      fromComponentId: 'client',
      viaComponentId: 'cdn',
      toComponentId: 'web',
      message: 'Traffic must go through CDN.',
    },
  ],
  missions: [{ kind: 'connect', fromComponentId: 'cdn', toComponentId: 'web' }],
  resilienceRules: [
    {
      kind: 'requires-companion',
      componentId: 'web',
      companionComponentId: 'blob',
      message: 'Keep assets durable.',
    },
    { kind: 'no-spof', componentId: 'web', message: 'Add a replica.' },
  ],
} as unknown as Level;

function advice(links: string[], complete = true) {
  const edges = links.map((id) => {
    const [sourceNodeId, targetNodeId] = id.split(' ');
    return { id, sourceNodeId, targetNodeId };
  });
  const ids = new Set(links.flatMap((link) => link.split(' ')));
  const nodes = Array.from(ids, (id) => ({
    id,
    componentId: id.replace(/\d$/, ''),
    displayName: id,
  })) as DesignNode[];
  return liveGuidance(level, nodes, edges, complete, (id) => id);
}

describe('Live guidance', () => {
  it('identifies direct and indirect bypasses and terminates on cycles before completion', () => {
    expect(advice(['client web'], false)).toContain('Remove client → web');
    expect(advice(['client proxy', 'proxy client', 'proxy web'], false)).toContain('through CDN');
    expect(advice(['client cdn', 'cdn web'], false)).toBeUndefined();
  });

  it('finds missing components, dangling connections and incomplete replicas after missions', () => {
    const base = ['client cdn', 'cdn web'];
    expect(advice(base)).toContain('Connect web and blob');
    const withBlob = [...base, 'web blob'];
    expect(advice(withBlob)).toContain('Select web and choose “Add replica”');
    expect(advice([...withBlob, 'web2 blob'])).toContain('Connect web2');
    expect(advice([...withBlob, 'blob web2'])).toContain('cdn → web');
    expect(advice([...withBlob, 'cdn web2'])).toBeUndefined();
  });
});
