# Implementation Plan

- [ ] 1. Domain
- [ ] 1.1 Port `orders/domain` (normalize, isCancelled, sortOrders, summarize, lineLabel, showLines) and the date helpers
  - Port coco's unit tests
  - _Requirements: 2.2, 2.4, 2.5, 3.1, 3.2, 3.3_

- [ ] 2. Store
- [ ] 2.1 `dateRoute`: hash parse/write, `hashchange`, `bpb:date-changed`
  - _Requirements: 1.1, 1.3, 1.4, 1.5, 1.6_
- [ ] 2.2 `ordersStore.load`: cache first, retry `LOAD_TRIES`, newest load wins, keep pending toggles
  - _Requirements: 4.1, 4.2, 4.3, 4.4, 6.5_
- [ ] 2.3 `ordersStore.toggle`: optimistic, versioned, `TOGGLE_TRIES` / `TOGGLE_BACKOFF_MS`, rollback + toast, `set_delivered` RPC
  - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5_
- [ ] 2.4 Change feed, visibility and online/offline listeners
  - _Requirements: 6.1, 6.2, 6.3, 6.4, 7.1, 7.3_

- [ ] 3. View
- [ ] 3.1 `<bpb-date-bar>` with ‹ ›, date input, weekday, Today, Back to today
  - _Requirements: 1.2, 1.3, 1.4, 1.6_
- [ ] 3.2 `<bpb-order-table>` with keyed rows, lines, tags, expand, checkbox
  - _Requirements: 2.1, 2.3, 2.4, 2.5, 2.6, 2.7, 2.8, 5.6, 7.2_
- [ ] 3.3 `<bpb-orders-view>` with stats, demo note, skeleton (`SKELETON_ROWS`), error, empty, offline banner
  - _Requirements: 3.1, 3.2, 4.2, 4.3, 4.4, 7.1_
- [ ] 3.4 Highlight (`HIGHLIGHT_MS`) and scroll on `bpb:order-changed`
  - _Requirements: 8.1, 8.2_

- [ ] 4. Checkpoint: orders e2e passes on both spikes (demo and mocked Supabase)
