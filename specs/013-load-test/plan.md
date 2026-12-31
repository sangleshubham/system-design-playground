# Implementation plan

Add a native dialog to the shared Angular canvas. Route choice, traffic, simulated instances and cache hit rate are local signals. Share endpoint names and shortest-path traversal with Test outage. Keep the model pure and compute path membership only when endpoints change.

Split incoming requests evenly at forks along shortest directed routes to the selected destination. Combine traffic at joins before applying the next capacity limit. Model 20 simultaneous requests per instance with service times from the catalog. Excess requests drop immediately. Cache hits complete locally. Carry average elapsed service time weighted by successful traffic. Sum cost over the entire design and include temporary instances. Explain these assumptions in the UI.

## Constitution check

- I. Users change traffic and capacity and observe consequences on their own graph.
- II. Home → Sandbox → Load balancing → Load test opens a working exercise. Changes update locally.
- III. Existing Angular, TypeScript and browser APIs only. No changes to the server or persistent data.
- IV. One tool shared by both lazy editor routes. Keep the simulation independent of Angular and scoring.
- V. Breadth-first traversal and propagation take linear time in nodes and edges, with no per-request loops. Test touch, desktop, themes, fullscreen, short screens and keyboard isolation.
