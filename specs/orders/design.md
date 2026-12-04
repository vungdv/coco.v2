# Orders: design

## Overview

The orders feature is one view element, `<bpb-orders-view>`, backed by an `ordersStore` and the pure `orders/domain` module. The domain code is coco's `lib/orders.ts` (normalise, sort, summarise, line labels) and `lib/date.ts`, moved without behaviour changes. The store keeps one day's orders: it caches them (stale-while-revalidate), applies optimistic toggles and follows the Change_Feed. All data goes through the backend facade's published contracts: the `orders` select, the `set_delivered` RPC and the change feed.

## Architecture (C4 component level)

```mermaid
graph TD
  view["&lt;bpb-orders-view&gt;"] --> datebar["&lt;bpb-date-bar&gt;"]
  view --> stats[stats dl]
  view --> table["&lt;bpb-order-table&gt;"]
  table --> row[row template]
  view -->|subscribe 'change'| store[ordersStore]
  store --> domain[orders/domain]
  store --> backend[shared/backend]
  backend -->|GET orders, rpc set_delivered, realtime| DB[(Supabase)]
  hash[location.hash] <--> route[dateRoute]
  route --> store
  win((window)) -->|bpb:order-changed| table
  route -->|bpb:date-changed| win
```

**Key principles:** one store per feature; pure domain; the row markup is a `<template>` filled with `textContent`; rows are updated by key so the row element (and the swipe tray placed on it by row-commands) survives a refresh.

## Components and Interfaces

### dateRoute

- `parse(hash) → date` (invalid → today), `setDate(d)` writes `#/?date=YYYY-MM-DD` (1.5); listens to `hashchange`; dispatches `bpb:date-changed`.
- The date picker (1.4) is a native `<input type="date">` laid over the date text.

### ordersStore (`EventTarget`)

```typescript
interface OrdersState {
  date: string;
  orders: Order[];          // sorted
  summary: Summary;
  loading: boolean;         // skeleton
  error: MessageKey | null; // 'orders.loadFailed'
  online: boolean;
}
interface OrdersStore extends EventTarget {
  state: OrdersState;
  setDate(date: string): void;      // load + resubscribe
  reload(): Promise<void>;
  toggle(id: string): Promise<void>; // optimistic, last tap wins
  start(): void; stop(): void;       // online/offline/visibility listeners
}
```

- `load(showSkeleton)`: cache → state; `retry(listOrders, LOAD_TRIES)`; a newer load wins (sequence number); keeps pending toggles; writes the cache.
- `toggle(id)`: version per id; optimistic `delivered`, `delivered_at`, `pending`; `retry(rpc('set_delivered', {p_id, p_delivered}), TOGGLE_TRIES, TOGGLE_BACKOFF_MS)`; rollback + `bpb:toast` `orders.updateFailed` on failure if still the latest tap.

### `<bpb-orders-view>`

- Offline banner, `<bpb-date-bar>`, "Back to today", stats, then skeleton (`SKELETON_ROWS` placeholder rows) / error + Retry / empty / `<bpb-order-table>`.

### `<bpb-order-table>`

- `role="table"` card, header row, one `div.slide[data-slide=id] > div.row[data-id=id]` per order via `renderList`.
- Each row: checkbox (`aria-label` `orders.markDelivered`, "Mark {name} delivered", 5.6), name + "Cancelled"/"pending" tags + time (`HH:mm`), quantity, message or lines. Voice lines are those with `source = 'voice'`.
- Row click toggles `.open`. The `.slide` wrapper is the extension point that row-commands uses for the swipe tray.
- Listens to `bpb:order-changed` (8): adds `.hl` for `HIGHLIGHT_MS` and `scrollIntoView({ block: 'center' })`.

## Data Models

```typescript
type LineOp = 'add' | 'reduce' | 'set' | 'cancel' | 'delete' | 'note';
interface OrderLine {
  id: string; op: LineOp;
  quantity: number;                 // signed delta
  requested_quantity: number | null;
  message: string;
  placed_at: string;                // ISO
  source?: string;                  // 'voice' | 'staff' | integration
}
interface Order {
  id: string; customer_name: string; delivery_date: string;
  delivered: boolean; delivered_at: string | null; created_at: string;
  lines: OrderLine[];               // placed_at ascending
  quantity: number;                 // sum of deltas
  placed_at: string;                // first line's time
  pending?: boolean;                // optimistic toggle in flight
}
interface Summary { orders: number; ordersLeft: number; portions: number; portionsLeft: number }
```

## Contracts

Unchanged Supabase data model, owned by coco:

| Use | Contract |
|---|---|
| Load a day (2, 4) | `GET /rest/v1/orders?select=id,customer_name,delivery_date,delivered,delivered_at,created_at,order_lines(id,op,quantity,requested_quantity,message,placed_at,source)&delivery_date=eq.{date}&deleted_at=is.null&order=created_at&limit={ORDERS_LIMIT}` |
| Mark delivered (5) | `POST /rest/v1/rpc/set_delivered {p_id uuid, p_delivered bool}` |
| Change_Feed (6) | Realtime `postgres_changes` on `orders` filtered by `delivery_date=eq.{date}` |
| Highlight (8) | DOM event `bpb:order-changed {orderId}` on `window`, sent by other features |
| Date changed | DOM event `bpb:date-changed {date}` on `window`, sent by this feature |
| Row contract for other features | `.slide[data-slide=id] > .row[data-id][data-name][data-quantity][data-delivered]` |

**Cache:** `localStorage['bpb:orders:{date}']` = `Order[]`, with the key prefixed by the page path (app-shell design, Storage; Q-SEC-5). It also reads the old v1 shape, as coco does.

## Tuning Values

| Name | Value | Criteria | Why / source | Code constant |
|---|---|---|---|---|
| Load_Limit | 500 Orders | 2.1 | Far above the busiest day; caps a runaway query; coco | `ORDERS_LIMIT` (shared/backend/supabase) |
| Load attempts | 3 | 4.3 | Rides out a short signal drop before the error shows | `LOAD_TRIES` (orders/store) |
| Load backoff base | 400 ms | 4.3 | Shared default | `RETRY_BASE_MS` (shared/http) |
| Toggle attempts | 2 | 5.3 | A tick must feel instant; one quick retry, then roll back | `TOGGLE_TRIES` (orders/store) |
| Toggle backoff base | 300 ms | 5.3 | Keeps the rollback within about half a second | `TOGGLE_BACKOFF_MS` (orders/store) |
| Placeholder rows | 5 | 4.2 | Fills a phone screen without looking like data; coco | `SKELETON_ROWS` (orders/ui/bpb-orders-view) |
| Highlight_Time | 2.5 s | 8.1 | Long enough to find the row; coco | `HIGHLIGHT_MS` (orders/ui/bpb-order-table) |

## Messages

| Criterion | Meaning | Key | English |
|---|---|---|---|
| 4.3 | Orders could not be loaded | `orders.loadFailed` | Couldn't load orders. |
| 4.4 | No orders for the day | `app.empty` | No orders for this day. |
| 5.3 | Change not saved, try again | `orders.updateFailed` | Couldn't update. Try again. |
| 5.6 | Checkbox name | `orders.markDelivered` | Mark {name} delivered |
| 7.1 | Offline, last loaded list | `app.offline` | You're offline — showing last loaded data |

## Error Handling

| Error | Condition | Recovery |
|---|---|---|
| Load failed | `LOAD_TRIES` attempts fail, no cache | Error + Retry |
| Load failed | `LOAD_TRIES` attempts fail, cache shown | Keep the cache silently |
| Toggle failed | `TOGGLE_TRIES` attempts fail | Rollback + toast `orders.updateFailed` |
| Offline | `navigator.onLine === false` | Banner, checkboxes disabled, reload on `online` |
| Socket suspended | Page hidden (iOS) | Unsubscribe; on visible reload + resubscribe |

## Testing Strategy

| Level | Given / When / Then | Verifies |
|---|---|---|
| Unit `normalize` | Given a cache in the old v1 shape, then it reads as `Order[]` | 4.1 |
| Unit `sortOrders` | Given open, delivered and cancelled Orders, then open come first, then delivered, then cancelled, each oldest first | 2.2 |
| Unit `summarize` | Given open 5 and 2, delivered 3 and one cancelled (V16), then Orders 2/3 and Portions 7/10 | 3.1, 3.2, 3.3 |
| Unit `lineLabel`, `showLines` | Given one add Line not from voice, then only its message shows; otherwise every Line shows with its mark and the mic for voice | 2.4, 2.5 |
| Unit `date` | Given 00:30 on 22 Nov in Vietnam, then the default day is 22 Nov (S5) | 1.1 |
| E2E | Given the sample day, when it shows, then the rows are sorted and the stats match (S1) | 2.1, 2.2, 3.1, 3.2 |
| E2E | When the date changes with ‹ ›, the picker, or "Back to today", then the list and the page address follow (S3) | 1.3, 1.4, 1.5, 1.6 |
| E2E | When a row is tapped, then its text expands | 2.7 |
| E2E | Given long names and messages, then nothing scrolls sideways (S7) | 2.8 |
| E2E | When an Order is ticked, then it moves below the Open_Orders and stays ticked after a reload; unticked, it moves back (S8, S9) | 5.1, 5.2, 5.5 |
| E2E | Given a second tab, when the first ticks an Order, then the second shows it | 6.1 |
| E2E | Given the phone goes offline, then the banner shows and the checkboxes are disabled | 7.1, 7.2 |
| E2E | Given a day with no Orders, then the empty message and 0/0 show | 4.4 |
| E2E | When `bpb:order-changed` names an Order on screen, then its row is highlighted and scrolled into view | 8.1, 8.2 |
| E2E (failure injected) | The list request has the contract's query; `set_delivered` gets `p_id` and `p_delivered` | Contracts |
| E2E (failure injected) | Given `set_delivered` keeps failing, when an Order is ticked, then the checkbox goes back and a Toast shows (S10) | 5.3 |

**No test yet:** 1.2, 2.3, 2.6, 4.2, 4.3, 5.4, 5.6, 6.2, 6.3, 6.4, 6.5, 7.3.
