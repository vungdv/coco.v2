# Order notes: requirements

## Introduction

Customers often add a note after ordering ("ít cơm", "giao sau 12h"). The chef records it by voice from the row's tray: 🎤 Ghi chú opens a note sheet; the chef holds to talk, checks the words, and saves. The note is stored as an order line that leaves the total unchanged and shows as "✎ note" under the order.

- **Users:** the chef.
- **Source of truth:** coco at commit 757badda (useNoteSheet.ts, lib/noteSheet.ts, NoteSheet.vue) and spec.v3.3.md Flow 1 (M1–M7, E1–E11).
- **Constraints:** the browser recognises the speech, in Vietnamese (Q-SEC-6). The button joins the row-commands Tray through its published hook, without either capability importing the other (ADR-0005). A note is a Line with no change in portions, as coco's data model defines it (ADR-0001).
- **Non-goals:** notes from Zalo (spec v3.3 Flow 2, written on the server); typing a note (without speech the Note button is off, 1.2).

## Glossary

- **Order_Notes**: the 🎤 Ghi chú tray button and the note sheet.
- **Note**: the recognised text, 1–500 characters.
- **Recording**: one hold of the sheet's "Hold to talk" button.
- **Recording_Limit**: the longest a Recording may run; long enough for any spoken note, short enough that a forgotten hold does not keep the microphone on.

## Requirements

### Requirement 1: Open the sheet

**User Story:** As a chef, I want a note button on the row, so that I can add a note to the order on screen.

#### Acceptance Criteria

1. THE Order_Notes SHALL add a 🎤 Ghi chú button before Sửa in every row Tray (M1).
2. IF the browser cannot recognise speech or the microphone is blocked, THEN THE Order_Notes SHALL disable the Ghi chú button and leave the other Tray buttons working (E7).
3. WHEN the chef taps Ghi chú, THE Order_Notes SHALL open a sheet with the customer's name and total, a "Hold to talk" button and a "Cancel" button (M2).

### Requirement 2: Record

**User Story:** As a chef, I want to say the note and see it before saving, so that a mistake isn't stored.

#### Acceptance Criteria

1. WHILE the chef holds "Hold to talk", THE Order_Notes SHALL listen for Vietnamese and show the words as they come (M3).
2. WHEN the chef lets go, THE Order_Notes SHALL show the Note with "Save", "Record again" and "Cancel", and save nothing yet (M4).
3. WHEN the chef records again, THE Order_Notes SHALL replace the Note with the new one (M5).
4. WHEN the chef slides left while recording, THE Order_Notes SHALL stop and keep the previous Note (E3).
5. IF nothing was heard or recognition failed, THEN THE Order_Notes SHALL keep the previous Note and ask the chef to record again because it could not hear clearly (E4).
6. WHEN a Recording reaches the Recording_Limit, THE Order_Notes SHALL stop it.

### Requirement 3: Save

**User Story:** As a chef, I want the note stored once on that order, so that the kitchen sees it.

#### Acceptance Criteria

1. WHILE there is no Note, a Recording is in progress, or a save is in flight, THE Order_Notes SHALL disable Save (E6).
2. IF the Note is longer than 500 characters, THEN THE Order_Notes SHALL disable Save and ask the chef to record a shorter note (E5).
3. WHEN the chef taps Save, THE Order_Notes SHALL store the Note as a note Line on that order and close the sheet (M6).
4. WHEN the Note is saved, THE Order_Notes SHALL show ✓ in the row result bar saying the note was saved for that customer (M6).
5. IF Save is sent twice for the same Note, THEN THE Order_Notes SHALL have it stored only once (E9).
6. IF the order was already delivered or deleted, THEN THE Order_Notes SHALL save nothing and show ⚠ saying so (E10).
7. IF saving fails for another reason, THEN THE Order_Notes SHALL keep the sheet open with the Note and show the reason (E11).
8. WHEN the chef taps Cancel or outside the sheet, or the date changes, THE Order_Notes SHALL close it and save nothing (M7).

## Quality

The ISO/IEC 25010 walk (WRITING-RULES §4). The scenarios are in `docs/architecture/quality/`.

| Characteristic | Requirements |
|---|---|
| Functional suitability | The requirements above. `design.md`, Testing Strategy, maps each criterion to its tests and names those without one. |
| Performance efficiency | Q-PERF-1 |
| Compatibility | Q-CMP-1, Q-CMP-3 |
| Interaction capability | Q-UX-1, Q-UX-2, Q-UX-3, Q-UX-4 |
| Reliability | Q-REL-1, Q-REL-2, Q-REL-5 |
| Security | Q-SEC-1, Q-SEC-3, Q-SEC-6 |
| Maintainability | Q-MNT-1, Q-MNT-2, Q-MNT-3, Q-MNT-4 |
| Flexibility | Not applicable: runs wherever the app shell runs |
| Safety | Not applicable: the app controls no equipment. A wrong order is a business loss, covered by reliability. |
