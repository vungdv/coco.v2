# Spike B: Vite + TypeScript

The same app as A, written in TypeScript that uses only erasable syntax (`erasableSyntaxOnly`) and bundled by Vite.
Live: https://vungdv.github.io/coco.v2/b/ (add `?demo` to force demo mode).

## Run

```sh
npm ci
npm run dev              # Vite dev server
npm test                 # Vitest: 59 unit tests (Given/When/Then)
npm run build            # tsc --noEmit && vite build → dist/
```

Config is fixed at build time from the environment: `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. Empty values mean demo mode. `VITE_BASE` sets the public path (default `/coco.v2/b/`). supabase-js is a lazily imported chunk, so demo mode never downloads it.

## Layout

The layout is the same as A (`src/shared`, `src/app-shell`, `src/auth`, `src/orders`, `src/row-commands`). Each `.js` + JSDoc file is a `.ts` file here. Private members use `private` rather than `#`, and the tests in `test/` are typed too.

## Status (spike scope)

The status matches A: app-shell, auth, orders and row-commands are done. voice-commands, walk-in and order-notes are out of spike scope.
The shared e2e suite (`/e2e`) runs against this app and A on Chromium and WebKit. It also builds a second copy (`dist-mock`, never deployed) that points at the mocked Supabase.
