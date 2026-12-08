# Plan: extract specs, then spike both approaches

**Outcome:** both approaches from [README.md](README.md) run side by side at
- https://vungdv.github.io/coco.v2/a/: Approach A (no build)
- https://vungdv.github.io/coco.v2/b/: Approach B (thin build)
- https://vungdv.github.io/coco.v2/: a landing page linking both, plus the scorecard

Then we pick one based on measured results, not opinions.

---

## Phase 1: Extract the specs
Goal: `docs/specs/` describes coco as it works today, with no reference to a framework. It uses the Simple Flow layout, one folder per feature (each feature is one bounded context):

```
docs/specs/
└── {feature-name}/        app-shell · auth · orders · row-commands · order-notes · walk-in · voice-commands
    ├── 1.requirements.md  # What to build
    ├── 2.design.md        # How to build it
    └── 3.tasks.md         # Step-by-step plan
```

1. Install with `npx specsmd@latest install` → choose **Simple**. This adds `.specsmd/` and `/specsmd-agent`.
2. Keep a read-only copy of coco outside this repo, pinned to one commit. Each `1.requirements.md` cites that commit.
3. Run `/specsmd-agent Create <feature-name> spec` once per feature, in this order:
   `app-shell` → `auth` → `orders` → `row-commands` → `order-notes` → `walk-in` → `voice-commands`
4. Each feature goes through three gates, and you approve each one:
   - **1.requirements.md**: EARS criteria merged from `spec.md` … `v4`. Where the spec and the code disagree, the **code wins**, and the difference is noted.
   - **2.design.md**: describes the architecture both approaches share (from README): element tree, store, events, and published contracts (the Supabase RPCs and tables it uses, unchanged). Nothing that applies to only one approach goes here.
   - **3.tasks.md**: one vertical slice per task (P2.1), each linked to the requirements it covers. Tasks don't depend on either approach, and each spike tracks which tasks it has done in its own README.

**Done when:** all 7 feature folders have approved specs, and every requirement maps to at least one task.

---

## Phase 2: Shared harness (before any spike code)
Both spikes are measured with the same setup, so it is built first.

```
docs/specs/             Phase 1
spikes/a-native/        Approach A: index.html, src/, vendor/, config.json (written by CI)
spikes/b-vite/          Approach B: package.json, vite.config.ts (base /coco.v2/b/), src/
e2e/                    one Playwright suite, run against /a/ and /b/
site/index.html         landing page + scorecard
.github/workflows/pages.yml
```

- **E2E tests** come from the requirements (Given/When/Then, P3.2). They run with a `BASE_URL` setting, so the same tests run against both spikes.
- **No demo mode (decided 2026-12-04):** both spikes run only against a Supabase project; with no config they say they are not configured.
- **Testing (decided 2026-12-04): mock the Supabase client for unit tests; Supabase Local for integration tests.** Unit tests replace the `Backend` facade with a fake. The e2e suite runs the real supabase-js against [Supabase Local](https://supabase.com/docs/guides/local-development/cli/getting-started) with coco's `supabase/` folder at a pinned commit (`scripts/supabase-local.sh`). Local development and CI never use a real Supabase project; only the deployed site is configured from the repository variables.
- **The workflow** runs on push to `main`:
  1. Build A: copy the files and write `config.json` from repo variables.
  2. Build B: `npm ci`, `vitest`, `vite build`, size check.
  3. Start Supabase Local (Docker), then run the e2e tests against both builds on a local server.
  4. Upload one Pages artifact (`site/` + `a/` + `b/`) and deploy.
  - **No migrate job:** this repo never touches the database. Migrations stay in coco.
- **One-time setup:** in the coco.v2 repo settings, set Pages source to *GitHub Actions*, and add the repo variables `SUPABASE_URL` and `SUPABASE_ANON_KEY`.

**Done when:** a placeholder "hello" page from each spike is live at `/a/` and `/b/`, and CI is green.

---

## Phase 3: Build the two spikes
**Scope:** `app-shell`, `auth`, `orders`, and `row-commands`. These cover config and telemetry, sign-in with email links, the list with realtime updates and cache, and swipe gestures with sheets, which are the hardest parts to get right. `order-notes`, `walk-in` and `voice-commands` reuse the same patterns (plus the Speech API), so they wait until we have picked an approach.

- **Alternate by context:** build `orders` in A, then in B, and so on. This way, what we learn from one approach doesn't only help the approach built second.
- Each task is one PR that touches one spike. It passes the shared e2e tests for that task's requirements before merge.
- Log hours per task and per spike for the scorecard.

**Done when:** all 4 contexts pass the same e2e suite on both live URLs.

---

## Phase 4: Test for real and decide
1. **Real backend:** point both spikes at the Supabase project and sign in as staff on a phone (iOS Safari + Android Chrome). Run scenarios S30–S34 (slow 4G, offline, return to app, add to home screen, notch and toolbar).
2. **Scorecard**, published on the landing page. The full criteria, weights and decision rule are in [build-choice-criteria.md](docs/architecture/build-choice-criteria.md); the table below is the part measured first:

| Measure | How |
|---|---|
| Initial JS (gzipped) | size check in CI |
| LCP / INP / CLS | Lighthouse mobile in CI |
| E2E tests passing | shared suite |
| UI lines of code | `wc -l` per spike |
| Hours to build | task log |
| Readability | someone new traces one flow (tap delivered → RPC) and notes where they got stuck |
| Constitution | P2.3 self-check per PR: end-to-end? one context? contracts only? |

3. Record the decision in README. Delete the spike we didn't pick. Build the 3 remaining contexts in the chosen one.

---

## Decisions for you
1. **Supabase for real tests (Phase 4).** We recommend a separate free *staging* project with coco's migrations applied as is. The production project holds real kitchen orders, and the spikes would write to them. Either way, add `https://vungdv.github.io/coco.v2/*` to Supabase Auth's allowed redirect URLs so invite and recovery links work.
2. **Spike scope.** We recommend 4 contexts, not all 7.
3. **Branch.** The local branch is `master`, and Pages deploys from `main`. We recommend renaming the branch to `main` before the first commit.
