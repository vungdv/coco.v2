# Requirements Document

## Introduction

The chef holds a talk bar at the bottom of the screen, says a command such as "Lê Hương, 4 suất", and lets go. Speech becomes text in the browser; the text is stored as a voice command, and the Assistant (a separate system) turns it into order lines. The result bar shows what happened. The talk bar is off in production until the Assistant handles commands, and on in demo mode, where a local stand-in answers.

Source of truth: coco at commit `757badda` (`TalkBar.vue`, `TypedCommand.vue`, `CommandResults.vue`, `useVoiceCommands.ts`, `lib/voice.ts`, `lib/speech.ts`, `lib/commandTracker.ts`, `lib/voiceRepo.ts`, `lib/demoVoice.ts`) and spec.v3.md (E1–E10, W1–W18).

## Glossary

- **Voice_Commands**: the talk bar, the typed-command fallback and the voice result entries.
- **Talk_Bar**: the full-width "Hold to talk" button at the bottom.
- **Transcript**: the text recognised in the browser (Web Speech API, `vi-VN`).
- **Voice_Command**: a `voice_commands` row: `transcript`, `delivery_date`, `status` (`queued` → `processing` → `done` | `failed`, or `dismissed`), `result`.
- **Assistant**: the separate system that claims queued Voice_Commands through the Voice Command API.
- **Voice_Enabled**: speech recognition exists in the browser AND (demo mode OR the deployment turns voice on).

## Requirements

### Requirement 1: Hold to talk

**User Story:** As a chef with busy hands, I want to hold, speak and let go, so that an order changes without typing.

#### Acceptance Criteria

1. WHERE Voice_Enabled is false, THE Voice_Commands SHALL show no Talk_Bar.
2. WHILE the chef holds the Talk_Bar, THE Voice_Commands SHALL listen in `vi-VN` and show a bubble with the date on screen, the live Transcript and the hint "Release to send · slide left to cancel · swipe right to type the number".
3. WHEN the chef lets go after holding at least 400 ms with words heard, THE Voice_Commands SHALL send the Transcript for the date on screen (E4, E9).
4. WHEN the chef lets go after less than 400 ms or with no words, THE Voice_Commands SHALL send nothing and show the toast "Hold the button while you speak".
5. WHEN the chef slides left more than 80 px while holding, THE Voice_Commands SHALL cancel and send nothing (W16).
6. WHEN a hold reaches 15 seconds, THE Voice_Commands SHALL stop and send.
7. WHILE the browser is offline, THE Voice_Commands SHALL disable the Talk_Bar.

### Requirement 2: Microphone fallback

**User Story:** As a chef whose browser blocks the microphone, I want to type the command, so that I can still use it.

#### Acceptance Criteria

1. IF microphone permission is denied, THEN THE Voice_Commands SHALL replace the Talk_Bar with a "Type a command" field and a Send button.
2. WHEN a typed command is sent, THE Voice_Commands SHALL send it the same way as a spoken one.
3. IF recognition fails for another reason, THEN THE Voice_Commands SHALL show the toast "Couldn't recognise speech. Try again."

### Requirement 3: Track each command

**User Story:** As a chef, I want to see whether the Assistant applied my command, so that I don't repeat or forget it.

#### Acceptance Criteria

1. WHEN a command is sent, THE Voice_Commands SHALL show the Transcript with "Sending…", then "Assistant is working…".
2. WHEN a Voice_Command is still `queued` 30 seconds after it was sent, THE Voice_Commands SHALL show "Assistant hasn't picked it up" with a Drop button (E10).
3. WHEN the chef taps Drop, THE Voice_Commands SHALL set the Voice_Command to `dismissed` and remove it.
4. WHEN a Voice_Command is `done`, THE Voice_Commands SHALL show ✓ with the result ("{name} = {N} portions", "was {before}", "Cancelled {name}'s order", "Deleted {name}'s order") for 5 seconds.
5. WHEN a Voice_Command is `failed`, THE Voice_Commands SHALL show ⚠ with the reason (not understood, not found, ambiguous with candidates, no open order) until dismissed.
6. WHEN the chef taps a ✓ entry, THE Voice_Commands SHALL show that date and send `bpb:order-changed` for the order.
7. WHILE any command is pending, THE Voice_Commands SHALL refresh their status every 5 seconds and when the page becomes visible, in case a Realtime event was missed.
8. THE Voice_Commands SHALL never move a command's status backwards when events arrive late or twice.

### Requirement 4: Rows show voice lines

**User Story:** As a chef, I want to see which changes came from my voice, so that I can check them.

#### Acceptance Criteria

1. THE Voice_Commands SHALL mark order lines with `source = 'voice'` with a mic icon (shown by the orders list, Requirement 2.5 there).
