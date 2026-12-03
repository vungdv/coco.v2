# Order Notes Design Document

## Overview

Order notes extend the row tray: row-commands exposes a tray extension point (`bpb:tray-actions` registry: a feature registers an extra button with a label key, an `enabled(order)` check and an `onTap(order)` callback). Order notes registers 🎤 Note and opens its own `<dialog>` note sheet. Recording reuses `speech.listen` from voice-commands' shared speech module (moved to `shared/speech`). Saving calls `apply_order_command` with `p_op = 'note'` and `p_note`. The state machine is coco's `lib/noteSheet.ts`, moved unchanged.

## Architecture

```mermaid
graph TD
  tray["tray (row-commands)"] -->|registered action| notes["&lt;bpb-note-sheet&gt; (dialog)"]
  notes --> flow[noteSheet flow]
  flow --> speech[shared/speech.listen]
  flow --> backend[shared/backend rpc apply_order_command op note]
  flow -->|bpb:row-result, bpb:order-changed| win((window))
```

## Components and Interfaces

- `createNoteSheet(repo, listen, onChange, onResult)` → `{ open(order), start(), finish(), cancel(), save(), close() }`; `NoteState { order, phase: idle | listening | finishing, note, live, error, saving }`; `canSaveNote`, `tooLong`.
- Row-commands tray registry: `registerTrayAction({ op: 'note', labelKey: 'row.note', enabled, onTap })`.

## Data Models

Contract: `apply_order_command(p_order_id, p_op = 'note', p_quantity = null, p_command_id, p_note)` → `ApplyResult`. A note line has quantity 0. Unchanged.

## Error Handling

| Error | Condition | Recovery |
|---|---|---|
| not_heard | Empty result or speech error | Keep the previous note, show the message |
| mic_blocked | Permission denied | Disable the Note button |
| not_open | Delivered or deleted meanwhile | Close, ⚠ in the result bar |
| network / conflict | Save failed | Keep the sheet and the note, show the error |

## Testing Strategy

- **Unit (ported):** every phase change, E3–E6, command id reuse, a late result after close is ignored.
- **E2E (demo, fake recogniser):** S1 record and save shows `✎` and the same total; S2 record again replaces; S4 slide left keeps the old note; S6 mic blocked disables Note only.
