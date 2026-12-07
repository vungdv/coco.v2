# Spike A: no build

Plain ES modules with JSDoc types. The browser runs these files as they are. There is no bundler, no transpiler and no `node_modules`.
Live: https://vungdv.github.io/coco.v2/a/

## Run

```sh
npx serve .              # or any static server; config.json is written by `npm run supabase:start` at the root
npm test                 # node --test: 59 unit tests (Given/When/Then)
npm run typecheck        # tsc --checkJs over the JSDoc (TypeScript fetched by npx)
sh scripts/vendor-supabase.sh   # re-bundle vendor/supabase.js (supabase-js 2.119.2), only when upgrading it
```

Config is read when the page loads, from `config.json`: `{ "supabaseUrl": "…", "supabaseAnonKey": "…" }`. Empty values: the page says it is not configured. `"voice": "1"` turns voice commands on. Locally it points at Supabase Local; the Pages workflow writes the deployed one from repository variables.

## Layout

One folder per bounded context, and dependencies point one way: `ui → store → domain`.

```
index.html            import map (@supabase/supabase-js → vendor/supabase.js), <bpb-app>
src/main.js           email-link check → loadConfig → createBackend → <bpb-app>.start
src/shared/           config, backend facade (Supabase), http (timeout, retry, traceparent), telemetry, i18n, date, dom
src/app-shell/ui/     bpb-app, bpb-lang-switch, bpb-toast
src/auth/             session store + login / set-password forms
src/orders/           domain, store, date bar, table, view
src/row-commands/     domain, row tracker, store, row-commands controller, edit sheet, result bar
src/forecast/         domain (estimate, advice, chart series, review), store, <bpb-forecast> panel
test/                 node --test
```

## Status (spike scope)

| Spec | State |
|---|---|
| app-shell | done: Supabase facade, i18n, toast, health line, telemetry |
| auth | done: sign-in, invite/recovery set-password, staff-only access |
| orders | done: list, sort, counts, tick/untick, dates, Realtime refresh, offline cache |
| row-commands | done: slide or keyboard, Edit / Cancel / Delete, two-tap confirm, result bar, exactly-once retries |
| forecast | done: today's Estimate, prepared portions and advice, the day as a chart, the review of a past day |
| voice-commands, walk-in, order-notes | out of spike scope (specs written) |

The shared e2e suite (`/e2e`) runs against this app and B on Chromium and WebKit.
