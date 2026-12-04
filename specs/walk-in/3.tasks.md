# Walk-in: delivery plan

Each task is one vertical slice within walk-in (AGENTS.md P2.1): from the `bpb:walk-in-name` event through the `walkIn` flow to the `add_order` and `apply_order_command` RPCs, with its tests. The flow and `nameMatch` are coco's, ported with their unit tests. The swipe that sends the name is delivered by voice-commands (its task 4).

- [x] 1. The chef adds an order for a new walk-in customer
  - Through: `bpb:walk-in-name` → `<bpb-walk-in>` (`<dialog>`, New_Order_Form) → `createWalkIn`, `cleanName`, `findMatches` on the published row data → `POST /rest/v1/rpc/add_order` → `bpb:row-result`, `bpb:order-changed`
  - Tests: unit `nameKey`, `findMatches`, flow; e2e new name → form → Save
  - _Requirements: 1.1, 1.3, 2.1, 3.1, 3.2, 3.4, 3.6, 3.8, 3.9_

- [x] 2. A customer who already ordered is found, not duplicated
  - Through: `findMatches` → question or list → Edit_Form → `POST /rest/v1/rpc/apply_order_command` (`p_op: 'set'`)
  - Tests: unit flow steps; e2e existing name → Yes → Edit_Form → Save; Say again
  - _Requirements: 2.2, 2.3, 2.4, 2.5, 2.6, 3.3, 3.5, 3.7_

- [x] 3. A failed save keeps what the chef typed
  - Through: one Command_Id per form content → RPC `exists` → the question; other failures → keep the form; `bpb:date-changed` → close
  - Tests: unit Command_Id reuse, `exists`, failure keeps the form
  - _Requirements: 4.1, 4.2, 4.3, 4.4, Q-REL-2, Q-REL-5_
