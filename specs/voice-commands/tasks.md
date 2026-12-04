# Voice commands: delivery plan

Each task is one vertical slice within voice-commands (AGENTS.md P2.1): from the talk bar through `voiceStore`, `commandTracker` and `voice/domain` to the `voice_commands` table, with its tests. The domain code is coco's, ported with its unit tests; tests import the tuning constants of `design.md` and check just under and at each boundary.

- [x] 1. The chef holds, speaks and lets go to send a command
  - Through: `<bpb-talk-bar>` (hold, bubble, slide-left cancel, `MAX_HOLD_MS`, offline state) → `shared/speech.listen` → `releaseOutcome` (`MIN_HOLD_MS`, `SWIPE_PX`) → `voiceStore` → `VoiceRepo.send` → insert into `voice_commands`
  - Voice_Enabled from the deployment's Config and the browser
  - Tests: unit `releaseOutcome`, `speech`; e2e W16
  - _Requirements: 1.1, 1.2, 1.3, 1.4, 1.5, 1.6, 1.7, 1.8_

- [x] 2. The chef sees what the Assistant did with each command
  - Through: `<bpb-voice-results>` (Drop, dismiss, tap to show) → `commandTracker` (Status_Check every `POLL_MS` and on becoming visible) → `viewOf`, `applyUpdate`, `resultText` → `VoiceRepo` (select own, dismiss, Realtime UPDATE) → `bpb:order-changed`
  - A stand-in Assistant for e2e over the Assistant's own RPCs on Supabase Local (`e2e/support/assistant.js`)
  - Tests: unit `viewOf`, `applyUpdate`, `commandTracker`, `resultText`; e2e W1
  - _Requirements: 3.1, 3.2, 3.3, 3.4, 3.5, 3.6, 3.7, 3.8, Q-REL-4_

- [x] 3. Without a microphone, the chef types the command
  - Through: `not-allowed` → `<bpb-typed-command>` → the same `voiceStore` send; other recognition errors → `bpb:toast`
  - Tests: e2e W17
  - _Requirements: 2.1, 2.2, 2.3_

- [x] 4. A right swipe hands the name to walk-in
  - Through: `<bpb-talk-bar>` `pointermove` → `swipedToName` (`SWIPE_PX`) → `bpb:walk-in-name {heard, date}`
  - Tests: unit `swipedToName`
  - _Requirements: 5.1, 5.2_
