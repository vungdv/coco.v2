# Order Notes Design Document

## Overview

Order notes extend the row tray: `<bpb-row-commands>` has an `actions` property, a list of extra tray buttons, each with an `op`, a label key, an `enabled()` check and an `onTap(order)` callback. The app shell (the composition root) sets it to the 🎤 Note action, so row-commands never imports order-notes; the action opens order notes' own `<dialog>` note sheet. Recording uses `listen` from `shared/speech`, the same module the talk bar uses. Saving calls `apply_order_command` with `p_op = 'note'` and `p_note`. The state machine is coco's `lib/noteSheet.ts`, moved unchanged.

## Architecture

```mermaid
graph TD
  shell["app shell"] -->|sets actions| tray["tray (row-commands)"]
  tray -->|onTap| notes["&lt;bpb-note-sheet&gt; (dialog)"]
  notes --> flow[noteSheet flow]
  flow --> speech[shared/speech.listen]
  flow --> backend[shared/backend rpc apply_order_command op note]
  flow -->|bpb:row-result, bpb:order-changed| win((window))
```

## Components and Interfaces

- `createNoteSheet(repo, listen, onChange, onResult, opts)` → `{ open(order), start(), finish(), cancel(), save(), close() }`; `NoteState { order, phase: idle | listening | finishing, note, live, error, saving }`; `canSaveNote`, `tooLong` (more than `NOTE_MAX_CHARS`).
- `listen(Ctor, events)` from `shared/speech` (`lang = 'vi-VN'`); the flow stops it itself after `NOTE_MAX_MS` (R2.1, R2.6). A refused microphone calls `opts.onMicBlocked`, and the store then turns the Note action off (R1.2).
- Stored once (R3.5): the sheet makes one Command_Id per Note and reuses it when the same Note is saved again; the RPC answers `replayed`.
- The tray action, set by the app shell: `commands.actions = [{ op: 'note', labelKey: 'row.note', enabled: () => !notes.off, onTap: (o) => notes.sheet.open(o) }]`.
- `<bpb-note-sheet>`: hold the button to record (pointer, or Space/Enter); sliding left past `CANCEL_SLIDE_PX` while holding cancels (R2.4).

## Data Models

## Contracts

| Use | Contract |
|---|---|
| Save (R3.3) | `POST /rest/v1/rpc/apply_order_command {p_order_id, p_op: 'note', p_quantity: null, p_command_id, p_note}` → `ApplyResult`. A note line has quantity 0. Unchanged. |
| Status → criterion | `created`, `replayed` → R3.4; `not_open`, `no_open_order` → R3.6; `conflict`, network → R3.7 |
| Result bar (R3.4, R3.6) | DOM event `bpb:row-result {result}` on `window`, shown by row-commands |
| Highlight | DOM event `bpb:order-changed {orderId}` on `window` |
| Close on date change (R3.8) | DOM event `bpb:date-changed` on `window` |

## Tuning Values

| Name | Value | Criteria | Why / source | Code constant |
|---|---|---|---|---|
| Recording_Limit | 60 s | 2.6 | Longer than any spoken note; frees the microphone; coco | `NOTE_MAX_MS` |
| Cancel slide | 80 px | 2.4 | Same as the talk bar's Swipe_Threshold, so both feel alike; coco | `CANCEL_SLIDE_PX` |

All constants are in `order-notes/domain/note-sheet`.

The 500-character limit (R3.2) is a rule of the data model, kept in requirements; its constant is `NOTE_MAX_CHARS`.

## Messages

| Criterion | Meaning | Key | English |
|---|---|---|---|
| 1.1 | Button | `row.note` | 🎤 Note (vi: 🎤 Ghi chú) |
| 1.3 | Sheet title | `note.title` | {name} · {quantity} portions |
| 2.5 | Could not hear | `note.notHeard` | Couldn't hear clearly, record again |
| 3.2 | Too long | `note.tooLong` | The note is too long, record it again |
| 3.4 | Saved | `row.noted` | Note saved for {name} |
| 3.6 | Delivered or deleted | `row.notOpen` | Order already delivered or deleted |

## Error Handling

| Error | Condition | Recovery |
|---|---|---|
| not_heard | Empty result or speech error | Keep the previous note, show the message |
| mic_blocked | Permission denied | Disable the Note button |
| not_open | Delivered or deleted meanwhile | Close, ⚠ in the result bar |
| network / conflict | Save failed | Keep the sheet and the note, show the error |

## Testing Strategy

- **Unit (ported):** every phase change, E3–E6, command id reuse, a late result after close is ignored.
- **E2E (Supabase Local, fake recogniser):** S1 record and save shows `✎` and the same total; S2 record again replaces; S4 slide left keeps the old note; S6 mic blocked disables Note only.
