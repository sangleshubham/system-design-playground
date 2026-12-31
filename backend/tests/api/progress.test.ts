import { describe, it, expect, afterEach, vi } from 'vitest';
import { makeApp, loadContent, level1Solution, mintWorkspace } from '../helpers.js';
import { contentService } from '../../src/services/content.service.js';

describe('GET /api/v1/progress', () => {
  it('fresh DB: nothing completed, no continue, level-1 recommended', async () => {
    const { api } = makeApp();
    const res = await api.get('/api/v1/progress');
    expect(res.status).toBe(200);
    expect(res.body.lab).toEqual({
      completed: 0,
      levels: contentService.getLevels().length,
      percent: 0,
    });
    expect(res.body.continue).toBeNull();
    expect(res.body.activity).toEqual([]);
    expect(res.body.recommendedNext).toEqual({ levelId: 'level-1', title: expect.any(String) });
  });

  it('after touching + saving a level, continue points at it with the design timestamp', async () => {
    const { api } = makeApp();
    // Opening the level touches the resume pointer; saving creates the design (updatedAt).
    await api.get('/api/v1/levels/level-1');
    const save = await api
      .put('/api/v1/levels/level-1/design')
      .send({ nodes: [], edges: [], notes: [], revealedHintCount: 0 });

    const res = await api.get('/api/v1/progress');
    expect(res.body.continue).toEqual({
      levelId: 'level-1',
      title: expect.any(String),
      updatedAt: save.body.updatedAt,
    });
    // Not completed yet, so level-1 is still the recommended next.
    expect(res.body.recommendedNext.levelId).toBe('level-1');
  });

  it('all levels complete: 100%, no recommended next', async () => {
    loadContent();
    const { api, db, workspaceId } = makeApp();
    const allIds = contentService.getLevels().map((l) => l.id);
    db.progress.save(workspaceId, {
      completedLevelIds: allIds,
      lastTouchedLevelId: null,
    });

    const res = await api.get('/api/v1/progress');
    expect(res.body.lab).toEqual({ completed: allIds.length, levels: allIds.length, percent: 100 });
    expect(res.body.recommendedNext).toBeNull();
  });

  it('recommended next is the first uncompleted level by order, skipping completed ones', async () => {
    loadContent();
    const { api, db, workspaceId } = makeApp();
    const byOrder = contentService.getLevels();
    // Complete display orders 1, 2 and 4 out of order: the gap at order 3 is recommended.
    db.progress.save(workspaceId, {
      completedLevelIds: [byOrder[3].id, byOrder[0].id, byOrder[1].id],
      lastTouchedLevelId: null,
    });

    const res = await api.get('/api/v1/progress');
    expect(res.body).not.toHaveProperty('unlockedThroughOrder');
    expect(res.body.recommendedNext).toEqual({ levelId: byOrder[2].id, title: byOrder[2].title });
  });

  it('a real pass of level-1 moves recommended next to level-2', async () => {
    const { api } = makeApp();
    const { nodes, edges } = level1Solution();
    await api
      .put('/api/v1/levels/level-1/design')
      .send({ nodes, edges, notes: [], revealedHintCount: 0 });
    await api.post('/api/v1/levels/level-1/attempts');

    const res = await api.get('/api/v1/progress');
    expect(res.body.recommendedNext.levelId).toBe('level-2');
  });
});

describe('daily activity', () => {
  afterEach(() => vi.useRealTimers());

  it('counts checks and distinct designs by local day and workspace, including deleted sandboxes', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-01-01T18:25:00Z'));
    const { api, db, app } = makeApp();
    const other = mintWorkspace(app, db).api;
    const graph = { ...level1Solution(), notes: [] };
    const level = { ...graph, revealedHintCount: 0 };
    await api.put('/api/v1/levels/level-1/design').send(level).expect(200);
    const sandbox = await api
      .post('/api/v1/sandbox/designs')
      .send({ name: 'Draft', graph })
      .expect(201);
    const path = '/api/v1/sandbox/designs/' + sandbox.body.id;
    await api.post('/api/v1/levels/level-1/attempts').expect(200);
    graph.nodes[0]!.x = 100;
    vi.setSystemTime(new Date('2026-01-01T18:28:00Z'));
    await api.put(path).send(graph).expect(200);
    vi.setSystemTime(new Date('2026-01-01T18:31:00Z'));
    graph.nodes[0]!.x = 200;
    await api.put(path).send(graph).expect(200);
    await api.delete(path).expect(204);
    await api.post('/api/v1/levels/level-2/attempts').expect(200);
    await api.post('/api/v1/levels/level-2/attempts').expect(200);
    await other.post('/api/v1/sandbox/designs').send({ name: 'Other', graph }).expect(201);
    await other.post('/api/v1/levels/level-1/attempts').expect(200);

    const local = await api.get('/api/v1/progress?timeZone=Asia%2FKolkata').expect(200);
    expect(local.body.activity).toEqual([
      { date: '2026-01-01', designs: 2, checks: 1 },
      { date: '2026-01-02', designs: 1, checks: 2 },
    ]);
    const utc = await api.get('/api/v1/progress').expect(200);
    expect(utc.body.activity).toEqual([{ date: '2026-01-01', designs: 2, checks: 3 }]);
    vi.setSystemTime(new Date('2027-03-01T00:00:00Z'));
    expect((await api.get('/api/v1/progress')).body.activity).toEqual([]);
  });

  it('ignores empty creation, unchanged saves, hints, renames and rejected writes', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-01-01T10:00:00Z'));
    const { api } = makeApp();
    const graph = { ...level1Solution(), notes: [] };
    const levelPath = '/api/v1/levels/level-1/design';
    await api
      .put(levelPath)
      .send({ ...graph, revealedHintCount: 0 })
      .expect(200);
    const sandbox = await api
      .post('/api/v1/sandbox/designs')
      .send({ name: 'Draft', graph })
      .expect(201);
    vi.setSystemTime(new Date('2026-01-02T10:00:00Z'));
    await api.post('/api/v1/sandbox/designs').send({ name: 'Empty' }).expect(201);
    await api
      .put(levelPath)
      .send({ ...graph, revealedHintCount: 0 })
      .expect(200);
    await api
      .put(levelPath)
      .send({ ...graph, revealedHintCount: 1 })
      .expect(200);
    await api
      .put('/api/v1/sandbox/designs/' + sandbox.body.id)
      .send({ ...graph, name: 'New' })
      .expect(200);
    await api
      .put(levelPath)
      .send({ nodes: [], edges: [], notes: [], revealedHintCount: 0, baseUpdatedAt: 'stale' })
      .expect(409);

    const res = await api.get('/api/v1/progress').expect(200);
    expect(res.body.activity).toEqual([{ date: '2026-01-01', designs: 2, checks: 0 }]);
    await api.get('/api/v1/progress?timeZone=invalid').expect(400);
  });
});
