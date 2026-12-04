# App shell: design

## Overview

The shell is plain HTML, CSS and JavaScript with Custom Elements (Web Components). It has no UI framework. It owns the shared services every feature uses: **config**, the **backend** facade (Supabase), **http** (timeout + retry), **telemetry**, **i18n** and **toast**. The page is one custom element, `<bpb-app>`, that shows the screen for the session state and places the feature elements.

This design is the same for both spikes. Only the code that sits between the source and the browser differs (ADR-0004: A = no build, B = TypeScript + Vite). Spike B gets its Config from `import.meta.env` at build time; spike A fetches `config.json` at start.

## Architecture (C4 component level)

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
```

**Folder layout (both spikes):**

```
src/
├── main.js                 start: load config, connect to Supabase (or say it is not configured), define elements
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
- **Features never see supabase-js:** they use the `Backend` facade only, so unit tests replace it with a fake at that one boundary (see Testing Strategy).

## Components and Interfaces

### config

- `loadConfig(): Promise<Config>`. A: `fetch('config.json')`. B: reads `import.meta.env.VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
- `hasBackend(config)`: both values present. Without them `main` calls `<bpb-app>.showNotConfigured()` and creates no backend (1.2).

### backend (facade)

```typescript
interface Backend {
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

- `supabase.js` wraps supabase-js, which is **imported lazily** (`import()`), so a page with no Config never downloads it. Its `global.fetch` is the http module's `fetch`, so every request gets a timeout, a `traceparent` header and telemetry.

### http

- `tracedFetch(input, init)`: `AbortSignal.any([init.signal, AbortSignal.timeout(TIMEOUT_MS)])`, adds `traceparent`, records telemetry. (`AbortSignal.any` is combined by hand where Safari lacks it.)
- `retry(fn, tries = RETRY_TRIES, baseMs = RETRY_BASE_MS)`: waits `baseMs × 2ⁿ` plus random jitter of up to half that delay before attempt n + 1. Each feature passes its own tries and base when it needs other values (see its Tuning Values).

### telemetry

- `newTrace(): { traceparent, traceId, spanId }` (`crypto.getRandomValues`). The header is W3C Trace Context `traceparent: 00-<32 hex trace id>-<16 hex span id>-01`.
- `log(level, msg, fields)` → `console[level](JSON.stringify({ ts, level, msg, trace_id, span_id, ...fields }))`: one JSON object per line (Q-MNT-1).
- `record(op, ms, ok)` → in-memory counters `{ calls, errors, totalMs, maxMs }` per op. `snapshot()` returns them. An exporter can subscribe later (Grafana Cloud, OTLP/HTTP).

### i18n

- `locale` store (`EventTarget`, `change`), `t(key, params)`, `setLocale(l)`, `detectLocale(saved, preferred)`, `intlTag`.
- Locales are `en` and `vi`; `setLocale` writes `<html lang>` (2.5) and saves the choice (2.4).
- Dates use `Intl.DateTimeFormat` with the tag `en-US` or `vi-VN` and `timeZone: 'Asia/Ho_Chi_Minh'` (2.6). Times use `hourCycle: 'h23'` and print as `HH:mm` (2.7).
- Catalogues are the coco catalogues (`en`, `vi`), unchanged. They hold the exact words of every message (see Messages).

### dom

- `html(templateId | string)`: clones a `<template>`.
- `renderList(parent, items, keyOf, create, update)`: keyed list update that moves existing nodes instead of recreating them, so per-row state (an open tray, focus) survives a refresh.

### events (published DOM contracts)

| Event (on `window`) | detail | Sent by | Used by |
|---|---|---|---|
| `bpb:toast` | `{ key }` | any feature | `<bpb-toast>` |
| `bpb:order-changed` | `{ orderId }` | row-commands, order-notes, walk-in, voice-commands | orders: highlight + scroll |
| `bpb:date-changed` | `{ date }` | orders | row-commands, order-notes, walk-in: close |
| `bpb:row-result` | `{ result }` | order-notes, walk-in | row-commands: result bar |
| `bpb:walk-in-name` | `{ heard, date }` | voice-commands (talk bar) | walk-in: open the dialog |

### `<bpb-app>`

- Renders by session state: loading → text, `signedout` → `<bpb-login-form>`, `setpassword` → `<bpb-set-password-form>`, `denied` → message + Sign out, `ok` → `<bpb-orders-view>` + `<bpb-row-commands>`.
- Footer: connection status (signed in only, from one `ping()` at start, 4.2), `<bpb-lang-switch>`, Sign out (signed in only).
- The health link (4.1) is the hash route `#/health`; it shows one `.health` line.

### `<bpb-toast>`

- Listens to `bpb:toast`, writes the text into a `role="status"` box (screen readers announce it, 5.1), and hides it after `TOAST_MS`. A new toast restarts the timer (5.3).

### Page and layout (`index.html`, `styles.css`)

- `<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">`, and the page padding adds `env(safe-area-inset-*)` on every side (Q-UX-1).
- `.page` and the talk bar use `max-width: var(--page-max)` and `margin: 0 auto` (Q-UX-1).
- Buttons, checkboxes and nav cells use `var(--target)` as their minimum size (Q-UX-2).
- Text inputs use a font size of at least 16 px, the size below which iOS Safari zooms on focus (Q-UX-1).

## Data Models

```typescript
interface Config { supabaseUrl?: string; supabaseAnonKey?: string; voice?: string } // URL or key empty → not configured
type Locale = 'en' | 'vi';
interface OpStats { calls: number; errors: number; totalMs: number; maxMs: number }
```

## Contracts

**Backend (unchanged, owned by coco):** see the `Backend` interface above. Each feature's design lists the tables and RPCs it uses.

**Published DOM events:** see the events table above.

**Config:** A reads `config.json` (`{ supabaseUrl, supabaseAnonKey }`), written by CI from the repository variables `SUPABASE_URL` and `SUPABASE_ANON_KEY`. B reads `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` at build time.

**Storage:** `localStorage` key `bpb:locale` is shared, so a phone that used coco keeps its language. The orders cache (`bpb:orders:{date}`) is prefixed with the page path (`bpb:{pathname}:…`). coco, A and B share the origin `vungdv.github.io`, and without the prefix one app could show orders cached by another.

## Tuning Values

| Name | Value | Criteria | Why / source | Code constant |
|---|---|---|---|---|
| Request_Timeout (Q-REL-1) | 10 s | Q-REL-1 | Above a slow 4G round trip, below the point where the screen feels frozen (P1.2) | `TIMEOUT_MS` (shared/http) |
| Default retry attempts | 3 | Q-REL-1 | Rides out a short signal drop; features may pass their own | `RETRY_TRIES` (shared/http) |
| Default backoff base | 400 ms | Q-REL-1 | Waits 400 ms then 800 ms (+ up to half as jitter) | `RETRY_BASE_MS` (shared/http) |
| Jitter | up to half the delay | Q-REL-1 | Spreads retries from phones that failed together | `retry()` (shared/http) |
| Toast_Time | 3.5 s | 5.2, 5.3 | Long enough to read one short sentence; coco | `TOAST_MS` (app-shell/ui/bpb-toast) |
| Smallest_Phone (Q-UX-1) | 360 px | Q-UX-1 | Narrowest Android phones in use; coco M1 | `CHECKED_WIDTHS[0]` (e2e/support/fixtures) |
| Checked widths | 360, 390, 430, 768, 1280 px | Q-UX-1 | Small Android, iPhone, large iPhone, tablet, desktop | `CHECKED_WIDTHS` (e2e/support/fixtures) |
| Column width | 720 px | Q-UX-1 | Keeps rows phone-like on tablets and desktops | `--page-max` (styles.css) |
| Target size | 44 × 44 px | Q-UX-2 | WCAG 2.2 SC 2.5.5 (Enhanced) | `--target` (styles.css) |
| Input font size | 16 px | Q-UX-1 | iOS Safari zooms on focus below 16 px | `.when input`, `.login input` (styles.css) |

The 150 KB budget is an agreed target, not a tuning value: it is Q-PERF-1, checked by `scripts/scorecard.mjs`.

## Messages

Exact English words; Vietnamese is in the `vi` catalogue under the same key.

| Criterion | Meaning | Key | English |
|---|---|---|---|
| 1.2 | Not configured | `app.notConfigured` | This app is not configured: Supabase address or key missing. |
| 4.1 | Backend reached | `health.ok` | Supabase connected |
| 4.1 | Backend not reached | `health.bad` | Supabase unreachable |
| 4.2 | Backend answered | `app.connected` | Connected |
| 4.2 | Backend did not answer | `app.unreachable` | Server unreachable |

## Error Handling

| Error | Condition | Recovery |
|---|---|---|
| Config missing | `config.json` 404, or empty URL or key | "Not configured" message; no Backend call (1.2) |
| Timeout | No answer within the Request_Timeout | Abort, count as error, let the feature retry or show its error |
| Backend down | Health read fails | Footer "Server unreachable"; `#/health` "Supabase unreachable" |
| Storage full / blocked | `localStorage` throws | Ignore: caching is best effort |

## Testing Strategy

Unit tests fake the Backend; integration tests run on Supabase Local (ADR-0009, Q-MNT-4). There is no demo mode: the app only runs against a Supabase project.

- **Unit tests** replace the `Backend` facade (`Backend`, `AuthPort`, `VoiceRepo`) with a fake written in the test. That facade is the app's one external boundary (AGENTS.md P3.2), so stores and domain logic are checked deterministically, with no network and no supabase-js. Example: `test/orders-store.test.*`.
- **Integration tests** are the shared Playwright suite, run with the real supabase-js against Supabase Local: the Supabase CLI's stack in Docker, with coco's `supabase/` folder (migrations, config) at a pinned commit (`scripts/supabase-local.sh`). GoTrue, PostgREST, the RPCs, row level security and Realtime are the real ones (AGENTS.md P1.3 Testing Alignment, P1.4 Dev-Prod Parity). Local development and CI never use a real Supabase project.
  - Each test seeds a delivery date of its own (far in the future) through `place_order_line` with the service role key, and deletes it afterwards (`e2e/support/supabase-local.js`), so tests run in parallel without sharing orders.
  - Staff sign in once through the app's form before the run (`e2e/support/global-setup.js`); tests reuse that session, since GoTrue rate-limits sign-ins. Tests of sign-in itself start signed out.
  - A stand-in Assistant answers voice commands through the Assistant's own RPCs: `claim_voice_command`, `place_order_line` (source `voice`), `finish_voice_command` (`e2e/support/assistant.js`).
- Tests take tuning values from the constants above, never from literals, so retuning changes one constant and one row here.
- Spike A runs unit tests with `node --test`, spike B with Vitest. Both share `e2e/*.spec.js`, with Playwright projects `a` and `b`.

### Traceability

| Level | Given / When / Then | Verifies |
|---|---|---|
| Unit `config` | Given a Config with only an address or only a key, when the app starts, then it does not connect | 1.1, 1.2 |
| Unit `config` | Given the deployment sets voice to anything but `"1"`, then voice is off | voice-commands 1.1 |
| E2E (spike A only; B's Config is built in) | Given no Config, when the page opens, then it says it is not configured | 1.2 |
| E2E | Given staff, when they sign in, then the day shows with no errors | 1.1 |
| Unit `i18n` | Given a saved Locale, preferred browser languages, or neither, when the app starts, then the Locale follows that order | 2.1 |
| Unit `i18n` | Given the `en` catalogue, then every key exists in `vi`, and `{param}`s are filled | 2.3 |
| E2E | Given any screen, when the user taps VI, then the texts change without a reload, `<html lang>` is `vi`, and the choice survives a reload | 2.2, 2.3, 2.4, 2.5 |
| Unit `date` | Given 00:30 on 22 Nov in Vietnam, then today is 22 Nov (S5); times print as `HH:mm` | 2.6, 2.7 |
| E2E | When `#/health` opens, then it says whether the Backend is reached | 4.1 |
| Unit `http` | Given a call that keeps failing, then it is tried `RETRY_TRIES` times, the backoff doubles from `RETRY_BASE_MS` with jitter, and the last error is returned | Q-REL-1 |
| Unit `telemetry` | `traceparent` has the W3C format; counters add up | Q-MNT-1 |
| E2E | Every Backend request carries a `traceparent` header | Q-MNT-1 |
| E2E | Given each of `CHECKED_WIDTHS`, when the page first renders, then nothing scrolls sideways | Q-UX-1 |
| CI (`scripts/scorecard.mjs`) | The JavaScript loaded before the list shows is within the budget | Q-PERF-1 |

**No test yet:** 2.8, 4.2, 5.1, 5.2, 5.3.
