# Row commands: delivery plan

Each task is one vertical slice within row-commands (AGENTS.md P2.1): from the gesture or sheet through `rowCommandsStore`, `rowTracker` and `row-commands/domain` to the `apply_order_command` RPC, with its tests. The domain code is coco's, ported with its unit tests; tests import the tuning constants of `design.md`.

- [x] 1. The chef slides a row to reveal its commands
  - Through: `<bpb-row-commands>` (delegated pointer events on the published row data, transform, one Tray at a time, close on outside tap, scroll and `bpb:date-changed`, keyboard button) → `createSwipe` (`LOCK_PX`, `OPEN_PX`), `actionsFor`
  - Tests: unit `createSwipe`, `actionsFor`; e2e slide and vertical drag, one Tray, delivered row, cancelled row, keyboard button
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8, Q-UX-4_

- [x] 2. The chef cancels or deletes an order with a second tap, applied once
  - Through: Tray buttons → `createConfirm` (`CONFIRM_MS`) → `rowCommandsStore` → `rowTracker` (busy per order, Command_Id, `SEND_TRIES` / `SEND_BACKOFF_MS`, `outcome`) → `POST /rest/v1/rpc/apply_order_command` → `<bpb-row-results>` entries
  - Tests: unit `createConfirm`, `rowTracker`, `outcome`, `rowResultText`; e2e Huỷ two taps, Xoá; failure injected: request body, retry with the same `p_command_id`, `not_open`
  - _Requirements: 3.1, 3.2, 3.3, 4.1, 4.2, 4.3, 5.1, 5.2, 5.4, 5.5, 5.6, Q-REL-2_

- [x] 3. The chef sets a new number of portions
  - Through: Sửa → `<bpb-edit-sheet>` (native `<dialog>`: stepper, input, preview, Save/Close/Escape/backdrop) → `clampQuantity`, `canSave` → `rowTracker.apply(order, 'set', n)`
  - Tests: unit `clampQuantity`, `canSave`; e2e Sửa 8 → 6, Save off at the same total
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 2.7_

- [x] 4. The result bar keeps what matters and points at the order
  - Through: `rowCommandsStore` (tick every `TICK_MS`, `visibleResults` with `DONE_VISIBLE_MS`, `MAX_RESULTS`) → `<bpb-row-results>` (dismiss ✕, tap) → `bpb:order-changed`; results from other capabilities arrive as `bpb:row-result`
  - Tests: unit `visibleResults`
  - _Requirements: 5.3, 5.7, 5.8, 5.9_

- [x] 5. Offline, the commands are off
  - Through: `online`/`offline` → Tray buttons and the sheet's Save disabled
  - _Requirements: 4.4, Q-REL-3_
