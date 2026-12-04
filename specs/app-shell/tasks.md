# Implementation Plan

Each task is one vertical slice (AGENTS.md P2.1). Both spikes implement the same tasks. Each spike tracks its own progress in its README.

- [ ] 1. Page and config
- [ ] 1.1 `index.html` with viewport meta (`viewport-fit=cover`), theme colour, the coco `styles.css`, and `<bpb-app>`
  - `main.js` loads the Config and connects to Supabase, or shows "not configured"
  - _Requirements: 1.1, 1.2, 3.6_
- [ ] 1.2 Supabase Local for development and e2e (`scripts/supabase-local.sh`): coco's schema at a pinned commit, test users, local config for both spikes
  - Each e2e test seeds its own delivery date with coco's sample day and deletes it afterwards
  - _Requirements: 1.1_
- [ ] 1.3 Supabase backend, with supabase-js imported lazily
  - _Requirements: 1.1, 1.2_

- [ ] 2. Shared services
- [ ] 2.1 `http`: timeout (`TIMEOUT_MS`), retry with backoff and jitter (`RETRY_TRIES`, `RETRY_BASE_MS`), `traceparent`
  - Unit tests import the constants: attempt count, doubling backoff, last error
  - _Requirements: 6.1, 6.2, 6.3, 7.1_
- [ ] 2.2 `telemetry`: JSON logs with trace ids, per-op counters, no exporter
  - _Requirements: 7.2, 7.3, 7.4, 7.5_
- [ ] 2.3 `i18n`: locale store, detection, `t()`, `<html lang>`, coco catalogues
  - Unit tests: detection order, every key translated, params
  - _Requirements: 2.1, 2.3, 2.4, 2.5, 2.8_
- [ ] 2.4 `date` helpers in `Asia/Ho_Chi_Minh`
  - Unit tests: S5 day boundary, addDays, 24-hour times
  - _Requirements: 2.6, 2.7_

- [ ] 3. Shell elements
- [ ] 3.1 `<bpb-app>` switching screens by session state, with footer and `#/health`
  - _Requirements: 4.1, 4.2_
- [ ] 3.2 `<bpb-lang-switch>` and `<bpb-toast>` (`TOAST_MS`)
  - _Requirements: 2.2, 2.3, 5.1, 5.2, 5.3_

- [ ] 4. Checkpoint: unit tests and the app-shell e2e specs pass on both spikes
  - Sign-in, not configured, health, language, no horizontal scroll when first rendered at each of `CHECKED_WIDTHS`, JS within the size budget, `traceparent` on Backend calls
  - Layout values live in `styles.css` custom properties (`--page-max`, `--target`)
  - _Requirements: 1.2, 3.1, 3.2, 3.3, 3.4, 3.5, 7.1, 8.1, 8.2_
