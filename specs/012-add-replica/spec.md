# Add a connected replica

As a learner working on redundancy, I want to add a second instance of a component with the same incoming and outgoing routes so I can test failover without redrawing each connection.

- In challenges and sandbox, select one connected component and choose **Add replica**. Show how many connections will be copied and the extra hourly cost. Offer the same operation on right-click.
- Keep the original layout. Place the new instance beside the source, clear of components and notes. Give it a distinct name and select it. Preserve the component note and leave the clipboard alone.
- Hide the action when locked or when the selection contains multiple items, a sticky note, a group, an edge or an isolated component. Ordinary Duplicate stays unchanged.
- Undo and redo the entire change in one step. Save the result like any other edit. Keep scoring authoritative on the server.
- In level 2, build the required path with one Web Server. Add a replica, check the design, and verify that stopping one server still leaves a route to SQL Database.
