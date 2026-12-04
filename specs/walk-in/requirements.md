# Requirements Document

## Introduction

A walk-in customer orders at the counter. The chef holds the talk bar, says the customer's name and swipes right: the app opens a form to type the number of portions and saves the order directly, without the Assistant. If the name already has an order that day, the app asks whether it is the same customer and edits that order instead.

**Non-goals:** going through the Assistant; changing delivered orders.

Source of truth: coco at commit 757badda (useWalkIn.ts, lib/walkIn.ts, lib/nameMatch.ts, WalkInDialog.vue, WalkInForm.vue, WalkInQuestion.vue) and spec.v3.2.md (G1–G5, N1–N5, F1–F6, U1–U4, A1–A2).

## Glossary

- **Walk_In**: the swipe-right gesture, the question and the forms.
- **Day_Orders**: the orders on screen that are not delivered (deleted orders are never listed). Cancelled orders count.
- **Name_Match**: two names are the same after ignoring case, word order and one leading title (chị, anh, em, cô, chú, bác, bà, ông, bạn). Accents count.
- **New_Order_Form**, **Edit_Form**: the two forms (F1).
- **Swipe_Threshold**: how far right the finger must move on the talk bar to hand over the name; far enough that holding still never triggers it. Shared with voice-commands.

## Requirements

### Requirement 1: Swipe right to name the customer

**User Story:** As a chef, I want to say the name and swipe right, so that I can take a walk-in order without the Assistant.

#### Acceptance Criteria

1. WHEN the chef swipes right past the Swipe_Threshold while holding the talk bar, THE Walk_In SHALL stop listening and use the words shown at that moment as the name (G2).
2. IF no words are shown yet, THEN THE Walk_In SHALL keep listening and do nothing (G5).
3. THE Walk_In SHALL remove trailing punctuation and extra spaces from the heard name.

### Requirement 2: Find the customer

**User Story:** As a chef, I want the app to notice a customer who already ordered, so that I don't create a duplicate.

#### Acceptance Criteria

1. WHEN the name matches none of the Day_Orders, THE Walk_In SHALL open the New_Order_Form with the name filled in (N1).
2. WHEN the name matches exactly one open order, THE Walk_In SHALL ask whether this is the customer who already has that order, showing its total, with "Yes" and "Say again" (N2).
3. WHEN the name matches exactly one cancelled order, THE Walk_In SHALL ask whether this is the customer who cancelled, with "Yes" and "Say again" (N2).
4. WHEN the name matches two or more orders, THE Walk_In SHALL list them, each with its name and total, with "Say again" (N5).
5. WHEN the chef taps "Yes" or picks an order, THE Walk_In SHALL open the Edit_Form for it (N3).
6. WHEN the chef taps "Say again", THE Walk_In SHALL close and save nothing (N4).

### Requirement 3: The forms

**User Story:** As a chef, I want a simple number form, so that I can save the order quickly.

#### Acceptance Criteria

1. THE Walk_In SHALL show the date on screen, − and + buttons, the number, "Save" and "Cancel" (F1).
2. THE New_Order_Form SHALL let the chef edit the name, start at 1 and allow 1 to 999.
3. THE Edit_Form SHALL fix the name, start at the current total and allow 0 to 999.
4. WHILE the name is empty, THE Walk_In SHALL disable Save (F2).
5. WHEN the chef saves a new order whose name now matches a Day_Order, THE Walk_In SHALL save nothing and ask the question of Requirement 2 (F3).
6. WHEN the chef saves a new order, THE Walk_In SHALL create it for the date on screen (F4, A2).
7. WHEN the chef saves an edit, THE Walk_In SHALL set that order's total to the new number (N3).
8. WHEN saving works, THE Walk_In SHALL close and show ✓ in the row result bar within 1 second, with the name and new total, and the old total for an edit (F5).
9. WHEN the chef taps Cancel or outside the form, THE Walk_In SHALL close and save nothing (F6).

### Requirement 4: Errors

**User Story:** As a chef, I want a failed save to keep what I typed, so that I can try again.

#### Acceptance Criteria

1. IF the same content is saved twice, THEN THE Walk_In SHALL have it stored only once (U2).
2. IF another phone has meanwhile created an order with that name, THEN THE Walk_In SHALL save nothing and ask the question for that order (U3).
3. IF saving fails, THEN THE Walk_In SHALL keep the form open with its values and show the reason (U4).
4. WHEN the date on screen changes, THE Walk_In SHALL close the form.

## Quality

The ISO/IEC 25010 walk (WRITING-RULES §4). The scenarios are in `specs/quality/`.

| Characteristic | Requirements |
|---|---|
| Performance efficiency | Q-PERF-1, Q-PERF-2 |
| Compatibility | Not stated yet (RISK-5) |
| Interaction capability | Q-UX-1, Q-UX-2, Q-UX-4 |
| Reliability | Q-REL-1, Q-REL-2, Q-REL-5 |
| Security | Q-SEC-1, Q-SEC-3 |
| Maintainability | Q-MNT-1, Q-MNT-2, Q-MNT-3, Q-MNT-4 |
| Flexibility | Not applicable: runs wherever the app shell runs |
| Safety | Not applicable: the app controls no equipment. A wrong order is a business loss, covered by reliability. |
