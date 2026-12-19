# AGENTS.md

Guidance for coding agents (Codex, Claude Code, etc.) working in this repository.

<!-- SPECKIT START -->
For additional context about technologies to be used, project structure,
shell commands, and other important information, read the current plan:
`specs/006-fix-canvas-controls/plan.md` (spec, research, data model,
contracts, and quickstart live alongside it in the same directory).
Prior features (implemented): `specs/001-system-design-playground/plan.md`,
`specs/002-ai-design-scoring/plan.md`, `specs/003-canvas-editing-shortcuts/plan.md`,
`specs/004-aws-component-icons/plan.md`, `specs/005-key-based-auth/plan.md`.
Governance: `.specify/memory/constitution.md` (Angular + Express stack is mandated).
<!-- SPECKIT END -->

## What this is

A gamified system-design practice app: drag infrastructure components onto a pan/zoom
canvas, wire directed edges, watch a live mission checklist, press **RUN** for a
rule-based five-dimension score (pass ≥ 90) that unlocks the next level. Also a free-form
sandbox and an optional LLM "AI review" of a design.

- `frontend/` — Angular 20 (standalone components, Signals, OnPush), `@foblex/flow` canvas, Angular CDK dialogs/overlays.
- `backend/` — Express 5 + `better-sqlite3` + `zod`, ESM TypeScript (imports use `.js` suffixes).
- `specs/NNN-*/` — Spec Kit feature docs (spec, plan, research, data-model, contracts, tasks). Work follows the Spec Kit flow (specify → plan → tasks → implement); the constitution fixes the stack to Angular + Express — do not introduce other frameworks, and justify any new dependency in the plan.

## Commands

Node 22 (`.nvmrc`; Volta pins 22.18.0). Root scripts delegate into both packages:

```bash
npm test             # backend vitest, then frontend ng test
npm run lint         # eslint in both
npm run build        # ng build, then backend tsc
npm run start:prod   # serves API + built SPA on :3000
```

Dev (two terminals):

```bash
cd backend  && npm run dev   # tsx watch on :3000; needs backend/.env to exist (--env-file), may be empty
cd frontend && npm start     # ng serve on :8000 (README's :4200 is stale); proxies /api → :3000
```

Single tests:

```bash
cd backend  && npx vitest run tests/scoring/flow.rule.test.ts      # or: npx vitest run -t "name"
cd frontend && npx ng test --no-watch --include src/app/features/playground/state/playground.store.spec.ts
```

Frontend tests must go through `ng test` (Angular `@angular/build:unit-test` builder with
the Vitest runner); running `npx vitest` directly in `frontend/` fails (no TestBed init).
Backend tests live in `backend/tests/**` (not co-located); frontend specs are co-located `*.spec.ts`.

Formatting: Prettier, 100 cols, single quotes.

Deploy (`deploy.sh`): `git pull`, build both, `pm2 reload sd-playground` using `sd-deployment.config.cjs`.

## Architecture

### Backend request path

`server.ts` → `createApp()` in `app.ts` (factory with no `listen`, so tests import it).
`createApp` loads content, opens the DB, builds the AI review service and rate limiters,
and threads them as an `AppDeps` object (`deps.ts`) into route factories under
`/api/v1` (`routes/index.ts`). Tests call `createApp({ db, aiConfig, aiClient })` to
inject an in-memory DB and a stubbed LLM client; see `backend/tests/helpers.ts`
(`authedApi` attaches the access key to every supertest request).

Errors use a JSON envelope `{ error: { code, message } }` (`http/http-error.ts`); unmatched
`/api` routes return that envelope, not HTML. In production the same server serves the
built SPA (`frontend/dist/frontend/browser`, override with `CLIENT_DIR`) with a
history-API fallback.

### Auth / workspaces (feature 005)

No accounts. A client creates an access key (`POST /auth/keys`), stores it in
`localStorage` (`sdp.accessKey`, via `KeyService`), and sends it as `X-Access-Key`
(`key.interceptor.ts`). `auth.middleware.ts` hashes it, resolves a workspace, and puts
`workspaceId` on `res.locals`. **Every user-data table is scoped by `workspace_id`** —
new repos/queries must filter by it. Failed validations and key creation are per-IP rate
limited. Frontend routes are gated by `keyGuard` / `noKeyGuard` (`/welcome`).

### Persistence

`db/database.ts` creates the schema idempotently and stamps `PRAGMA user_version` (v2).
Migrations are drop-and-recreate (dev data is disposable). DB file is
`backend/data/app.db`; `DB_PATH=:memory:` for isolation. Repos are bundled in a `DbContext`.
Design writes use stale-write detection (frontend `core/stale-write.ts` + conflict dialog).

### Content (read-only seeds)

`backend/content/{components.json,acts.json,levels/level-N.json}` are validated by zod in
`content.service.ts` at boot and fail fast with file/field. Level `order` must be globally
unique and contiguous from 1 (it defines the unlock chain). Schema reference:
`backend/src/models/index.ts` and the README "Content authoring" section. Component `icon`
keys must resolve in the frontend icon registries (`tests/content/icon-ids.test.ts` checks this).

### Scoring

`services/scoring/index.ts` runs five pure rules (missions .30, flow .20, topology .20,
efficiency .15, resilience .15; `PASS_THRESHOLD = 90`) over a resolved graph (`graph.ts`).
Rules are declarative per level (`topologyRules`, `resilienceRules`, `missions`).

**Mission semantics live in exactly two places that must stay identical**:
`backend/src/services/mission.service.ts` and
`frontend/src/app/features/playground/state/mission-check.ts`. Change both and both test suites.

### AI review (feature 002)

`services/ai/` — DeepSeek client, prompt builder, design hash (caches reviews per design
content). Disabled (not an error) when `DEEPSEEK_API_KEY` is unset; other env:
`DEEPSEEK_MODEL`, `DEEPSEEK_DEEP_MODEL`, `DEEPSEEK_BASE_URL`, `DEEPSEEK_REASONING_EFFORT`,
`DEEPSEEK_TIMEOUT_MS` (`config/ai.config.ts`). Tests must inject a stub client, never hit the live API.

### Frontend canvas

All routes are lazy `loadComponent` (constitution requires route-level code splitting).
The playground and sandbox pages share the canvas under `features/playground/`.
`PlaygroundStore` (component-scoped `@Injectable`, Signals) **owns the graph**; Foblex Flow
only renders it. Committed mutations go through `commit()`, which snapshots for undo/redo
(max 100, drags/nudges coalesced). Live mission state is a `computed` over the store.
Autosave, clipboard, tidy (dagre layout), and alignment guides are separate modules beside it.

Canvas gotchas:
- Foblex's default theme frames every `.f-node`; app overrides at the bottom of
  `frontend/src/styles.scss` must use both `f-flow .f-node, .f-flow .f-node` selectors.
- Drag-to-connect depends on `<f-connection-for-create />` in `canvas.component.html`.
- Dialogs must render inside fullscreen mode (CDK `FullscreenOverlayContainer`, feature 006).

AWS component icons in `shared/component-icon.registry.ts` are generated by
`frontend/tools/generate-component-icons.mjs` (deterministic; regenerate, don't hand-edit the `AWS_ICONS` block).
