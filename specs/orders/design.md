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
  backend -->|GET orders, rpc set_delivered, realtime| DB[(Supabase / demo)]
  hash[location.hash] <--> route[dateRoute]
  route --> store
  win((window)) -->|bpb:order-changed| table
  route -->|bpb:date-changed| win
```

**Key principles:** one store per feature; pure domain; the row markup is a `<template>` filled with `textContent`; rows are updated by key so the row element (and the swipe tray placed on it by row-commands) survives a refresh.

## Components and Interfaces

### dateRoute

- `parse(hash) → date` (invalid → today), `setDate(d)` writes `#/?date=d`; listens to `hashchange`; dispatches `bpb:date-changed`.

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

- `load(showSkeleton)`: cache → state; `retry(listOrders, 3)`; a newer load wins (sequence number); keeps pending toggles; writes the cache.
- `toggle(id)`: version per id; optimistic `delivered`, `delivered_at`, `pending`; `retry(rpc('set_delivered', {p_id, p_delivered}), 2, 300)`; rollback + `bpb:toast` on failure if still the latest tap.

### `<bpb-orders-view>`

- Offline banner, `<bpb-date-bar>`, "Back to today", stats, demo note, then skeleton / error + Retry / empty / `<bpb-order-table>`.

### `<bpb-order-table>`

- `role="table"` card, header row, one `div.slide[data-slide=id] > div.row[data-id=id]` per order via `renderList`.
- Each row: checkbox (`aria-label` "Mark {name} delivered"), name + "Cancelled"/"pending" tags + time, quantity, message or lines.
- Row click toggles `.open`. The `.slide` wrapper is the extension point that row-commands uses for the swipe tray.
- Listens to `bpb:order-changed`: adds `.hl` for 2.5 s and `scrollIntoView({ block: 'center' })`.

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

**Contract (unchanged Supabase data model):** `select id,customer_name,delivery_date,delivered,delivered_at,created_at,order_lines(id,op,quantity,requested_quantity,message,placed_at,source)` from `orders` where `delivery_date = date` and `deleted_at is null`, ordered by `created_at`, limit 500. `set_delivered(p_id uuid, p_delivered bool)`.

**Cache:** `localStorage['bpb:orders:{date}']` = `Order[]` (also reads the old v1 shape, as coco does).

## Error Handling

| Error | Condition | Recovery |
|---|---|---|
| Load failed | 3 attempts fail, no cache | Error + Retry |
| Load failed | 3 attempts fail, cache shown | Keep the cache silently |
| Toggle failed | 2 attempts fail | Rollback + toast "Couldn't update. Try again." |
| Offline | `navigator.onLine === false` | Banner, checkboxes disabled, reload on `online` |
| Socket suspended | Page hidden (iOS) | Unsubscribe; on visible reload + resubscribe |

## Testing Strategy

- **Unit (ported from coco):** normalise (v1 shape), sort, summarise (V16), lineLabel, showLines, date helpers.
- **E2E (demo mode, both spikes):** S1 sort and stats; S3 date change and URL; Back to today; S8/S9 toggle and persistence after reload; row expand; offline banner and disabled checkboxes; empty day; highlight from `bpb:order-changed`; S7 long text without horizontal scroll.
- **E2E (mocked Supabase):** the list request has the contract's query; `set_delivered` is called with `p_id`/`p_delivered`; S10 rollback and toast when it fails.
