# Spike B: Vite + TypeScript

The same app as A, written in TypeScript that uses only erasable syntax (`erasableSyntaxOnly`) and bundled by Vite.
Live: https://vungdv.github.io/coco.v2/b/

## Run

```sh
npm ci
npm run dev              # Vite dev server; reads .env.development.local (dev only, never `vite build`), written by `npm run supabase:start` at the root
npm test                 # Vitest: 59 unit tests (Given/When/Then)
npm run build            # tsc --noEmit && vite build → dist/
```

Config is fixed at build time from the environment: `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Empty values: the page says it is not configured. `VITE_VOICE=1` turns voice commands on. `VITE_BASE` sets the public path (default `/coco.v2/b/`). supabase-js is a lazily imported chunk, so an unconfigured page never downloads it.

## Layout

The layout is the same as A (`src/shared`, `src/app-shell`, `src/auth`, `src/orders`, `src/row-commands`, `src/forecast`). Each `.js` + JSDoc file is a `.ts` file here. Private members use `private` rather than `#`, and the tests in `test/` are typed too.

## Status (spike scope)

The status matches A: app-shell, auth, orders, row-commands and forecast are done. voice-commands, walk-in and order-notes are out of spike scope.
The shared e2e suite (`/e2e`) runs against this app and A on Chromium and WebKit. It also builds a second copy (`dist-local`, never deployed) that points at Supabase Local.
