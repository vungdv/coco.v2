# Implementation Plan

- [ ] 1. Domain
- [ ] 1.1 Port the `noteSheet` flow (`NOTE_MAX_MS`, `NOTE_MAX_CHARS`) and its unit tests
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 3.1, 3.2, 3.5, 3.6, 3.7_
- [ ] 1.2 Op `note` in the demo backend's `apply_order_command`
  - _Requirements: 3.3_

- [ ] 2. UI
- [ ] 2.1 Tray action registry in row-commands, and the 🎤 Note action
  - _Requirements: 1.1, 1.2_
- [ ] 2.2 `<bpb-note-sheet>` dialog with hold to talk, preview, Save, Record again, Cancel
  - _Requirements: 1.3, 2.1, 2.2, 2.3, 2.4, 2.5, 3.1, 3.2, 3.8_
- [ ] 2.3 Save, report to the result bar, highlight
  - _Requirements: 3.3, 3.4, 3.5, 3.6, 3.7_

- [ ] 3. Checkpoint: notes e2e with a fake recogniser passes
