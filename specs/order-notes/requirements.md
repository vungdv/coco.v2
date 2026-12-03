# Requirements Document

## Introduction

Customers often add a note after ordering ("ít cơm", "giao sau 12h"). The chef records it by voice from the row's tray: 🎤 Ghi chú opens a note sheet; the chef holds to talk, checks the words, and saves. The note is stored as an order line that changes the total by 0 and shows as `✎ note` under the order.

Source of truth: coco at commit `757badda` (`useNoteSheet.ts`, `lib/noteSheet.ts`, `NoteSheet.vue`) and spec.v3.3.md Flow 1 (M1–M7, E1–E11). Flow 2 (notes from Zalo) is server-side and not part of this front-end.

## Glossary

- **Order_Notes**: the 🎤 Ghi chú tray button and the note sheet.
- **Note**: the recognised text, 1–500 characters.
- **Recording**: one hold of the sheet's "Hold to talk" button.

## Requirements

### Requirement 1: Open the sheet

**User Story:** As a chef, I want a note button on the row, so that I can add a note to the order on screen.

#### Acceptance Criteria

1. THE Order_Notes SHALL add a 🎤 Note button before Sửa in every row Tray (M1).
2. IF speech recognition is missing or the microphone is blocked, THEN THE Order_Notes SHALL disable the Note button and leave the other Tray buttons working (E7).
3. WHEN the chef taps Note, THE Order_Notes SHALL open a sheet with "{name} · {N} portions", a Hold to talk button and Cancel (M2).

### Requirement 2: Record

**User Story:** As a chef, I want to say the note and see it before saving, so that a mistake isn't stored.

#### Acceptance Criteria

1. WHILE the chef holds Hold to talk, THE Order_Notes SHALL listen in `vi-VN` and show the words as they come (M3).
2. WHEN the chef lets go, THE Order_Notes SHALL show the Note with Save, Record again and Cancel, and save nothing yet (M4).
3. WHEN the chef records again, THE Order_Notes SHALL replace the Note with the new one (M5).
4. WHEN the chef slides left while recording, THE Order_Notes SHALL stop and keep the previous Note (E3).
5. IF nothing was heard or recognition failed, THEN THE Order_Notes SHALL keep the previous Note and show "Couldn't hear clearly, record again" (E4).
6. WHEN a Recording reaches 60 seconds, THE Order_Notes SHALL stop it.

### Requirement 3: Save

**User Story:** As a chef, I want the note stored once on that order, so that the kitchen sees it.

#### Acceptance Criteria

1. WHILE there is no Note, a Recording is in progress, or a save is in flight, THE Order_Notes SHALL disable Save (E6).
2. IF the Note is longer than 500 characters, THEN THE Order_Notes SHALL disable Save and show "The note is too long, record it again" (E5).
3. WHEN the chef taps Save, THE Order_Notes SHALL call `apply_order_command` with op `note` and the Note, close the sheet and show ✓ "Note saved for {name}" (M6).
4. IF Save is sent twice for the same Note, THEN THE Order_Notes SHALL reuse the command id (E9).
5. IF the answer is `not_open`, THEN THE Order_Notes SHALL save nothing and show ⚠ "Order already delivered or deleted" (E10).
6. IF saving fails for another reason, THEN THE Order_Notes SHALL keep the sheet open with the Note and show the error (E11).
7. WHEN the chef taps Cancel or outside the sheet, or the date changes, THE Order_Notes SHALL close it and save nothing (M7).
