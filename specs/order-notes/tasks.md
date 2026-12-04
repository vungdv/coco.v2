# Implementation Plan

- [x] 1. Domain
- [x] 1.1 Port the `noteSheet` flow (`NOTE_MAX_MS`, `NOTE_MAX_CHARS`) and its unit tests
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 3.1, 3.2, 3.5, 3.6, 3.7_
- [x] 1.2 Op `note` in `apply_order_command`: coco's RPC, exercised on Supabase Local
  - _Requirements: 3.3_

- [x] 2. UI
- [x] 2.1 Tray action hook (`actions`) in row-commands, set by the app shell to the 🎤 Note action
  - _Requirements: 1.1, 1.2_
- [x] 2.2 `<bpb-note-sheet>` dialog with hold to talk, preview, Save, Record again, Cancel
  - _Requirements: 1.3, 2.1, 2.2, 2.3, 2.4, 2.5, 3.1, 3.2, 3.8_
- [x] 2.3 Save, report to the result bar, highlight
  - _Requirements: 3.3, 3.4, 3.5, 3.6, 3.7_

- [x] 3. Checkpoint: notes e2e with a fake recogniser passes
