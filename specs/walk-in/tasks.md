# Implementation Plan

- [ ] 1. Domain
- [ ] 1.1 Port `nameMatch` and the `walkIn` flow with their unit tests
  - _Requirements: 1.3, 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 3.5, 4.1, 4.2, 4.3_
- [ ] 1.2 `add_order` in the demo backend (coco's `addLocal`)
  - _Requirements: 3.6_

- [ ] 2. UI
- [ ] 2.1 Send `bpb:walk-in-name` from the talk bar on a right swipe past `SWIPE_PX` (after voice-commands)
  - _Requirements: 1.1, 1.2_
- [ ] 2.2 `<bpb-walk-in>` dialog: question, list, new and edit forms
  - _Requirements: 2.1, 2.2, 2.3, 2.4, 2.5, 2.6, 3.1, 3.2, 3.3, 3.4, 3.9, 4.4_
- [ ] 2.3 Save, report to the row result bar, highlight
  - _Requirements: 3.6, 3.7, 3.8, 4.3_

- [ ] 3. Checkpoint: walk-in e2e with a fake recogniser passes
