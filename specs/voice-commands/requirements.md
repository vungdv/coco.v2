# Voice commands: requirements

## Introduction

The chef holds a talk bar at the bottom of the screen, says a command such as "Lê Hương, 4 suất", and lets go. Speech becomes text in the browser; the text is stored as a voice command, and the Assistant (a separate system) turns it into order lines. The result bar shows what happened. Swiping right instead hands the words to walk-in as a customer's name.

- **Users:** the chef.
- **Source of truth:** coco at commit 757badda (TalkBar.vue, TypedCommand.vue, CommandResults.vue, useVoiceCommands.ts, lib/voice.ts, lib/speech.ts, lib/commandTracker.ts, lib/voiceRepo.ts) and spec.v3.md (E1–E10, W1–W18).
- **Constraints:** off until the deployment turns it on, once the Assistant handles commands (Voice_Enabled). The app never writes order lines for a voice command; the Assistant does (spec v3 E2, Q-CMP-3). The browser recognises the speech (Q-SEC-6).
- **Non-goals:** turning text into order lines (the Assistant does that); speech in languages other than Vietnamese; marking which Lines came from voice (orders 2.5 does that); saving walk-in orders (walk-in).

## Glossary

- **Voice_Commands**: the talk bar, the typed-command fallback and the voice result entries.
- **Talk_Bar**: the full-width "Hold to talk" button at the bottom.
- **Transcript**: the text the browser recognises from Vietnamese speech.
- **Voice_Command**: a stored command with its Transcript, its date and its progress: waiting for the Assistant, being worked on, done, failed, or dropped by the chef.
- **Assistant**: the separate system that picks up waiting Voice_Commands through the Voice Command API.
- **Voice_Enabled**: speech recognition exists in the browser AND the deployment turns voice on.
- **Min_Hold**: the shortest hold that counts as speaking; longer than an accidental tap.
- **Swipe_Threshold**: how far the finger must slide sideways on the Talk_Bar to cancel (left) or to hand the name to walk-in (right); far enough that holding still never triggers it.
- **Hold_Limit**: the longest a hold may run; longer than any spoken command, short enough that a forgotten hold does not keep the microphone on.
- **Pickup_Timeout**: how long a Voice_Command may wait for the Assistant before the chef is told; longer than the Assistant's usual pick-up time.
- **Success_Time**: how long a done entry stays; long enough to read it at a glance.
- **Status_Check**: a regular re-read of pending Voice_Commands, in case a live change was missed.

## Requirements

### Requirement 1: Hold to talk

**User Story:** As a chef with busy hands, I want to hold, speak and let go, so that an order changes without typing.

#### Acceptance Criteria

1. WHERE Voice_Enabled is false, THE Voice_Commands SHALL show no Talk_Bar.
2. WHILE the chef holds the Talk_Bar, THE Voice_Commands SHALL listen for Vietnamese and show a bubble with the date on screen and the live Transcript.
3. WHILE the chef holds the Talk_Bar, THE Voice_Commands SHALL show in the bubble how to send, cancel, or switch to typing the number.
4. WHEN the chef lets go after holding for at least the Min_Hold with words heard, THE Voice_Commands SHALL send the Transcript for the date on screen (E4, E9).
5. WHEN the chef lets go before the Min_Hold or with no words, THE Voice_Commands SHALL send nothing and show a Toast telling the chef to hold the button while speaking.
6. WHEN the chef slides left past the Swipe_Threshold while holding, THE Voice_Commands SHALL cancel and send nothing (W16).
7. WHEN a hold reaches the Hold_Limit, THE Voice_Commands SHALL stop listening and send.
8. WHILE the phone is offline, THE Voice_Commands SHALL disable the Talk_Bar.

### Requirement 2: Microphone fallback

**User Story:** As a chef whose browser blocks the microphone, I want to type the command, so that I can still use it.

#### Acceptance Criteria

1. IF microphone permission is denied, THEN THE Voice_Commands SHALL replace the Talk_Bar with a "Type a command" field and a "Send" button.
2. WHEN a typed command is sent, THE Voice_Commands SHALL send it the same way as a spoken one.
3. IF recognition fails for another reason, THEN THE Voice_Commands SHALL show a Toast saying speech could not be recognised and to try again.

### Requirement 3: Track each command

**User Story:** As a chef, I want to see whether the Assistant applied my command, so that I don't repeat or forget it.

#### Acceptance Criteria

1. WHEN a command is sent, THE Voice_Commands SHALL show its Transcript with its progress: being sent, then being worked on by the Assistant.
2. WHEN a Voice_Command is still waiting for the Assistant after the Pickup_Timeout, THE Voice_Commands SHALL say that the Assistant has not picked it up and offer a "Drop" button (E10).
3. WHEN the chef taps "Drop", THE Voice_Commands SHALL mark the Voice_Command dropped and remove it.
4. WHEN a Voice_Command is done, THE Voice_Commands SHALL show ✓ with what changed (the new total and the old one, or that the order was cancelled or deleted) for the Success_Time.
5. WHEN a Voice_Command has failed, THE Voice_Commands SHALL show ⚠ with the reason (not understood, not found, several matching customers with their names, no open order) until dismissed.
6. WHEN the chef taps a ✓ entry, THE Voice_Commands SHALL show that entry's date and tell the orders list which order changed.
7. WHILE any command is pending, THE Voice_Commands SHALL run a Status_Check regularly and whenever the page becomes visible.
8. THE Voice_Commands SHALL NOT move a command's progress backwards when changes arrive late or twice.

### Requirement 4: Rows show voice lines

REMOVED 2026-12-04: it restated orders 2.5, which marks Lines that came from voice; no part of it is done here (ADR-0011). The ID is retired and is not reused.

### Requirement 5: Hand a name to walk-in

**User Story:** As a chef taking an order at the counter, I want to say the customer's name and swipe right, so that I can type the number of portions myself instead of waiting for the Assistant.

Moved from walk-in 1.1 and 1.2 (ADR-0011).

#### Acceptance Criteria

1. WHEN the chef swipes right past the Swipe_Threshold while holding the Talk_Bar, THE Voice_Commands SHALL stop listening, send nothing to the Assistant, and hand the words shown at that moment to walk-in as a name (G2, was walk-in 1.1).
2. IF no words are shown yet when the chef swipes right, THEN THE Voice_Commands SHALL keep listening and hand over nothing (G5, was walk-in 1.2).

## Quality

The ISO/IEC 25010 walk (WRITING-RULES §4). The scenarios are in `docs/architecture/quality/`.

| Characteristic | Requirements |
|---|---|
| Functional suitability | The requirements above. `design.md`, Testing Strategy, maps each criterion to its tests and names those without one. |
| Performance efficiency | Q-PERF-1 |
| Compatibility | Q-CMP-1, Q-CMP-3 |
| Interaction capability | Q-UX-1, Q-UX-2, Q-UX-3, Q-UX-4 |
| Reliability | Q-REL-1, Q-REL-3, Q-REL-4, Q-REL-5 |
| Security | Q-SEC-1, Q-SEC-3, Q-SEC-6 |
| Maintainability | Q-MNT-1, Q-MNT-2, Q-MNT-3, Q-MNT-4 |
| Flexibility | Not applicable: runs wherever the app shell runs |
| Safety | Not applicable: the app controls no equipment. A wrong order is a business loss, covered by reliability. |
