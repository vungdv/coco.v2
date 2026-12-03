# Spec Writing Rules

These rules decide what goes in `requirements.md` and what goes in `design.md`. They apply to every feature in `specs/`. The specsmd agent loads them in the requirements and design phases.

**In one line:** `requirements.md` says **what the user gets and why**. `design.md` says **how it works and by how much**.

## 1. The tweak test

Check every number, name, format or code in an acceptance criterion with these questions, in order:

| # | Question | If yes |
|---|---|---|
| 1 | Would the chef or the owner **notice or object** if this changed a little? | Keep it in requirements. It is a business rule or an agreed outcome. |
| 2 | Does a **standard or platform convention** already define it (WCAG, iOS/Android swipe actions, ISO dates)? | Name the standard or convention in requirements. Put the value in design. |
| 3 | Is it only there to make the behaviour **feel right or work** (thresholds, sizes, delays, retries, names in the code)? | Move it to design.md's **Tuning Values** or **Contracts**. In requirements, describe the behaviour. |

Examples:
- 40 px → 50 px to open a tray: nobody notices, so it moves to design.
- 999 → 99 maximum portions: orders get lost, so it stays in requirements.
- 3 s → 4 s to confirm a delete: nobody notices, so it moves to design.

## 2. What stays in requirements.md

- **Business rules:** "portions from 0 to 999", "a delivered order cannot be changed", "cancel needs a second tap".
- **Domain terms the user knows:** order, portion, tray, business day in Vietnam time, the button labels Sửa / Huỷ / Xoá.
- **Outcomes the user can see or feel**, including agreed targets: "each command is applied once, even when the network repeats it", "at most 150 KB of JavaScript before the list shows" (an agreed budget, M5).
- **The meaning of each message:** "tell the chef the order was already delivered or deleted". Quote exact words only when the words themselves are the requirement, such as button labels.
- **Trace tags to the old specs:** (R14), (F7). They are IDs, not implementation.

## 3. What moves to design.md

| Kind of detail | Requirements say (example from this repo) | Design holds |
|---|---|---|
| Gesture and layout sizes | "slides a row left past the Open_Threshold" | `40 px`, `10 px` direction lock, `72 px` per button |
| Feel timings | "within the Confirm_Window", "highlight the row briefly" | `3 s`, `2.5 s`, `3.5 s` toast |
| Retry and timeout mechanics | "try again automatically without applying the Command twice" | 3 attempts, 400 ms base backoff, 10 s timeout |
| API, RPC and event names | "tell the orders list which order changed" | `apply_order_command`, `bpb:order-changed` |
| Error and status codes | "IF the order was already delivered or deleted" | `not_open`, `no_open_order`, `conflict` |
| Markup, CSS and browser APIs | "screen readers announce it", "password managers can fill it", "content stays clear of the notch" | `role="status"`, `autocomplete=…`, `viewport-fit=cover`, `Intl.DateTimeFormat` |
| Storage and URL formats | "the selected date survives a reload and can be shared as a link" | `#/?date=YYYY-MM-DD`, `localStorage` keys |
| Implementation identity | "each command is applied once" | Command_Id (UUID), source files, the coco commit |

A glossary term that exists only for the code, such as Command_Id, also moves to design.md.

## 4. Keeping criteria testable without numbers

Removing a number must not make a criterion vague ("quickly", "far enough"). Use one of these instead:

1. **A named quality.** Add a glossary term that says what the value is for, and put its value in design.md:
   `**Open_Threshold**: how far a row must slide before it stays open; far enough that a scroll never opens it by accident.`
2. **A named convention.** "THE Row_Commands SHALL reveal row actions the way mobile mail apps do", plus criteria for each part we test.
3. **A named standard.** "THE App_Shell SHALL meet WCAG 2.2 success criterion 2.5.5 Target Size (Enhanced)" instead of "44 × 44 px".

Tests still use exact values. Each Given/When/Then test comes from a criterion and imports the value from the constant that design.md names. It tests just under and just over the boundary. Retuning a value then changes one constant and one design row, and neither the requirement nor the test name.

## 5. Tuning Values table in design.md

Every value moved out of requirements gets one row, so nothing is lost and every number can be traced (P1.3):

```markdown
## Tuning Values

| Name | Value | Criteria | Why / source | Code constant |
|---|---|---|---|---|
| Open_Threshold | 40 px | 1.1, 1.2 | Common swipe-action feel; coco | `OPEN_PX` |
| Direction lock | 10 px | 1.3 | Lets vertical scroll win early (R14) | `LOCK_PX` |
| Tray button width | 72 px | — (visual) | Above the touch-target minimum | `TRAY_BUTTON_PX` |
| Confirm_Window | 3 s | 3.2, 3.3 | Enough time for a second tap (R5) | `CONFIRM_MS` |
```

Names, payloads and status codes of RPCs and events go under design.md's **Contracts**, not in this table.

## 6. Worked example: row-commands, Requirement 1

**Before**

> 1. WHEN the chef drags a row left and releases it more than 40 px from its start, THE Row_Commands SHALL keep the Tray open (72 px per button).
> 2. WHEN the chef releases a row less than 40 px from its start, THE Row_Commands SHALL close the Tray.
> 3. WHEN a drag has moved 10 px mostly vertically, THE Row_Commands SHALL let the list scroll and SHALL NOT open the Tray (R14).
> 8. THE Row_Commands SHALL give each row a "Commands for {name}" button that opens the same Tray from the keyboard.

**After**

> Glossary: **Open_Threshold**: how far a row must slide before it stays open; far enough that a scroll never opens it by accident.
>
> 1. WHEN the chef slides a row left past the Open_Threshold and lets go, THE Row_Commands SHALL keep the Tray open.
> 2. WHEN the chef lets go of a row before the Open_Threshold, THE Row_Commands SHALL close the Tray.
> 3. WHEN the chef's drag is mostly vertical, THE Row_Commands SHALL scroll the list and SHALL NOT open the Tray (R14).
> 8. THE Row_Commands SHALL let a keyboard user open the same Tray on any row.

`40 px`, `10 px`, `72 px` and the button's accessible name "Commands for {name}" move to design.md (Tuning Values and Components).

## 7. Self-check before asking for approval

- [ ] Every number in requirements.md passes question 1 of the tweak test, or is a cited standard.
- [ ] No code names in requirements.md: no backticks except quoted user-facing words.
- [ ] Every term that replaced a number is in the Glossary, and its value is in design.md's Tuning Values.
- [ ] Every Tuning Values row names the criteria it serves.

This command lists the places that need a look (each hit needs a judgement, not an automatic fix):

```sh
grep -nE '[0-9]+ ?(px|ms|s|seconds|KB|attempts|times)\b|`[^`]+`' specs/*/requirements.md
```
