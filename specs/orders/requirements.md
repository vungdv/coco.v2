# Requirements Document

## Introduction

The orders screen shows what the kitchen must deliver on one day and lets staff tick orders off as delivered. Orders arrive from other systems (Zalo, the Assistant, staff commands) as immutable lines; the screen shows one row per customer order with its total and its lines. It keeps working on a weak connection and updates live when another phone or system changes an order.

Source of truth: coco at commit `757badda` (`App.vue`, `useOrders.ts`, `useRoute.ts`, `OrderTable.vue`, `lib/orders.ts`, `lib/date.ts`) and spec.md §5–§7, spec.v2.md §5–§6. Where they disagree, this follows the code: the header is a date bar with ‹ › buttons (not a "Pick date" button), and failed toggles are rolled back, not queued offline (spec.md M7's queue was never built).

## Glossary

- **Orders_View**: the date bar, the stats, the order list and its states.
- **Order**: one customer's order for one Business_Day. Its total (`quantity`) is the sum of its lines' deltas.
- **Line**: one immutable change to an Order: `add`, `reduce`, `set`, `cancel`, `delete` or `note`, with a signed delta, a message and a time.
- **Open_Order**: an Order that is not delivered and has a total above 0.
- **Cancelled_Order**: an Order that is not delivered and has a total of 0 or less.
- **Selected_Date**: the Business_Day on screen, kept in the URL hash as `#/?date=YYYY-MM-DD`.
- **Business_Day**: a date in the `Asia/Ho_Chi_Minh` time zone.
- **Change_Feed**: Supabase Realtime changes on `orders` for the Selected_Date (in demo mode: the local DB's write events).

## Requirements

### Requirement 1: Choose the day

**User Story:** As a chef, I want to see today's orders by default and move to other days, so that I can prepare and check deliveries.

#### Acceptance Criteria

1. WHEN the Orders_View opens without a valid date in the URL, THE Orders_View SHALL show today's Business_Day (00:30 on 22 Nov in Vietnam is 22 Nov, S5).
2. THE Orders_View SHALL show the weekday, and "· Today" when the Selected_Date is today, above the short date (e.g. "Nov 23, 2026").
3. WHEN the user taps ‹ or ›, THE Orders_View SHALL move the Selected_Date one day back or forward.
4. WHEN the user picks a date in the native date input, THE Orders_View SHALL show that date.
5. WHEN the Selected_Date changes, THE Orders_View SHALL write it to the URL hash, so that the page can be bookmarked and refreshed (S28).
6. WHILE the Selected_Date is not today, THE Orders_View SHALL show "← Back to today", which returns to today.

### Requirement 2: The order list

**User Story:** As a chef, I want one clear row per customer, so that I know what to cook and deliver.

#### Acceptance Criteria

1. THE Orders_View SHALL show one row per Order with the columns NAME, QTY. and MESSAGE, at most 500 Orders per day.
2. THE Orders_View SHALL sort Open_Orders first, then delivered Orders, then Cancelled_Orders, each group by the time of its first Line, oldest first.
3. THE Orders_View SHALL show under the name the time of the first Line as `HH:mm`.
4. WHEN an Order has exactly one `add` Line that is not from voice, THE Orders_View SHALL show only that Line's message.
5. WHEN an Order has any other Lines, THE Orders_View SHALL list every Line with its mark (`+5`, `−2`, `=3`, `✕`, `✎`), its message and its time, and a mic icon for voice Lines.
6. THE Orders_View SHALL show a Cancelled_Order muted, with "· Cancelled" after the name and its checkbox disabled.
7. WHEN the user taps a row, THE Orders_View SHALL expand or collapse its text.
8. THE Orders_View SHALL wrap long names and messages inside the row without horizontal scrolling (S7).

### Requirement 3: Stats

**User Story:** As a chef, I want to know how many orders and portions are left, so that I can plan the day.

#### Acceptance Criteria

1. THE Orders_View SHALL show "Orders R/N" where N counts Orders with a total above 0 and R counts those not delivered.
2. THE Orders_View SHALL show "Portions S/M" where M sums the totals above 0 and S sums those not delivered.
3. THE Orders_View SHALL never count Cancelled_Orders or Lines in either number (V16: open 5 and 2, delivered 3, one cancelled → Orders 2/3, Portions 7/10).

### Requirement 4: Loading states

**User Story:** As a chef on a weak connection, I want to see the last known list at once, so that I don't wait.

#### Acceptance Criteria

1. WHEN a day was loaded before on this device, THE Orders_View SHALL show the cached list at once and refresh it in the background.
2. WHILE a day with no cache is loading, THE Orders_View SHALL show 5 skeleton rows.
3. IF loading fails after 3 attempts and there is no cache, THEN THE Orders_View SHALL show "Couldn't load orders." with a Retry button.
4. WHEN the day has no Orders, THE Orders_View SHALL show "No orders for this day." and the stats 0/0.

### Requirement 5: Mark delivered

**User Story:** As a helper, I want to tick an order when it leaves the kitchen, so that everyone sees what is left.

#### Acceptance Criteria

1. WHEN the user ticks an Order's checkbox, THE Orders_View SHALL show it as delivered at once, mark it "· pending" and move it below the Open_Orders.
2. WHEN the Backend confirms, THE Orders_View SHALL remove the "pending" mark.
3. IF the Backend fails after 2 attempts, THEN THE Orders_View SHALL put the checkbox back and show the toast "Couldn't update. Try again." (S10).
4. WHEN the user taps the same checkbox twice quickly, THE Orders_View SHALL end in the state of the last tap (S12).
5. WHEN the user unticks a delivered Order, THE Orders_View SHALL move it back among the Open_Orders (S9).
6. THE Orders_View SHALL label each checkbox "Mark {name} delivered".

### Requirement 6: Live updates

**User Story:** As a helper, I want changes from other phones and systems to appear without reloading, so that two of us never deliver the same order.

#### Acceptance Criteria

1. WHILE the page is visible, THE Orders_View SHALL listen to the Change_Feed of the Selected_Date and reload the day when it fires.
2. WHEN the page is hidden, THE Orders_View SHALL stop listening.
3. WHEN the page becomes visible again, THE Orders_View SHALL reload the day and listen again (S32).
4. WHEN the Selected_Date changes, THE Orders_View SHALL stop listening to the old date.
5. WHEN a reload arrives while a toggle is pending, THE Orders_View SHALL keep the pending state of that Order.

### Requirement 7: Offline

**User Story:** As a helper in a basement with no signal, I want to see the last list and not lose taps, so that I am not misled.

#### Acceptance Criteria

1. WHILE the browser is offline, THE Orders_View SHALL show "You're offline — showing last loaded data".
2. WHILE the browser is offline, THE Orders_View SHALL disable the checkboxes.
3. WHEN the browser comes back online, THE Orders_View SHALL reload the day.

### Requirement 8: Highlight a changed order

**User Story:** As a chef, I want the order I just changed to stand out, so that I can check the result.

#### Acceptance Criteria

1. WHEN a `bpb:order-changed` event names an Order on screen, THE Orders_View SHALL highlight its row for 2.5 seconds.
2. WHEN a `bpb:order-changed` event names an Order on screen, THE Orders_View SHALL scroll its row into the middle of the screen.
