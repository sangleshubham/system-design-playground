# Learning studio

A new visitor should be able to experience a load balancer before creating a key, pick an exercise, and start drawing in three clicks. A returning learner should resume, see the next unmet requirement, test changes and understand the consequence. Keep all existing routes, workspace isolation, 57 exercises and saved graphs.

1. Replace the gate with an interactive failover demonstration, private key handoff and exercise shortcuts. Use local DM Sans (OFL), the existing icon registry and Angular SVG for the moving network. No new runtime dependencies.
2. Group the curriculum by chapter, add search and progress filters and a focused resume view. Redesign shared canvas, responsive tools and contextual guide.
3. Make the check depend on actual coverage. Keep POST attempts and score fields. Show one actionable correction and expose detail on demand.
4. Keep the existing AI URLs and request bodies. Return review.payload with nextStep and why strings, plus tradeoff and test for deep review. Replace AI dimension scores. Use deepseek-flash with thinking disabled for quick feedback and low reasoning by default for deep. Scope cache by workspace, level, graph, prompt version and model settings. Read existing data without schema resets.
5. Test with Node 22, isolated SQLite, stubbed model tests, a manual live inference check and recorded headless desktop and mobile flows.
The frontend test compiler already requests Node types. Declare @types/node as a development dependency so a fresh install can run the tests.

POST /api/v1/sandbox/designs accepts an optional graph with nodes, edges and notes for the editable examples. The route validates it with the existing graph checks before creating the design. Omitting graph preserves blank design creation.
