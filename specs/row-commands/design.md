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
- `createSwipe(trayPx, startOpen)` → `{ start, move → { axis, offset }, end → keepOpen }`. The axis locks once the finger has moved `LOCK_PX`; a release at `OPEN_PX` or further keeps the Tray open.
- `createConfirm(onChange, timers)` → `{ tap(key) → 'armed' | 'confirmed', reset() }`; disarms after `CONFIRM_MS`.
- `clampQuantity`, `canSave`, `outcome(ApplyResult)`, `rowResultText(result, t)`, `visibleResults(list, now)`

### rowTracker

- `apply(order, op, quantity)`: one in flight per order (`busy`), new Command_Id, `retry(() => rpc('apply_order_command', …), SEND_TRIES, SEND_BACKOFF_MS)`, maps the answer with `outcome`.
- **Command_Id**: a UUID (`crypto.randomUUID()`) made for one Command. Every retry of that Command sends the same id, and the RPC answers `replayed` instead of storing a second line; this is how R4.1 and R4.2 are met.
- `dismiss(id)`, `report(result)` (for walk-in and notes later).

### rowCommandsStore (`EventTarget`)

- `results` (visible), `busy: Set<orderId>`, ticking every `TICK_MS` while results are shown so successes fade.
- After a successful `set`/`cancel`: dispatch `bpb:order-changed`.

### `<bpb-row-commands>`

- Pointer handlers on `document` (`pointerdown` capture to close on outside taps; `pointermove`/`pointerup` on rows), `scroll` closes.
- Tray: one `<div class="tray">` with `<button>`s, inserted into the open `.slide`; armed label from `createConfirm`.
- Keyboard way in (R1.8): a `button.cmd-open` per row, named `row.commands` ("Commands for {name}"), visually hidden until focus; activating it toggles the Tray.
- Each Tray button is `BUTTON_PX` wide, so the Tray is `actionsFor(order).length × BUTTON_PX`.

### `<bpb-edit-sheet>`

- A native `<dialog>` opened with `showModal()`: stepper, number input (`inputmode=numeric`, `min=0`, `max=MAX_QUANTITY`), preview, Close/Save. Escape is the dialog's own `cancel` event.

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

## Contracts

| Use | Contract |
|---|---|
| Send a Command (R4) | `POST /rest/v1/rpc/apply_order_command {p_order_id, p_op, p_quantity, p_command_id}` with the staff JWT → `ApplyResult`. Unchanged. `p_op` is `set` (with `p_quantity`), `cancel` or `delete` (`p_quantity` null). |
| Status → criterion | `created`, `replayed` → R5.2 (a replay is a success: applied once); `not_open`, `no_open_order` → R5.4; `conflict` → R5.5; all attempts throw → R5.6 |
| Read the order on a row | `.slide[data-slide=id] > .row[data-id][data-name][data-quantity][data-delivered]`, written by orders |
| Order changed (R5.9) | DOM event `bpb:order-changed {orderId}` on `window` |
| Close on date change (R1.5) | DOM event `bpb:date-changed {date}` on `window`, from orders |
| Results from other features | DOM event `bpb:row-result {result}` on `window` (walk-in, order-notes) |

## Tuning Values

| Name | Value | Criteria | Why / source | Code constant |
|---|---|---|---|---|
| Open_Threshold | 40 px | 1.1, 1.2 | Common swipe-action feel; coco | `OPEN_PX` |
| Direction lock | 10 px | 1.3 | Lets vertical scroll win early (v4 R14) | `LOCK_PX` |
| Tray button width | 72 px | — (visual) | Above the touch-target minimum | `BUTTON_PX` (the Tray sets `--tray-btn` from it for `.tray-btn`) |
| Confirm_Window | 3 s | 3.2, 3.3 | Enough time for a second tap (v4 R5) | `CONFIRM_MS` |
| Send attempts | 3 | 4.2, 5.6 | Rides out a short signal drop (v4 R10) | `SEND_TRIES` |
| Send backoff base | 400 ms | 4.2 | Same as the shared default | `SEND_BACKOFF_MS` |
| Success_Time | 5 s | 5.3 | Readable at a glance; coco | `DONE_VISIBLE_MS` |
| Result_Limit | 2 | 5.8 | Keeps the order list in view on a phone; coco | `MAX_RESULTS` |
| Fade tick | 500 ms | 5.3 | How often the bar rechecks for faded successes | `TICK_MS` (row-commands/store) |

All constants are in `row-commands/domain/row-commands` unless another module is named. The 0–999 bound (R2.2) is a business rule, kept in requirements; its constant is `MAX_QUANTITY`.

## Messages

| Criterion | Meaning | Key | English |
|---|---|---|---|
| 1.8 | Keyboard button name | `row.commands` | Commands for {name} |
| 2.1 | Current total | `row.current` | now {quantity} portions |
| 2.3 | Preview | `row.preview` | = {quantity} portions (was {before}) |
| 2.4 | Zero cancels | `row.previewZero` | = 0 · the order will be cancelled |
| 3.1 | Armed labels | `row.confirmCancel`, `row.confirmDelete` | Cancel?, Delete? (vi: Huỷ?, Xoá?) |
| 5.1 | Being sent | `row.sending` | Sending… |
| 5.2 | New total / was / cancelled / deleted | `voice.total`, `voice.from`, `voice.cancelled`, `voice.deleted` | {name} = {quantity} portions · was {before} · Cancelled {name}'s order · Deleted {name}'s order |
| 5.4 | Already delivered or deleted | `row.notOpen` | Order already delivered or deleted |
| 5.5 | Command already used | `row.conflict` | This command was already used |
| 5.6 | Could not send | `row.sendFailed` | Couldn't send, try again |

## Error Handling

| Error | Condition | Recovery |
|---|---|---|
| Network | `SEND_TRIES` attempts fail | ⚠ `row.sendFailed` until dismissed |
| not_open / no_open_order | Delivered or deleted meanwhile | ⚠ `row.notOpen` |
| conflict | Command_Id reused with other values | ⚠ `row.conflict` |
| Double tap | Command in flight | Ignored (busy) |

## Testing Strategy

- **Unit (ported from coco):** direction lock and Open_Threshold, each just under and at the constant; confirmation arm, confirm, reset, and the Confirm_Window just before and at its end; stepper bounds; Save disabled at the same total; outcome and text mapping; Success_Time and Result_Limit; tracker busy, `SEND_TRIES` attempts, retry with the same id. Tests import the constants above, so their names carry no values.
- **E2E (Supabase Local, both spikes):** slide opens the tray (v4 R14) and vertical drag doesn't; one tray at a time; delivered row doesn't slide; cancelled row has no Huỷ (v4 R7); Sửa 8 → 6 → Save (v4 R1, R2); Save disabled at the same total (v4 R4); Huỷ needs two taps (v4 R5); Xoá removes the row (v4 R6); keyboard button opens the tray.
- **E2E (Supabase Local; failures injected with `page.route`):** request body `{p_order_id, p_op, p_quantity, p_command_id}`; a failed first attempt is retried with the same `p_command_id`; `not_open` shows the warning.
