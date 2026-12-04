# Order notes: delivery plan

Each task is one vertical slice within order-notes (AGENTS.md P2.1): from the Tray button through the `noteSheet` flow to the `apply_order_command` RPC, with its tests. The flow is coco's, ported with its unit tests.

- [x] 1. The chef records a note and saves it on the order
  - Through: the 🎤 Note action, set on row-commands' published `actions` hook by the app shell → `<bpb-note-sheet>` (hold to talk with pointer, Space or Enter) → `createNoteSheet` (`NOTE_MAX_MS`, one Command_Id per Note) → `shared/speech.listen` → `POST /rest/v1/rpc/apply_order_command` (`p_op: 'note'`) → `bpb:row-result`, `bpb:order-changed`
  - Tests: unit phase changes and Command_Id reuse; e2e S1, S2
  - _Requirements: 1.1, 1.3, 2.1, 2.2, 2.3, 2.6, 3.3, 3.4, 3.5, 3.8, Q-REL-2_

- [x] 2. A slip or bad audio never stores a wrong note
  - Through: slide left past `CANCEL_SLIDE_PX`, nothing heard, or a blocked microphone → `createNoteSheet` keeps the previous Note, or the store turns the Note action off
  - Tests: unit E3, E4; e2e S4, S6
  - _Requirements: 1.2, 2.4, 2.5, Q-UX-4_

- [x] 3. A failed or invalid save keeps the chef's note
  - Through: `canSaveNote`, `tooLong` (`NOTE_MAX_CHARS`) → Save disabled; RPC `not_open` → close with ⚠; other failure → keep the sheet and the Note
  - Tests: unit E5, E6, failure keeps the sheet
  - _Requirements: 3.1, 3.2, 3.6, 3.7, Q-REL-5_
