import { describe, it, expect } from 'vitest';
import { buildReviewPrompt, MAX_NODES } from '../../src/services/ai/review-prompt.js';
import { DesignTooLargeError } from '../../src/services/ai/errors.js';
import { componentsById, level, node, edge } from '../scoring/fixtures.js';
import type { DesignEdge, DesignNode } from '../../src/models/index.js';

const level1 = level('level-1');
const comps = componentsById();

function smallDesign(): { nodes: DesignNode[]; edges: DesignEdge[] } {
  const client = node('client', 'n1', 'Client');
  const web = node('web-server', 'n2', 'Web Server');
  const blob = node('blob-storage', 'n3', 'Blob Storage');
  return { nodes: [client, web, blob], edges: [edge(client, web), edge(web, blob)] };
}

describe('buildReviewPrompt', () => {
  it('emits a [system, user] message pair with the byte-stable system rubric first', () => {
    const { nodes, edges } = smallDesign();
    const messages = buildReviewPrompt({ level: level1, nodes, edges, componentsById: comps });
    expect(messages).toHaveLength(2);
    expect(messages[0]!.role).toBe('system');
    expect(messages[0]!.content).toContain('requiredEdit');
    expect(messages[1]!.role).toBe('user');
  });

  it('keeps the system message byte-identical across different levels and designs (R9)', () => {
    const a = buildReviewPrompt({ ...smallDesign(), level: level1, componentsById: comps });
    const b = buildReviewPrompt({
      level: level('level-2'),
      nodes: [node('client', 'x1', 'C')],
      edges: [],
      componentsById: comps,
    });
    expect(a[0]!.content).toBe(b[0]!.content);
  });

  it('requests only the next edit and its reason unless deep review is requested', () => {
    const args = { ...smallDesign(), level: level1, componentsById: comps };
    const quick = buildReviewPrompt(args);
    const deep = buildReviewPrompt({ ...args, deep: true });
    expect(quick[0]!.content).not.toContain('"nextStep"');
    expect(quick[0]!.content).toContain('"why"');
    expect(quick[0]!.content).not.toContain('"tradeoffs"');
    expect(deep[0]!.content).toContain('"tradeoffs"');
    expect(deep[0]!.content).toContain('"findings"');
    expect(deep[0]!.content).toContain('"test"');
    expect(deep[1]!.content).toContain(level1.specs.capacity[0]);
  });

  it('orders the user message with the level question BEFORE the design (R9)', () => {
    const { nodes, edges } = smallDesign();
    const user = buildReviewPrompt({ level: level1, nodes, edges, componentsById: comps })[1]!
      .content;
    const questionIdx = user.indexOf(level1.title);
    const designIdx = user.indexOf('# Learner design');
    expect(questionIdx).toBeGreaterThanOrEqual(0);
    expect(designIdx).toBeGreaterThan(questionIdx);
  });

  it('includes derived facts: node count and total cost/hr', () => {
    const { nodes, edges } = smallDesign();
    const user = buildReviewPrompt({ level: level1, nodes, edges, componentsById: comps })[1]!
      .content;
    const facts = JSON.parse(user.split('# Learner design\n')[1]!);
    expect(facts.nodes).toHaveLength(nodes.length);
    expect(facts.directedEdges).toEqual([
      [1, 2],
      [2, 3],
    ]);
    expect(facts.missingRequired).toContain('Client → CDN');
    expect(facts.missingRequired).not.toContain('Add Client');
    expect(facts.issues).toContain(level1.topologyRules[0]!.message);
    const expectedCost = nodes
      .reduce((sum, n) => sum + (comps.get(n.componentId)?.costPerHr ?? 0), 0)
      .toFixed(2);
    expect(facts.costPerHr).toBe(Number(expectedCost));
  });

  it('avoids inventing gaps for a completed diagram with optional work left', () => {
    const client = node('client', 'c');
    const cdn = node('cdn', 'edge');
    const web = node('web-server', 'app');
    const blob = node('blob-storage', 'origin');
    const messages = buildReviewPrompt({
      level: level1,
      nodes: [client, cdn, web, blob],
      edges: [edge(client, cdn), edge(cdn, web), edge(web, blob)],
      componentsById: comps,
    });
    const facts = JSON.parse(messages[1]!.content.split('# Learner design\n')[1]!);
    expect(facts.missingRequired).toEqual([]);
    expect(facts.issues).toEqual([]);
  });

  it('includes learner notes when present', () => {
    const client = node('client', 'n1', 'Client');
    client.note = 'entry point for all traffic';
    const user = buildReviewPrompt({
      level: level1,
      nodes: [client],
      edges: [],
      componentsById: comps,
    })[1]!.content;
    expect(user).toContain('entry point for all traffic');
  });

  it('throws DesignTooLargeError above the 200-node cap, before any token is spent', () => {
    const nodes: DesignNode[] = Array.from({ length: MAX_NODES + 1 }, (_, i) =>
      node('client', `n${i}`, `C${i}`),
    );
    expect(() =>
      buildReviewPrompt({ level: level1, nodes, edges: [], componentsById: comps }),
    ).toThrow(DesignTooLargeError);
  });

  it('accepts a design exactly at the cap', () => {
    const nodes: DesignNode[] = Array.from({ length: MAX_NODES }, (_, i) =>
      node('client', `n${i}`, `C${i}`),
    );
    expect(() =>
      buildReviewPrompt({ level: level1, nodes, edges: [], componentsById: comps }),
    ).not.toThrow();
  });
});
