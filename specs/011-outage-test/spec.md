# Test an outage

As a learner building a diagram, I want to switch off components and see how a request reaches its destination so I can test redundancy without editing my design.

- With at least one connection, open **Test outage** beside **Trace flow** in any challenge or sandbox, including fullscreen.
- Choose a source and destination. Show one shortest directed route in hops. Start from a connected Client when possible and pick a distant reachable destination.
- Stop and restore individual components, combine failures and restore all. Show a surviving route or explain why there is none. Distinguish components cut off by the test from components that were already unreachable.
- Closing discards the experiment. Preserve the graph, selection, undo history, missions and score. Explain that a route tests connectivity only.
- In the Load balancing example, stop Server A and observe a path through Server B. Stop both and verify SQL Database is cut off. Restore all and verify the original path.
