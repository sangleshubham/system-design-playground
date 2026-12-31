# Load test

As a learner I want to send a simulated traffic spike through my own diagram, find the overloaded component and try more capacity without committing an edit.

The [PractiseGrid demo](https://practisegrid.com/) pairs a traffic spike with instance counts and cost. [sysdojo](https://learnsystem.design/build/) tracks successful and failed requests on a user-built graph. Adapt these exercises to the shared challenge and sandbox canvas.

- Open Load test beside Trace flow and Test outage on any connected diagram. Start on a working route and allow switching endpoints.
- Adjust requests per second, try a spike, change instance counts and adjust the hit rate on routes with a cache or CDN. Show traffic served, drops, average service time, hourly design cost and per-component load immediately.
- Explain the largest source of dropped requests and show the change from the original setup at the same traffic. Let learners reset and close without changing the design, score, selection or history.
- In Sandbox → Load balancing, raise traffic from 500 to 1,500 requests/s. Both servers keep up but the database drops 500 requests/s. Try a second database instance. The model should serve all requests and show the extra hourly cost.
