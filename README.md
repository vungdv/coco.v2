# Introduction
This is a redesign of https://github.com/vungdv/coco
It should focus on front-end app only.

Except for: 
- Supabase data model & migration which will be keep as is.

# Goals
Make the code understandable by follow pure standard and technical stack like html, javascript, ... WHY? framework might bring convenient however it also introduces new syntaxs which lead to learning curve.

- Extract specs that use https://specs.md/simple-flow/overview
- Redesign use web component 

# Approaches
Both approaches follow [AGENTS.md](AGENTS.md) (the constitution). They differ only in **what sits between the source and the browser**.

## Starting point (coco/web)
- Vue 3 + Vite + TS: about 1,100 lines of UI. About 2,400 lines of logic and tests in `lib/`, none of which imports Vue except `i18n/index.ts`.
- Specs are versions (`spec.md` … `v4`), each changing the last, so no single file describes the app today.
- Rules to keep: 150 KB gzipped JS (M5), mobile-first (M1–M13), Vietnamese/English.

## Step 0: extract the specs (both approaches)
One Simple Flow spec per feature (each feature is one **bounded context**), describing the app as it works today:
```
docs/specs/
└── {feature-name}/        app-shell · auth · orders · row-commands · order-notes · walk-in · voice-commands
    ├── 1.requirements.md  # What to build (EARS)
    ├── 2.design.md        # How to build it
    └── 3.tasks.md         # Step-by-step plan
```
- Merge every spec version into `1.requirements.md`. Each acceptance criterion becomes a Given/When/Then test (P3.2).
- In `2.design.md`, the context's **published contracts** are the Supabase RPCs and tables it uses (unchanged) plus the DOM events it sends.
- In `3.tasks.md`, each task is **one vertical slice**: component → store → domain → client → existing RPC, with nothing stubbed (P2.1).
- Install with `npx specsmd@latest install` → **Simple**, then run `/specsmd-agent` one context at a time.

## Same in both: the architecture
```
src/
├── shared/   config · telemetry · http (timeout + retry) · i18n
└── orders/   domain/ (pure logic from lib/) · client/ (Supabase) · store.js · ui/ (custom elements)
    …one folder like this per context
```
- **Dependencies go one way:** `ui → store → domain`, and `client` implements what `store` needs. A context never imports another context's files; contexts talk only through Supabase RPCs and DOM events (P2.2).
- **Components:** `class OrderRow extends HTMLElement`, a `<template>` cloned with `cloneNode`, data set with `textContent` (no `innerHTML`, so no XSS). Light DOM + one `styles.css`; `<dialog>` and `<form>` for sheets.
- **State:** each store is an `EventTarget` that dispatches `change`. Components subscribe in `connectedCallback` and unsubscribe in `disconnectedCallback`.
- **Resilience (P1.2):** `AbortSignal.timeout(10_000)` + exponential backoff with jitter, in `shared/http` only.
- **Observability (P3.1):** every Supabase call carries a W3C `traceparent` header (through supabase-js's `global.fetch` option). Logs are JSON with `trace_id`, and `shared/telemetry` counts calls, latency and errors. Sending this data out over OTLP is a **future component**: Grafana Cloud as a separate provider, plugged into `shared/telemetry` without changing any context.
- **Tests (P3.2):** named Given/When/Then, grouped as main scenario → edge cases → errors → resilience. Domain tests run in Node; UI tests run in a real browser with Playwright, against the same Supabase contracts.

---

## Approach A: No build, plain JavaScript
The browser runs the repo's files exactly as written.
- **Code:** `.js` ES modules with JSDoc types. `supabase-js` is copied into `vendor/` and loaded with an import map.
- **Config (12-factor):** CI writes `config.json` from environment variables at deploy, and the app `fetch`es it at startup.
- **Tests:** `node --test` for domain code (converted from Vitest) and Playwright for UI.
- **Telemetry (later):** the Grafana Cloud exporter will be OTLP/HTTP JSON sent with plain `fetch`, because the OpenTelemetry SDK is built for bundlers.
- **Pros:** no syntax to learn and no toolchain. Fully walkable (P1.3): what you read is what runs.
- **Cons:** `lib/` and its tests are converted from TS once. Types are checked only with `tsc --checkJs`. A service worker handles caching (M6), which the PWA needs anyway.

## Approach B: Standard code, thin build
The same `src/` tree, written in TypeScript and bundled by Vite.
- **Code:** TypeScript with type annotations only (`erasableSyntaxOnly`: no enums or decorators).
- **Config:** `import.meta.env`, injected at build time (Vite-specific).
- **Tests:** `lib/` tests are reused as is with Vitest, plus Playwright for UI.
- **Telemetry (later):** the Grafana Cloud exporter can use the official OpenTelemetry web SDK, but it will use part of the 150 KB budget.
- **Pros:** no conversion work. Types are enforced on every build. Hashed files make caching simple.
- **Cons:** TS, Vite and the `import.meta.env` syntax are extras to learn. The browser runs a bundle, which is less walkable.

---

## Comparison
| | A: No build | B: Thin build |
|---|---|---|
| Extras to learn beyond HTML/CSS/JS | None | TS, Vite |
| Walkable architecture (P1.3) | Source = runtime | Through source maps |
| Config (12-factor) | Runtime `config.json` | Build-time env |
| Type safety | Optional (JSDoc) | Enforced |
| Reuse of `lib/` tests | Convert once | As is |
| Tools to maintain | Playwright | Vite, TS, Vitest, Playwright |

**Recommendation: A (no build).** It meets both the goal and the constitution most directly. Its main cost, converting `lib/`, happens only once. Since the `src/` tree is the same in both, moving to B later adds tools, not rewrites.

**Plan:** see [PLAN.md](PLAN.md).

## Local development

Local development and CI use [Supabase Local](https://supabase.com/docs/guides/local-development/cli/getting-started), never a real Supabase project. Needs Docker.

```sh
npm ci                   # the test harness, including the Supabase CLI (pinned)
npm run supabase:start   # coco's supabase/ at a pinned commit → .coco/, start it, create the test users,
                         # write .env.supabase-local, spikes/a-native/config.json and spikes/b-vite/.env.development.local
npm run test:e2e         # both spikes, Chromium and WebKit, against Supabase Local
npm run supabase:stop    # stops the stack (shared with a local coco checkout: same project_id)
```

Test users: `chef@example.test` (staff) and `guest@example.test` (no role), password in `.env.supabase-local`.

**Suggested order:** `app-shell` (config, telemetry, http) → `auth` → `orders` → `row-commands` → `order-notes` → `walk-in` → `voice-commands`. Later: the Grafana Cloud exporter.
