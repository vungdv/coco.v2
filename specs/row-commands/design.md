# Row Commands Design Document

## Overview

Row commands attach to the order rows without the orders feature knowing about them. `<bpb-row-commands>` (placed once by the app) uses **event delegation** on the document: it reads pointer events on any `.slide[data-slide]` row, moves the row with a CSS transform, and inserts its own Tray element into that `.slide`. The order data it needs (`id`, `customer_name`, `quantity`, `delivered`) is read from the `data-*` attributes the orders table writes on the row: that is the published row contract. Commands go to the `apply_order_command` RPC through the backend facade. The pure parts (gesture maths, confirmation timer, stepper bounds, outcome mapping) are coco's `lib/rowCommands.ts` and `lib/rowTracker.ts`, moved unchanged.

## Architecture

```mermaid
graph TD
  rc["&lt;bpb-row-commands&gt;"] -->|delegated pointer events| rows[".slide rows (orders feature)"]
  rc --> tray[tray template]
  rc --> sheet["&lt;bpb-edit-sheet&gt; (dialog)"]
  rc --> bar["&lt;bpb-row-results&gt;"]
  rc --> store[rowCommandsStore]
  store --> tracker[rowTracker]
  tracker --> domain[row-commands/domain]
  tracker --> backend[shared/backend rpc apply_order_command]
  store -->|bpb:order-changed| win((window))
  win -->|bpb:date-changed| rc
```

**Published row contract (written by the orders table):** `.slide[data-slide=id]` wraps `.row[data-id=id]` with `data-name`, `data-quantity`, `data-delivered` ("true"/"false"). The result bar's position is the element `<bpb-row-results>`, which the orders view leaves a slot for (`[data-slot=results]`).

## Components and Interfaces

### domain (pure, from coco)

- `actionsFor({ delivered, quantity }, extra = []) → RowOp[]`: `extra` lets order-notes put `note` in front without row-commands knowing about it
- `createSwipe(trayPx, startOpen)` → `{ start, move → { axis, offset }, end → keepOpen }` (LOCK 10 px, OPEN 40 px)
- `createConfirm(onChange, timers)` → `{ tap(key) → 'armed' | 'confirmed', reset() }` (3 s)
- `clampQuantity`, `canSave`, `outcome(ApplyResult)`, `rowResultText(result, t)`, `visibleResults(list, now)`

### rowTracker

- `apply(order, op, quantity)`: one in flight per order (`busy`), new Command_Id, `retry(() => rpc('apply_order_command', …), 3, 400)`, maps the answer with `outcome`.
- `dismiss(id)`, `report(result)` (for walk-in and notes later).

### rowCommandsStore (`EventTarget`)

- `results` (visible), `busy: Set<orderId>`, ticking every 500 ms while results are shown so successes fade.
- After a successful `set`/`cancel`: dispatch `bpb:order-changed`.

### `<bpb-row-commands>`

- Pointer handlers on `document` (`pointerdown` capture to close on outside taps; `pointermove`/`pointerup` on rows), `scroll` closes.
- Tray: one `<div class="tray">` with `<button>`s, inserted into the open `.slide`; armed label from `createConfirm`.
- "Commands for {name}" button: inserted by the orders table as `button.cmd-open` (visually hidden until focus); a click on it toggles the Tray.

### `<bpb-edit-sheet>`

- A native `<dialog>` opened with `showModal()`: stepper, number input (`inputmode=numeric`, 0–999), preview, Close/Save. Escape is the dialog's own `cancel` event.

## Data Models

```typescript
type RowOp = 'set' | 'cancel' | 'delete';  // 'note' is added by order-notes
type ApplyStatus = 'created' | 'replayed' | 'conflict' | 'no_open_order' | 'not_open';
interface ApplyResult { status: ApplyStatus; order: { id: string; quantity: number } | null; line: { quantity: number } | null }
interface RowResult {
  id: string;              // Command_Id
  orderId: string; name: string; op: RowOp;
  state: 'sending' | 'done' | 'failed';
  error?: 'not_open' | 'conflict' | 'network';
  total?: number; delta?: number;
  at: string;              // ISO, sent at
  doneAt?: number;
}
```

**Contract:** `POST /rest/v1/rpc/apply_order_command {p_order_id, p_op, p_quantity, p_command_id}` with the staff JWT → `ApplyResult`. Unchanged.

## Error Handling

| Error | Condition | Recovery |
|---|---|---|
| Network | 3 attempts fail | ⚠ "Couldn't send, try again" until dismissed |
| not_open / no_open_order | Delivered or deleted meanwhile | ⚠ "Order already delivered or deleted" |
| conflict | Command_Id reused with other values | ⚠ "This command was already used" |
| Double tap | Command in flight | Ignored (busy) |

## Testing Strategy

- **Unit (ported from coco):** direction lock and thresholds; confirmation arm, confirm, timeout and reset; stepper bounds; Save disabled at the same total; outcome and text mapping; tracker busy and retry with the same id.
- **E2E (demo, both spikes):** slide opens the tray (R14) and vertical drag doesn't; one tray at a time; delivered row doesn't slide; cancelled row has no Huỷ (R7); Sửa 8 → 6 → Save (R1, R2); Save disabled at the same total (R4); Huỷ needs two taps (R5); Xoá removes the row (R6); keyboard button opens the tray.
- **E2E (mocked Supabase):** request body `{p_order_id, p_op, p_quantity, p_command_id}`; a failed first attempt is retried with the same `p_command_id`; `not_open` shows the warning.
