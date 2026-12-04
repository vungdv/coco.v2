# Orders Design Document

## Overview

The orders feature is one view element, `<bpb-orders-view>`, backed by an `ordersStore` and the pure `orders/domain` module. The domain code is coco's `lib/orders.ts` (normalise, sort, summarise, line labels) and `lib/date.ts`, moved without behaviour changes. The store keeps one day's orders: it caches them (stale-while-revalidate), applies optimistic toggles and follows the Change_Feed. All data goes through the backend facade's published contracts: the `orders` select, the `set_delivered` RPC and the change feed.

## Architecture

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

- `parse(hash) → date` (invalid → today), `setDate(d)` writes `#/?date=YYYY-MM-DD` (R1.5); listens to `hashchange`; dispatches `bpb:date-changed`.
- The date picker (R1.4) is a native `<input type="date">` laid over the date text.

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
- Each row: checkbox (`aria-label` `orders.markDelivered`, "Mark {name} delivered", R5.6), name + "Cancelled"/"pending" tags + time (`HH:mm`), quantity, message or lines. Voice lines are those with `source = 'voice'`.
- Row click toggles `.open`. The `.slide` wrapper is the extension point that row-commands uses for the swipe tray.
- Listens to `bpb:order-changed` (R8): adds `.hl` for `HIGHLIGHT_MS` and `scrollIntoView({ block: 'center' })`.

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
| Load a day (R2, R4) | `GET /rest/v1/orders?select=id,customer_name,delivery_date,delivered,delivered_at,created_at,order_lines(id,op,quantity,requested_quantity,message,placed_at,source)&delivery_date=eq.{date}&deleted_at=is.null&order=created_at&limit={ORDERS_LIMIT}` |
| Mark delivered (R5) | `POST /rest/v1/rpc/set_delivered {p_id uuid, p_delivered bool}` |
| Change_Feed (R6) | Realtime `postgres_changes` on `orders` filtered by `delivery_date=eq.{date}` |
| Highlight (R8) | DOM event `bpb:order-changed {orderId}` on `window`, sent by other features |
| Date changed | DOM event `bpb:date-changed {date}` on `window`, sent by this feature |
| Row contract for other features | `.slide[data-slide=id] > .row[data-id][data-name][data-quantity][data-delivered]` |

**Cache:** `localStorage['bpb:orders:{date}']` = `Order[]` (also reads the old v1 shape, as coco does).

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

- **Unit (ported from coco):** normalise (v1 shape), sort, summarise (V16), lineLabel, showLines, date helpers.
- **E2E (Supabase Local, both spikes):** S1 sort and stats; S3 date change and URL; Back to today; S8/S9 toggle and persistence after reload; row expand; offline banner and disabled checkboxes; empty day; highlight from `bpb:order-changed`; S7 long text without horizontal scroll.
- **E2E (Supabase Local; failures injected with `page.route`):** the list request has the contract's query; `set_delivered` is called with `p_id`/`p_delivered`; S10 rollback and toast when it fails.
