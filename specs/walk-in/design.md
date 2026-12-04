# Walk-in: design

## Overview

Walk-in listens for `bpb:walk-in-name` (sent by the talk bar on a right swipe, with the heard words and the date). It matches the name against the orders on screen, which it reads from the orders table's published row data (`[data-id]`, `data-name`, `data-quantity`, `data-delivered`), never from the orders store. Then it shows a native `<dialog>` with the question, the list or a form. It saves through the `add_order` and `apply_order_command` RPCs and reports the result to the row result bar through `bpb:row-result`. The pure logic is coco's `lib/walkIn.ts` and `lib/nameMatch.ts`, moved unchanged.

## Architecture (C4 component level)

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
- Stored once (4.1): the flow keeps one Command_Id per form content and reuses it on a second save of the same content; the RPC answers `replayed`.
- The right swipe belongs to voice-commands (voice-commands 5); walk-in only listens for `bpb:walk-in-name`.

## Data Models

```typescript
interface AddResult { status: 'created' | 'replayed' | 'conflict' | 'exists'; order: { id: string; customer_name: string; quantity: number } | null; line: { quantity: number } | null }
```

## Contracts

| Use | Contract |
|---|---|
| Name handed over (1.1) | DOM event `bpb:walk-in-name {heard, date}` on `window`, sent by the talk bar (voice-commands 5.1) |
| New order (3.6) | `POST /rest/v1/rpc/add_order {p_delivery_date, p_customer_name, p_quantity, p_command_id}` → `AddResult`. Unchanged. |
| Edit (3.7) | `POST /rest/v1/rpc/apply_order_command {p_order_id, p_op: 'set', p_quantity, p_command_id}` → `ApplyResult` |
| Status → criterion | `created`, `replayed` → 3.8; `exists` → 4.2; `conflict`, `not_open`, network → 4.3 |
| Day_Orders | read from the orders table's row contract `.row[data-id][data-name][data-quantity][data-delivered]` |
| Result bar (3.8) | DOM event `bpb:row-result {result}` on `window`, shown by row-commands |
| Highlight | DOM event `bpb:order-changed {orderId}` on `window` |
| Close on date change (4.4) | DOM event `bpb:date-changed` on `window` |

## Tuning Values

None of its own; the swipe's Swipe_Threshold is in voice-commands.

The 1–999 and 0–999 bounds (3.2, 3.3) are business rules, kept in requirements; the constant is `MAX_QUANTITY` in `walk-in/domain/walk-in`, and the forms keep the number in bounds with `clampQuantity(n, min)`. The 1-second result target (3.8, F5) is an agreed outcome, also kept in requirements.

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

Unit tests are ported from coco. E2E runs on Supabase Local with a fake recogniser.

| Level | Given / When / Then | Verifies |
|---|---|---|
| Unit `nameKey`, `findMatches` | Titles are dropped only when leading; case and word order are ignored; accents count | 2.1, 2.2, 2.3, 2.4 |
| Unit `cleanName` | Given nothing but punctuation, then the name is empty | 1.3 |
| Unit `clampQuantity` | The New_Order_Form allows 1 to 999; the Edit_Form allows 0 to 999 | 3.2, 3.3 |
| Unit `createWalkIn` | Given no, one open, one cancelled or several matches, then the new form, the question, the cancelled question or the list | 2.1, 2.2, 2.3, 2.4 |
| Unit `createWalkIn` | Yes or a pick opens the Edit_Form; Say again closes | 2.5, 2.6 |
| Unit `createWalkIn` | Saving a new name that now matches asks the question; `exists` asks it for that order | 3.5, 4.2 |
| Unit `createWalkIn` | Saving the same content again reuses its Command_Id; a failed save keeps the form | 4.1, 4.3 |
| E2E | A new name → form with the name and 1 → Save adds a row and ✓ | 1.1, 2.1, 3.2, 3.6, 3.8 |
| E2E | An existing name → question → Yes → Edit_Form at the current total → Save changes the total | 2.2, 2.5, 3.3, 3.7 |
| E2E | Say again closes and saves nothing | 2.6 |

**No test yet:** 3.1, 3.4, 3.9, 4.4; trailing punctuation and extra spaces in 1.3; editing the name in 3.2 and the fixed name in 3.3; the 1-second bound of 3.8 (RISK-8).
