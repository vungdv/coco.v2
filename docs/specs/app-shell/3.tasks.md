# App shell: delivery plan

Each task is one vertical slice within the app shell (AGENTS.md P2.1): from the page through the shared modules to the Backend, with its tests. Both spikes deliver the same tasks; a box is ticked when both have it.

- [x] 1. The app connects to the Backend the deployment names
  - Through: `index.html` (viewport with `viewport-fit=cover`, `styles.css`, `<bpb-app>`) → `main.js` → `config` → `backend` (supabase-js imported lazily) → Supabase
  - Supabase Local for development and e2e (`scripts/supabase-local.sh`): coco's schema at a pinned commit, test users, local config for both spikes; each e2e test seeds and deletes its own delivery date
  - Without a Config, "not configured" and no Backend call
  - Tests: unit `config`; e2e sign-in shows the day, not configured
  - _Requirements: 1.1, 1.2, Q-SEC-4_

- [x] 2. Every Backend call is time-limited, retried when asked, and traceable
  - Through: `backend` → `http` (`TIMEOUT_MS`, `RETRY_TRIES`, `RETRY_BASE_MS`, `traceparent`) → `telemetry` (JSON logs with trace ids, per-op counters, no exporter)
  - Tests: unit `http` and `telemetry`, importing the constants; e2e `traceparent` on every Backend request
  - _Requirements: Q-REL-1, Q-MNT-1_

- [x] 3. Every screen in Vietnamese or English
  - Through: `<bpb-lang-switch>` → `i18n` (locale store, detection, `t()`, `<html lang>`, coco's catalogues) → `localStorage` `bpb:locale`; `date` in `Asia/Ho_Chi_Minh`
  - Tests: unit `i18n` and `date`; e2e language switch
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, Q-CMP-2_

- [x] 4. The owner sees whether the Backend answers
  - Through: `<bpb-app>` footer and `#/health` → `backend.ping()`
  - Tests: e2e `#/health`
  - _Requirements: 4.1, 4.2_

- [x] 5. Features can show a Toast
  - Through: `bpb:toast` → `<bpb-toast>` (`role="status"`, `TOAST_MS`)
  - _Requirements: 5.1, 5.2, 5.3_

- [x] 6. The page fits one hand on any screen, within the size budget
  - Through: `<bpb-app>` screen switching by session state → `styles.css` (`--page-max`, `--target`, safe-area padding, 16 px inputs)
  - Tests: e2e no horizontal scroll at each of `CHECKED_WIDTHS`; scorecard JS budget
  - _Requirements: Q-UX-1, Q-UX-2, Q-PERF-1, Q-MNT-3_
