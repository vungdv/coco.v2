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

## Data Models

```typescript
interface AddResult { status: 'created' | 'replayed' | 'conflict' | 'exists'; order: { id: string; customer_name: string; quantity: number } | null; line: { quantity: number } | null }
```

Contract: `POST /rest/v1/rpc/add_order {p_delivery_date, p_customer_name, p_quantity, p_command_id}` → `AddResult`. Unchanged.

## Error Handling

| Error | Condition | Recovery |
|---|---|---|
| exists | Another phone created it | Ask the N2 question for that order |
| network / conflict / not_open | Save failed | Keep the form, show the error |

## Testing Strategy

- **Unit (ported):** nameKey rules (titles only leading, accents count), findMatches, every step of the flow, command id reuse.
- **E2E (demo, fake recogniser):** new name → form → save → new row and ✓; existing name → question → Yes → edit form → save; Say again closes.
