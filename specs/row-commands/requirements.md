# Requirements Document

## Introduction

When an order is already on screen, the chef changes it by sliding its row to the left and picking a command: **Sửa** (set a new number of portions), **Huỷ** (cancel) or **Xoá** (delete). The command targets that row's order by id, so no name has to be said or recognised. Each command is applied once, even when the network retries it, and its result shows in a result bar.

Source of truth: coco at commit `757badda` (`OrderTable.vue`, `EditSheet.vue`, `RowResults.vue`, `lib/rowCommands.ts`, `lib/rowTracker.ts`) and spec.v4.md (F1–F8, R1–R15). The 🎤 Ghi chú button of spec v3.3 belongs to the order-notes feature and is added there.

## Glossary

- **Row_Commands**: the tray, the edit sheet, the confirmation and the result bar.
- **Tray**: the buttons revealed on the right of a row slid to the left.
- **Command**: `set N`, `cancel` or `delete` on one order, sent as `apply_order_command(p_order_id, p_op, p_quantity, p_command_id)`.
- **Command_Id**: a UUID made by the app for one Command; a retry reuses it.
- **Result_Bar**: the list of recent Command outcomes under the date bar.
- **Open_Order**, **Cancelled_Order**: as in the orders feature.

## Requirements

### Requirement 1: Slide to reveal

**User Story:** As a chef, I want to slide a row to see its commands, so that I can change an order with one thumb.

#### Acceptance Criteria

1. WHEN the chef drags a row left and releases it more than 40 px from its start, THE Row_Commands SHALL keep the Tray open (72 px per button).
2. WHEN the chef releases a row less than 40 px from its start, THE Row_Commands SHALL close the Tray.
3. WHEN a drag has moved 10 px mostly vertically, THE Row_Commands SHALL let the list scroll and SHALL NOT open the Tray (R14).
4. WHEN a Tray opens, THE Row_Commands SHALL close any other open Tray.
5. WHEN the chef taps outside the open row, scrolls the page or changes the date, THE Row_Commands SHALL close the Tray.
6. THE Row_Commands SHALL NOT let a delivered row slide (F7).
7. THE Row_Commands SHALL offer Sửa, Huỷ and Xoá on an Open_Order, and Sửa and Xoá on a Cancelled_Order.
8. THE Row_Commands SHALL give each row a "Commands for {name}" button that opens the same Tray from the keyboard.

### Requirement 2: Set the number of portions (Sửa)

**User Story:** As a chef, I want to type the number the customer wants now, so that I don't have to work out the difference.

#### Acceptance Criteria

1. WHEN the chef taps Sửa, THE Row_Commands SHALL open a sheet with the name, "now {N} portions", − and + buttons and a number input starting at the current total.
2. THE Row_Commands SHALL keep the number between 0 and 999.
3. WHEN the number differs from the total, THE Row_Commands SHALL preview "= {N} portions (was {total})", or "= 0 · the order will be cancelled" for 0.
4. WHILE the number equals the current total, THE Row_Commands SHALL disable Save (R4).
5. WHEN the chef taps Save or presses Enter, THE Row_Commands SHALL send `set N` and close the sheet.
6. WHEN the chef taps Close, taps outside the sheet or presses Escape, THE Row_Commands SHALL close the sheet and send nothing.

### Requirement 3: Confirm cancel and delete

**User Story:** As a chef with busy hands, I want cancel and delete to need a second tap, so that a slip doesn't lose an order.

#### Acceptance Criteria

1. WHEN the chef taps Huỷ or Xoá once, THE Row_Commands SHALL change its label to "Cancel?" or "Delete?" and send nothing.
2. WHEN the chef taps the same button again within 3 seconds, THE Row_Commands SHALL send the Command and close the Tray.
3. WHEN 3 seconds pass or the chef touches anything else, THE Row_Commands SHALL restore the label and send nothing (R5, R6).

### Requirement 4: Apply exactly once

**User Story:** As the owner, I want each command stored once, so that a retry never changes an order twice.

#### Acceptance Criteria

1. THE Row_Commands SHALL send each Command with a new Command_Id through `apply_order_command`.
2. IF the request fails, THEN THE Row_Commands SHALL retry it up to 3 times with the same Command_Id (R10).
3. WHILE a Command for an order is in flight, THE Row_Commands SHALL disable that order's Tray buttons and SHALL NOT send another Command for it (R15).
4. WHILE the browser is offline, THE Row_Commands SHALL disable the Tray buttons and the sheet's Save (F8).

### Requirement 5: Result bar

**User Story:** As a chef, I want to see what my command did, so that I can trust it or fix it.

#### Acceptance Criteria

1. WHEN a Command is sent, THE Row_Commands SHALL show "{name} · Sending…" in the Result_Bar.
2. WHEN a Command succeeds, THE Row_Commands SHALL show ✓ "{name} = {N} portions" (with "was {before}" when the total changed), "Cancelled {name}'s order" or "Deleted {name}'s order", with the time.
3. WHEN 5 seconds have passed since a success, THE Row_Commands SHALL remove it from the Result_Bar.
4. IF the answer is `not_open` or `no_open_order`, THEN THE Row_Commands SHALL show ⚠ "Order already delivered or deleted" (R8).
5. IF the answer is `conflict`, THEN THE Row_Commands SHALL show ⚠ "This command was already used".
6. IF every attempt fails, THEN THE Row_Commands SHALL show ⚠ "Couldn't send, try again".
7. WHILE a ⚠ entry is shown, THE Row_Commands SHALL keep it until the chef dismisses it with ✕.
8. THE Row_Commands SHALL show at most 2 entries, newest first.
9. WHEN a set or cancel succeeds, or the chef taps a success entry, THE Row_Commands SHALL send `bpb:order-changed` with the order id.
