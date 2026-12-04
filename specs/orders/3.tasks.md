# Orders: delivery plan

Each task is one vertical slice within orders (AGENTS.md P2.1): from the view through `ordersStore` and `orders/domain` to the Backend contract, with its tests. The domain code is coco's, ported with its unit tests.

- [x] 1. The chef sees one day's orders and what is left
  - Through: `<bpb-orders-view>` (stats, placeholder rows, error + Retry, empty) → `<bpb-order-table>` (keyed rows, Lines, tags, expand, published row data) → `ordersStore.load` (retry `LOAD_TRIES`, newest load wins) → `orders/domain` (normalize, sortOrders, summarize, lineLabel, showLines) → `GET /rest/v1/orders` (`ORDERS_LIMIT`)
  - Tests: unit domain; e2e S1, row expand, S7, empty day; list request query
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 3.1, 3.2, 3.3, 4.2, 4.3, 4.4_

- [x] 2. The chef moves between days
  - Through: `<bpb-date-bar>` (‹ ›, native date input, weekday, Today, Back to today) → `dateRoute` (hash, `hashchange`, `bpb:date-changed`) → `ordersStore.setDate` → date helpers
  - Tests: unit S5; e2e S3, Back to today
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6_

- [x] 3. A day seen before shows at once
  - Through: `ordersStore.load` → the `localStorage` orders cache, keyed by page path (also the v1 shape), then a background refresh that keeps the list when it fails
  - Tests: unit `normalize` (v1 shape); unit store: a failed background refresh keeps the list
  - _Requirements: 4.1, Q-SEC-5, Q-PERF-2_

- [x] 4. Helpers tick orders delivered
  - Through: checkbox (`orders.markDelivered`) → `ordersStore.toggle` (optimistic, versioned, `TOGGLE_TRIES` / `TOGGLE_BACKOFF_MS`, rollback + `bpb:toast`) → `POST /rest/v1/rpc/set_delivered`
  - Tests: e2e S8, S9; failure injected: `set_delivered` body, S10 rollback
  - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, Q-REL-5_

- [x] 5. Changes from other phones and systems appear live
  - Through: `ordersStore` → Change_Feed (Realtime `postgres_changes` on `orders` for the date) and visibility listeners → reload keeping pending ticks
  - Tests: e2e second tab
  - _Requirements: 6.1, 6.2, 6.3, 6.4, 6.5, Q-REL-4_

- [x] 6. Offline, the chef sees the last list and can't tick
  - Through: `online`/`offline` listeners → `ordersStore.online` → banner, disabled checkboxes, reload when back online
  - Tests: e2e offline banner and disabled checkboxes
  - _Requirements: 7.1, 7.2, 7.3, Q-REL-3_

- [x] 7. A changed order stands out
  - Through: `bpb:order-changed` → `<bpb-order-table>` (`.hl` for `HIGHLIGHT_MS`, `scrollIntoView`)
  - Tests: e2e highlight
  - _Requirements: 8.1, 8.2_
