# Implementation plan

A single-node Duplicate currently includes only connections internal to the selection. Keep that behavior. Derive a replica preview from the selected node, its incident edges and catalog entry in PlaygroundStore. In one commit, append a uniquely named node and fresh directed edges that substitute the new ID for the original endpoint. Use the existing history, autosave and canvas selection paths.

Find a free position along the axis perpendicular to request flow using measured item sizes. Fit the view if needed. Use the shared canvas and context menu, and point learners to the action when the live guide detects a missing second instance.

## Constitution check

- I. A hands-on edit lets learners test their own redundant path using Test outage.
- II. Navigation is unchanged. From a connected diagram, select a component and choose Add replica. Show immediate feedback and keep Undo available.
- III. Angular signals and TypeScript with existing dependencies. No new framework, storage or API.
- IV. Both lazy routes use the same store and canvas. Keep placement independent from graph mutations.
- V. Scan edges only for eligible selections. Measure geometry on invocation, outside drag handling. Verify desktop and touch layouts in the browser.
