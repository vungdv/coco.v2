# Implementation Plan

- [ ] 1. Domain and tracker
- [ ] 1.1 Port `row-commands/domain` (actionsFor, createSwipe, createConfirm, clampQuantity, canSave, outcome, rowResultText, visibleResults) and its unit tests
  - Tuning values are the named constants of design.md; tests import them
  - _Requirements: 1.1, 1.2, 1.3, 1.7, 2.2, 2.5, 3.1, 3.2, 3.3, 5.2, 5.3, 5.4, 5.5, 5.6, 5.8_
- [ ] 1.2 Port `rowTracker` with the `apply_order_command` RPC (`SEND_TRIES`, `SEND_BACKOFF_MS`) and its unit tests
  - _Requirements: 4.1, 4.2, 4.3_
- [ ] 1.3 `apply_order_command` in the demo backend (same maths as coco's `applyLocal`)
  - _Requirements: 4.1_

- [ ] 2. Gestures and tray
- [ ] 2.1 `<bpb-row-commands>`: delegated pointer events, transform, one tray at a time, close on outside tap, scroll and date change
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7_
- [ ] 2.2 Tray buttons with the two-tap confirmation, busy and offline states, keyboard button
  - _Requirements: 1.8, 3.1, 3.2, 3.3, 4.3, 4.4_

- [ ] 3. Sheet and results
- [ ] 3.1 `<bpb-edit-sheet>` (native `<dialog>`): stepper, input, preview, Save/Close/Escape/backdrop
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7_
- [ ] 3.2 `<bpb-row-results>` and the `bpb:order-changed` event
  - _Requirements: 5.1, 5.2, 5.3, 5.4, 5.5, 5.6, 5.7, 5.8, 5.9_

- [ ] 4. Checkpoint: row-commands e2e passes on both spikes (demo and mocked Supabase)
