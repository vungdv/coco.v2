# App Shell Design Document

## Overview

The shell is plain HTML, CSS and JavaScript with Custom Elements (Web Components). It has no UI framework. It owns the shared services every feature uses: **config**, the **backend** facade (Supabase or demo), **http** (timeout + retry), **telemetry**, **i18n** and **toast**. The page is one custom element, `<bpb-app>`, that shows the screen for the session state and places the feature elements.

This design is the same for both spikes. Only the code that sits between the source and the browser differs (see README: A = no build, B = TypeScript + Vite). Spike B gets its Config from `import.meta.env` at build time; spike A fetches `config.json` at start.

## Architecture

```mermaid
graph TD
  index[index.html] --> app["&lt;bpb-app&gt;"]
  app --> auth["auth: &lt;bpb-login-form&gt;, &lt;bpb-set-password-form&gt;"]
  app --> orders["orders: &lt;bpb-orders-view&gt;"]
  app --> rows["row-commands: &lt;bpb-row-commands&gt;"]
  app --> lang["&lt;bpb-lang-switch&gt;"]
  app --> toast["&lt;bpb-toast&gt;"]
  subgraph shared
    config --> backend
    backend --> http
    http --> telemetry
    i18n
    dom
  end
  auth --> backend
  orders --> backend
  rows --> backend
  backend -->|supabase-js, lazy| Supabase[(Supabase)]
  backend -->|localStorage| Demo[(Demo DB)]
```

**Folder layout (both spikes):**

```
src/
├── main.js                 start: load config, pick backend, define elements
├── shared/                 config · backend/ · http · telemetry · i18n/ · dom · events · date
├── app-shell/ui/           bpb-app · bpb-lang-switch · bpb-toast
├── auth/                   store · ui/
├── orders/                 domain/ · store · ui/
└── row-commands/           domain/ · store · ui/
```

**Key architectural principles:**

- **Dependencies go one way:** `ui → store → domain`, and `store → shared/backend`. A feature never imports another feature's files (AGENTS.md P2.2).
- **Features talk only through published contracts:** the Backend contracts (PostgREST select on `orders`, the RPCs, Realtime changes) and DOM events on `window` (`bpb:*`, see below).
- **Stores are `EventTarget`s:** each dispatches `change`; elements subscribe in `connectedCallback` and unsubscribe in `disconnectedCallback`.
- **Markup comes from `<template>` + `textContent`:** data is never put into `innerHTML`, so there is no XSS.
- **Demo mode implements the same contracts** as Supabase, so features cannot tell them apart (AGENTS.md P1.3 Testing Alignment).

## Components and Interfaces

### config

- `loadConfig(): Promise<Config>`. A: `fetch('config.json')` (404 or empty values → demo). B: reads `import.meta.env.VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
- `?demo` in `location.search` forces demo.

### backend (facade)

```typescript
interface Backend {
  mode: 'supabase' | 'demo';
  /** GET /rest/v1/orders?select=…&delivery_date=eq.{date}&deleted_at=is.null&order=created_at&limit=500 */
  listOrders(date: string): Promise<RawOrder[]>;
  /** POST /rest/v1/rpc/{name}. Names: set_delivered, apply_order_command, add_order. */
  rpc<T>(name: string, params: Record<string, unknown>): Promise<T>;
  /** Realtime postgres_changes on `orders` for one delivery_date. Joins only once a session exists. */
  onOrdersChange(date: string, onChange: () => void): () => void;
  /** One cheap read used by the health check. */
  ping(): Promise<boolean>;
  auth: AuthPort; // see specs/auth/design.md
}
```

- `supabase.js` wraps supabase-js, which is **imported lazily** (`import()`) only in Supabase mode. Its `global.fetch` is the http module's `fetch`, so every request gets a timeout, a `traceparent` header and telemetry.
- `demo.js` keeps a seeded DB in `localStorage` (same seed as coco, re-seeded when the day changes so the sample orders are always today's). Other tabs of the same app are told through the `storage` event. It applies `set_delivered`, `apply_order_command` and `add_order` with the same maths as `place_order_line`, and notifies `onOrdersChange` listeners after each write, as Realtime would.

### http

- `fetchWithTimeout(input, init)`: `AbortSignal.any([init.signal, AbortSignal.timeout(10_000)])`, adds `traceparent`, records telemetry.
- `retry(fn, { tries = 3, baseMs = 400 })`: exponential backoff with jitter.
- `withTimeout(promise, ms = 10_000)`: for calls that don't go through `fetch` (supabase-js builders).

### telemetry

- `newTraceparent(): { header, traceId, spanId }` (`crypto.getRandomValues`).
- `log(level, msg, fields)` → `console[level](JSON.stringify({ ts, level, msg, trace_id, span_id, ...fields }))`.
- `record(op, ms, ok)` → in-memory counters `{ calls, errors, totalMs, maxMs }` per op. `snapshot()` returns them. An exporter can subscribe later (Grafana Cloud, OTLP/HTTP).

### i18n

- `locale` store (`EventTarget`, `change`), `t(key, params)`, `setLocale(l)`, `detectLocale(saved, preferred)`, `intlTag`.
- Catalogues are the coco catalogues (`en`, `vi`), unchanged.

### dom

- `html(templateId | string)`: clones a `<template>`.
- `renderList(parent, items, keyOf, create, update)`: keyed list update that moves existing nodes instead of recreating them, so per-row state (an open tray, focus) survives a refresh.

### events (published DOM contracts)

| Event (on `window`) | detail | Sent by | Used by |
|---|---|---|---|
| `bpb:toast` | `{ key }` | any feature | `<bpb-toast>` |
| `bpb:order-changed` | `{ orderId }` | row-commands (and later walk-in, notes) | orders: highlight + scroll |
| `bpb:date-changed` | `{ date }` | orders | row-commands: close tray |

### `<bpb-app>`

- Renders by session state: loading → text, `signedout` → `<bpb-login-form>`, `setpassword` → `<bpb-set-password-form>`, `denied` → message + Sign out, `ok` → `<bpb-orders-view>` + `<bpb-row-commands>`.
- Footer: connection status (signed in only), `<bpb-lang-switch>`, Sign out (signed in only). `#/health` line.

## Data Models

```typescript
interface Config { supabaseUrl?: string; supabaseAnonKey?: string } // empty → demo
type Locale = 'en' | 'vi';
interface OpStats { calls: number; errors: number; totalMs: number; maxMs: number }
```

**Storage:** `localStorage` key `bpb:locale` is shared, so a phone that used coco keeps its language. The orders cache (`bpb:orders:{date}`) and the demo DB are prefixed with the page path (`bpb:{pathname}:…`). coco, A and B share the origin `vungdv.github.io`, and without the prefix demo mode could show real orders cached by coco.

## Error Handling

| Error | Condition | Recovery |
|---|---|---|
| Config missing | `config.json` 404, or empty values | Demo mode |
| Timeout | No answer after 10 s | Abort, count as error, let the feature retry or show its error |
| Backend down | Health read fails | Footer "Server unreachable"; `#/health` "Supabase unreachable" |
| Storage full / blocked | `localStorage` throws | Ignore: caching is best effort |

## Testing Strategy

### Unit tests (Given/When/Then names)

- `i18n`: detectLocale order; every `vi` key exists; `{param}` filling.
- `http`: retry count, backoff grows, gives the last error; timeout aborts.
- `telemetry`: `traceparent` format; counters.
- `date`: today in Vietnam at 00:30 local (S5), addDays, formatting.

### End-to-end (Playwright, shared by both spikes)

- Demo banner; `#/health`; language switch re-renders and persists; `<html lang>`; no horizontal scroll at 360–1280 px; JS budget; every Backend request carries `traceparent` (against a mocked Supabase).

### Test organisation

- Spike A: `node --test` for unit tests. Spike B: Vitest. Shared: `e2e/*.spec.js` with Playwright projects `a` and `b`.
