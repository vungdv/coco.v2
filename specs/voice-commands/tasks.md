# Implementation Plan

- [x] 1. Domain
- [x] 1.1 Port `voice` (releaseOutcome, viewOf, applyUpdate, swipe helpers), `resultText` and `commandTracker` with their unit tests
  - Tuning values are the named constants of design.md; tests import them and check just under and at each boundary
  - _Requirements: 1.4, 1.5, 1.6, 3.1, 3.2, 3.4, 3.5, 3.8_
- [x] 1.2 Port `speech.listen` with a fake-recogniser unit test
  - _Requirements: 1.2, 1.7, 2.1, 2.3_

- [x] 2. Data
- [x] 2.1 `voiceCommands` in the Supabase backend (insert, select own, dismiss, Realtime)
  - _Requirements: 3.3, 3.7_
- [x] 2.2 A stand-in Assistant for e2e over the Assistant's RPCs on Supabase Local (`e2e/support/assistant.js`)
  - _Requirements: 3.4, 3.5_

- [x] 3. UI
- [x] 3.1 `<bpb-talk-bar>` with hold, bubble, slide-left cancel, Hold_Limit (`MAX_HOLD_MS`), offline state
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8_
- [x] 3.2 `<bpb-typed-command>` fallback
  - _Requirements: 2.1, 2.2_
- [x] 3.3 `<bpb-voice-results>` with Drop, dismiss, tap to show, Status_Check every `POLL_MS`
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 4.1_

- [x] 4. Checkpoint: voice e2e with a fake recogniser passes
