# System Design Playground

Build a system diagram and trace requests through it one hop at a time. A private
access key saves work without email or a password. All 57 challenges are open.
The sandbox includes editable examples for load balancing, cache-aside reads
and background jobs.

**Check design** scores the saved diagram locally on the server. The score reflects
required mission coverage, reachability, routing, cost, latency and resilience.
Passing requires all mandatory missions, connected components, valid routing
and redundancy, and at least 90 points. Bonus missions are optional.
Cost and latency are teaching estimates. The trace follows graph edges and
groups branches by hop count.

- **Frontend**: Angular 20 (standalone components, Signals), `@foblex/flow` canvas
- **Backend**: Express 5 + `better-sqlite3` + `zod`, deterministic scoring rule engine
- **Content**: JSON seeds (components, acts, levels) validated at startup
- **State**: SQLite (`backend/data/app.db`) for designs, attempts, and progress

Design docs live under [`specs/001-system-design-playground/`](specs/001-system-design-playground/)
(spec, plan, data model, API contract, quickstart).

## Canvas and progress

- Add a sticky note and start typing. Double-click to edit it later. The note button on a component opens its own editor.
- Shift-click items and choose **Group** or press **Ctrl+G**. On touch screens, select one item, tap **Group**, then tap its partner. **Tidy** and drag preserve the spacing within the group. Use **Ctrl+Shift+G** to ungroup.
- **Ctrl+S** commits the active editor and sends the current design to the server immediately. Use **Cmd** for these shortcuts on macOS. Conflicts still prompt you to reload or overwrite.
- **Daily activity** on Home shows 53 weeks in your local time zone. Select a square to see the number of distinct designs edited and checks run that day. Past checks appear immediately. Edit tracking starts with this release.

## Prerequisites

- Node.js 22 (LTS) + npm
- No database setup — the SQLite file is created on first backend start

## Development (two terminals)

```bash
# Terminal 1 — Express API on :3000 (seeds + validates content JSON on boot)
cd backend && npm install && touch .env && npm run dev

# Terminal 2 — Angular dev server on :8000 (proxies /api → :3000)
cd frontend && npm install && npm start
```

Open http://localhost:8000.

## Optional AI review

Set `DEEPSEEK_API_KEY` in `backend/.env` to enable feedback. Keep this file
private. The app works without a provider key. When requested, the server sends
the challenge, a summary of the graph, labels and component notes to DeepSeek.
Keep secrets out of your designs. Layout and sticky notes are omitted.

Flash explains one concrete change. Deep review adds a trade-off and a test.
Both default to `deepseek-flash`. Flash disables thinking and Deep defaults to
low reasoning effort. Override with `DEEPSEEK_MODEL`, `DEEPSEEK_DEEP_MODEL`
and `DEEPSEEK_REASONING_EFFORT` if needed. Reviews are cached separately
per workspace, challenge, diagram and review configuration.

## Tests & lint

```bash
# From the repo root (delegates into both projects):
npm test          # backend: scoring/mission/API (vitest + supertest); frontend: store + component smoke tests
npm run lint      # eslint in both projects

# Or per project:
cd backend  && npm run lint && npm test
cd frontend && npm run lint && npm test
```

## Recorded browser walkthrough

After building, run the following from the repository root with Node 22.
The script starts a temporary local server with an in-memory database and
creates new keys for desktop and touch walkthroughs. It checks navigation,
filters, wiring, scoring, request tracing, sandbox examples and saved state.

```bash
npm install --prefix /tmp/playground-browser playwright
/tmp/playground-browser/node_modules/.bin/playwright install chromium
NODE_PATH=/tmp/playground-browser/node_modules RECORD=1 WALKTHROUGH_DIR=/tmp/playground-recording node scripts/walkthrough.mjs
```

To include two billable model reviews and a cache hit, also set
`REVIEW_LIVE=1` and supply `DEEPSEEK_API_KEY` in the process environment.
Leave both out for the standard offline checks.

## Production build & run

```bash
npm run build       # builds the Angular SPA, then compiles the backend (tsc)
npm run start:prod  # NODE_ENV=production; serves the API + built SPA on :3000
```

Open http://localhost:3000. In production the backend serves
`frontend/dist/frontend/browser` statically with a history-API fallback to
`index.html` for non-`/api` routes. Override the static directory with `CLIENT_DIR` and
the port with `PORT` if needed.

## Content authoring — adding a level

Content is plain JSON under `backend/content/`, validated by `zod` at startup
(`content.service.ts` fails fast and names the offending file/field). Shapes are defined
in [`backend/src/models/index.ts`](backend/src/models/index.ts) and documented in
[`specs/001-system-design-playground/data-model.md`](specs/001-system-design-playground/data-model.md).

**To add a level**, create `backend/content/levels/level-N.json` with:

| Field | Notes |
|---|---|
| `id` | e.g. `"level-13"` (unique) |
| `actId` | must reference an act in `acts.json` |
| `order` | **global 1-based; must stay unique and contiguous from 1** — used for navigation |
| `title`, `summary`, `narrative` | card title, one-line summary, and markdown story |
| `difficulty` | `easy` \| `medium` \| `hard` \| `expert` \| `legendary` |
| `objectives` | learning-objective chips (strings) |
| `specs` | `functional`, `nonFunctional`, `constraints`, `capacity` (string lists), `budgetPerHr` (number, Efficiency cap), optional `latencyTargetMs`, `tradeoff`, optional `bonus` |
| `missions` | ≥ 1 non-bonus mission (see kinds below) |
| `topologyRules`, `resilienceRules` | declarative scoring rules (see kinds below) |
| `recommendedComponentIds` | must all exist in `components.json` |
| `hints` | ordered strings, all free to reveal |

**Mission kinds** (checked identically by the live checklist and the Missions score):

- `{ "kind": "add", "componentId": "cdn", "label": "Add a CDN", "bonus"?: true }`
  — satisfied when ≥ 1 node of that component type is on the canvas.
- `{ "kind": "connect", "fromComponentId": "client", "toComponentId": "cdn", "label": "Route the client through the CDN" }`
  — satisfied when an edge runs from a `from`-type node to a `to`-type node (matched by
  component **type**, so renamed nodes still count). Add `"bonus": true` to make a
  mission optional.

**Topology rule kinds** (start at 100, deduct per violation):

- `{ "kind": "forbidden-edge", "fromComponentId": "...", "toComponentId": "...", "message": "..." }`
- `{ "kind": "required-between", "viaComponentId": "...", "fromComponentId": "...", "toComponentId": "...", "message": "..." }`

**Resilience rule kinds**:

- `{ "kind": "no-spof", "componentId": "...", "message": "..." }` — requires two reachable instances with the required incoming and outgoing connections.
- `{ "kind": "requires-companion", "componentId": "...", "companionComponentId": "...", "message": "..." }`
  — e.g. a message queue that needs a connected dead-letter queue.

**To add a component**, append to `backend/content/components.json`: `id` (kebab-case),
`name`, `tech` label, `category` (`user`/`networking`/`compute`/`storage`/`caching`/
`messaging`/`services`), `description`, non-negative `costPerHr` and `latencyMs`, and an
`icon` key resolved by the frontend icon registry.

Restart the backend after editing content; validation errors print the exact file and
field to fix.
