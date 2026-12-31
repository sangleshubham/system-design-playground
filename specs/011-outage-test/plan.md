# Implementation plan

Use the shared Angular canvas to launch a native modal like the design results. Read the current diagram, keep endpoint choices and outages local to that instance, and isolate keyboard events from editing shortcuts. Use breadth-first traversal in edge order to record the first predecessor of every reachable node. Compare the original graph with a traversal that skips offline nodes. Reconstruct a single path per traversal. Identify nodes by ID even when labels repeat.

## Constitution check

- I. Learners manipulate a live experiment based on their own diagram.
- II. Keep exercise navigation unchanged. Home → Sandbox → Load balancing → Test outage opens a working example, with immediate local feedback.
- III. Use Angular signals and TypeScript with existing dependencies. No backend or storage changes.
- IV. Share the dialog and graph logic across both lazy routes.
- V. Each traversal takes linear time in nodes and edges, outside drag handling. Verify desktop and phone layouts, light and dark themes, and keyboard access.
