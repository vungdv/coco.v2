# Implementation Plan

Each task is one vertical slice (AGENTS.md P2.1). Both spikes implement the same tasks. Each spike tracks its own progress in its README.

- [ ] 1. Page and config
- [ ] 1.1 `index.html` with viewport meta (`viewport-fit=cover`), theme colour, the coco `styles.css`, and `<bpb-app>`
  - `main.js` loads the Config and picks the backend (`?demo` forces demo)
  - _Requirements: 1.1, 1.2, 1.3, 3.5_
- [ ] 1.2 Demo backend implementing `listOrders`, `rpc(set_delivered | apply_order_command | add_order)`, `onOrdersChange`, `ping`, and an always-staff `auth`
  - Same seed and the same `place_order_line` maths as coco
  - _Requirements: 1.2, 1.4_
- [ ] 1.3 Supabase backend, with supabase-js imported lazily
  - _Requirements: 1.1, 1.5_

- [ ] 2. Shared services
- [ ] 2.1 `http`: timeout, retry with backoff and jitter, `traceparent`
  - Unit tests: retries, backoff, last error, abort after timeout
  - _Requirements: 6.1, 6.2, 6.3, 7.1_
- [ ] 2.2 `telemetry`: JSON logs with trace ids, per-op counters, no exporter
  - _Requirements: 7.2, 7.3, 7.4_
- [ ] 2.3 `i18n`: locale store, detection, `t()`, `<html lang>`, coco catalogues
  - Unit tests: detection order, every key translated, params
  - _Requirements: 2.1, 2.3, 2.4, 2.6_
- [ ] 2.4 `date` helpers in `Asia/Ho_Chi_Minh`
  - Unit tests: S5 day boundary, addDays, HH:mm
  - _Requirements: 2.5_

- [ ] 3. Shell elements
- [ ] 3.1 `<bpb-app>` switching screens by session state, with footer and `#/health`
  - _Requirements: 4.1, 4.2_
- [ ] 3.2 `<bpb-lang-switch>` and `<bpb-toast>`
  - _Requirements: 2.2, 2.3, 5.1, 5.2, 5.3_

- [ ] 4. Checkpoint: unit tests and the app-shell e2e specs pass on both spikes
  - Demo banner, health, language, no horizontal scroll at 360–1280 px, JS ≤ 150 KB gzipped, `traceparent` on Backend calls
  - _Requirements: 1.4, 3.1, 3.2, 3.3, 3.4, 7.1, 8.1, 8.2_
