# Walk-in Design Document

## Overview

Walk-in listens for `bpb:walk-in-name` (sent by the talk bar on a right swipe, with the heard words and the date). It matches the name against the orders on screen, which it reads from the orders table's published row data (`[data-id]`, `data-name`, `data-quantity`, `data-delivered`), never from the orders store. Then it shows a native `<dialog>` with the question, the list or a form. It saves through the `add_order` and `apply_order_command` RPCs and reports the result to the row result bar through `bpb:row-result`. The pure logic is coco's `lib/walkIn.ts` and `lib/nameMatch.ts`, moved unchanged.

## Architecture

```mermaid
graph TD
  bar["talk bar (voice-commands)"] -->|bpb:walk-in-name| wi["&lt;bpb-walk-in&gt; (dialog)"]
  wi --> flow[walkIn flow]
  flow --> match[nameMatch]
  flow --> backend[shared/backend rpc add_order / apply_order_command]
  wi -->|reads row data| rows[".row[data-id] (orders)"]
  flow -->|bpb:row-result, bpb:order-changed| win((window))
```

## Components and Interfaces

- `createWalkIn(repo, getOrders, onChange, onSaved)` → `{ open(heard, date), choose(order), saveNew(name, n), saveEdit(n), close() }`, with `WalkInState { step: new | confirm | pick | edit, date, saving, error }`.
- `nameKey(name)`, `findMatches(orders, name)`, `cleanName(heard)`.
- `<bpb-walk-in>`: one `<dialog>`; content from templates for each step; the form reuses the edit sheet's stepper markup.
- Stored once (R4.1): the flow keeps one Command_Id per form content and reuses it on a second save of the same content; the RPC answers `replayed`.
- The right swipe (R1.1) is detected by the talk bar with `SWIPE_PX` from voice-commands, and only on the move that crosses it.

## Data Models

```typescript
interface AddResult { status: 'created' | 'replayed' | 'conflict' | 'exists'; order: { id: string; customer_name: string; quantity: number } | null; line: { quantity: number } | null }
```

## Contracts

| Use | Contract |
|---|---|
| Name handed over (R1.1) | DOM event `bpb:walk-in-name {heard, date}` on `window`, sent by the talk bar (voice-commands) |
| New order (R3.6) | `POST /rest/v1/rpc/add_order {p_delivery_date, p_customer_name, p_quantity, p_command_id}` → `AddResult`. Unchanged. |
| Edit (R3.7) | `POST /rest/v1/rpc/apply_order_command {p_order_id, p_op: 'set', p_quantity, p_command_id}` → `ApplyResult` |
| Status → criterion | `created`, `replayed` → R3.8; `exists` → R4.2; `conflict`, `not_open`, network → R4.3 |
| Day_Orders | read from the orders table's row contract `.row[data-id][data-name][data-quantity][data-delivered]` |
| Result bar (R3.8) | DOM event `bpb:row-result {result}` on `window`, shown by row-commands |
| Highlight | DOM event `bpb:order-changed {orderId}` on `window` |
| Close on date change (R4.4) | DOM event `bpb:date-changed` on `window` |

## Tuning Values

| Name | Value | Criteria | Why / source | Code constant |
|---|---|---|---|---|
| Swipe_Threshold | 80 px | 1.1 | Same as the talk bar's slide-left cancel, so both feel alike; coco | `SWIPE_PX` (voice-commands/domain) |

The 1–999 and 0–999 bounds (R3.2, R3.3) are business rules, kept in requirements; the constant is `MAX_QUANTITY` in `walk-in/domain/walk-in`, and the forms keep the number in bounds with `clampQuantity(n, min)`. The 1-second result target (R3.8, F5) is an agreed outcome, also kept in requirements.

## Messages

| Criterion | Meaning | Key | English |
|---|---|---|---|
| 2.2 | Already has an order | `walkin.exists` | “{name}” already has an order ({quantity} portions). Is this the right customer? |
| 2.3 | Cancelled their order | `walkin.existsCancelled` | “{name}” cancelled their order. Is this the right customer? |
| 2.4 | Several orders | `walkin.many`, `walkin.choice` | Several orders have this name. Which one? · {name} · {quantity} portions |
| 3.8 | Saved | `voice.total`, `voice.from` | {name} = {quantity} portions · was {before} |

## Error Handling

| Error | Condition | Recovery |
|---|---|---|
| exists | Another phone created it | Ask the N2 question for that order |
| network / conflict / not_open | Save failed | Keep the form, show the error |

## Testing Strategy

- **Unit (ported):** nameKey rules (titles only leading, accents count), findMatches, every step of the flow, command id reuse.
- **E2E (Supabase Local, fake recogniser):** new name → form → save → new row and ✓; existing name → question → Yes → edit form → save; Say again closes.
