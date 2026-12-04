# Row commands: requirements

## Introduction

When an order is already on screen, the chef changes it by sliding its row to the left and picking a command: **Sửa** (set a new number of portions), **Huỷ** (cancel) or **Xoá** (delete). The command targets that row's order directly, so no name has to be said or recognised. Each command is applied once, even when the network repeats it, and its result shows in a result bar.

- **Users:** the chef.
- **Source of truth:** coco at commit 757badda (OrderTable.vue, EditSheet.vue, RowResults.vue, lib/rowCommands.ts, lib/rowTracker.ts) and spec.v4.md (F1–F8, R1–R15), cited as "v4 R14" so the tags aren't mistaken for this capability's IDs.
- **Constraints:** the order on a row is read from the row data that orders publishes, never from its store (ADR-0005). Every Command is applied once (ADR-0006).
- **Non-goals:** changing delivered orders; adding orders (walk-in, voice-commands); notes (order-notes adds its own Tray button, spec v3.3).

## Glossary

- **Row_Commands**: the tray, the edit sheet, the confirmation and the result bar.
- **Tray**: the buttons revealed on the right of a row slid to the left.
- **Command**: set a new total, cancel, or delete, for one order.
- **Result_Bar**: the list of recent Command outcomes under the date bar.
- **Open_Order**, **Cancelled_Order**: as in the orders feature.
- **Open_Threshold**: how far a row must slide before it stays open; far enough that a scroll never opens it by accident.
- **Confirm_Window**: how long a first tap on Huỷ or Xoá waits for the second; long enough for a deliberate second tap, short enough that a stray tap later does not confirm.
- **Success_Time**: how long a success stays in the Result_Bar; long enough to read it at a glance.
- **Result_Limit**: how many entries the Result_Bar shows at once; few enough to keep the order list in view.

## Requirements

### Requirement 1: Slide to reveal

**User Story:** As a chef, I want to slide a row to see its commands, so that I can change an order with one thumb.

#### Acceptance Criteria

1. WHEN the chef slides a row left to the Open_Threshold or beyond and lets go, THE Row_Commands SHALL keep the Tray open.
2. WHEN the chef lets go of a row before it reaches the Open_Threshold, THE Row_Commands SHALL close the Tray.
3. WHEN the chef's drag is mostly vertical, THE Row_Commands SHALL scroll the list and SHALL NOT open the Tray (v4 R14).
4. WHEN a Tray opens, THE Row_Commands SHALL close any other open Tray.
5. WHEN the chef taps outside the open row, scrolls the page or changes the date, THE Row_Commands SHALL close the Tray.
6. THE Row_Commands SHALL NOT let a delivered row slide (v4 F7).
7. THE Row_Commands SHALL offer Sửa, Huỷ and Xoá on an Open_Order, and Sửa and Xoá on a Cancelled_Order.
8. THE Row_Commands SHALL let a keyboard user open the same Tray on any row.

### Requirement 2: Set the number of portions (Sửa)

**User Story:** As a chef, I want to type the number the customer wants now, so that I don't have to work out the difference.

#### Acceptance Criteria

1. WHEN the chef taps Sửa, THE Row_Commands SHALL open a sheet with the customer's name, the current total, − and + buttons, and a number field that starts at the current total.
2. THE Row_Commands SHALL keep the number between 0 and 999.
3. WHEN the number differs from the total, THE Row_Commands SHALL preview the new total next to the old one.
4. WHEN the number is 0, THE Row_Commands SHALL warn that saving will cancel the order.
5. WHILE the number equals the current total, THE Row_Commands SHALL disable Save (v4 R4).
6. WHEN the chef taps Save or presses Enter, THE Row_Commands SHALL send a Command that sets the new total and close the sheet.
7. WHEN the chef taps Close, taps outside the sheet or presses Escape, THE Row_Commands SHALL close the sheet and send nothing.

### Requirement 3: Confirm cancel and delete

**User Story:** As a chef with busy hands, I want cancel and delete to need a second tap, so that a slip doesn't lose an order.

#### Acceptance Criteria

1. WHEN the chef taps Huỷ or Xoá once, THE Row_Commands SHALL change its label to a question ("Huỷ?" or "Xoá?") and send nothing.
2. WHEN the chef taps the same button again within the Confirm_Window, THE Row_Commands SHALL send the Command and close the Tray.
3. WHEN the Confirm_Window ends or the chef touches anything else, THE Row_Commands SHALL restore the label and send nothing (v4 R5, R6).

### Requirement 4: Apply exactly once

**User Story:** As the owner, I want each command stored once, so that a retry never changes an order twice.

#### Acceptance Criteria

1. THE Row_Commands SHALL have each Command applied at most once, even when the network repeats it.
2. IF sending a Command fails, THEN THE Row_Commands SHALL try again automatically without the Command being applied twice (v4 R10).
3. WHILE a Command for an order is in flight, THE Row_Commands SHALL disable that order's Tray buttons and SHALL NOT send another Command for it (v4 R15).
4. WHILE the phone is offline, THE Row_Commands SHALL disable the Tray buttons and the sheet's Save (v4 F8).

### Requirement 5: Result bar

**User Story:** As a chef, I want to see what my command did, so that I can trust it or fix it.

#### Acceptance Criteria

1. WHEN a Command is sent, THE Row_Commands SHALL show the customer's name in the Result_Bar with a note that it is being sent.
2. WHEN a Command succeeds, THE Row_Commands SHALL show ✓ with the time and what changed: the new total (and the old one when it changed), or that the order was cancelled or deleted.
3. WHEN the Success_Time has passed since a success, THE Row_Commands SHALL remove it from the Result_Bar.
4. IF the order was already delivered or deleted, THEN THE Row_Commands SHALL show ⚠ saying so (v4 R8).
5. IF the Backend reports that the Command was already used with other content, THEN THE Row_Commands SHALL show ⚠ saying the command was already used.
6. IF every attempt to send fails, THEN THE Row_Commands SHALL show ⚠ saying it could not send and to try again.
7. WHILE a ⚠ entry is shown, THE Row_Commands SHALL keep it until the chef dismisses it with ✕.
8. THE Row_Commands SHALL show at most the Result_Limit of entries, newest first.
9. WHEN a set or cancel succeeds, or the chef taps a success entry, THE Row_Commands SHALL tell the orders list which order changed.

## Quality

The ISO/IEC 25010 walk (WRITING-RULES §4). The scenarios are in `docs/architecture/quality/`.

| Characteristic | Requirements |
|---|---|
| Functional suitability | The requirements above. `design.md`, Testing Strategy, maps each criterion to its tests and names those without one. |
| Performance efficiency | Q-PERF-1 |
| Compatibility | Q-CMP-1, Q-CMP-3 |
| Interaction capability | Q-UX-1, Q-UX-2, Q-UX-3, Q-UX-4 |
| Reliability | Q-REL-1, Q-REL-2, Q-REL-3, Q-REL-5 |
| Security | Q-SEC-1, Q-SEC-3 |
| Maintainability | Q-MNT-1, Q-MNT-2, Q-MNT-3, Q-MNT-4 |
| Flexibility | Not applicable: runs wherever the app shell runs |
| Safety | Not applicable: the app controls no equipment. A wrong order is a business loss, covered by reliability. |
