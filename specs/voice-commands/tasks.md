# Implementation Plan

- [ ] 1. Domain
- [ ] 1.1 Port `voice` (releaseOutcome, viewOf, applyUpdate, swipe helpers), `resultText` and `commandTracker` with their unit tests
  - _Requirements: 1.3, 1.4, 1.5, 3.1, 3.2, 3.4, 3.5, 3.8_
- [ ] 1.2 Port `speech.listen` with a fake-recogniser unit test
  - _Requirements: 1.2, 2.1, 2.3_

- [ ] 2. Data
- [ ] 2.1 `voiceCommands` in the Supabase backend (insert, select own, dismiss, Realtime)
  - _Requirements: 3.3, 3.7_
- [ ] 2.2 The demo stand-in Assistant (`parseDemo`) over the demo DB
  - _Requirements: 3.4, 3.5_

- [ ] 3. UI
- [ ] 3.1 `<bpb-talk-bar>` with hold, bubble, slide-left cancel, 15 s cap, offline state
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7_
- [ ] 3.2 `<bpb-typed-command>` fallback
  - _Requirements: 2.1, 2.2_
- [ ] 3.3 `<bpb-voice-results>` with Drop, dismiss, tap to show, polling every 5 s
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 4.1_

- [ ] 4. Checkpoint: voice e2e with a fake recogniser passes
