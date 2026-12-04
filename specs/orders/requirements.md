# Orders: requirements

## Introduction

The orders screen shows what the kitchen must deliver on one day and lets staff tick orders off as delivered. Orders arrive from other systems (Zalo, the Assistant, staff commands) as Lines that are never changed afterwards; the screen shows one row per customer order with its total and its Lines. It keeps working on a weak connection and updates live when another phone or system changes an order.

- **Users:** the chef, who plans and cooks the day; helpers, who deliver and tick orders.
- **Source of truth:** coco at commit 757badda (App.vue, useOrders.ts, useRoute.ts, OrderTable.vue, lib/orders.ts, lib/date.ts) and spec.md §5–§7, spec.v2.md §5–§6. Where they disagree, the code wins (ADR-0002): the header is a date bar with ‹ › buttons (not a "Pick date" button), and failed ticks roll back instead of queueing offline (ADR-0007).
- **Constraints:** other systems write the Orders and Lines; this capability only reads them and sets delivered (Q-CMP-3). Phones lose signal in the kitchen's basement (Q-REL-3). Other capabilities act on its rows only through the published row data and DOM events (ADR-0005).
- **Non-goals:** creating or changing orders (other capabilities and systems do that); ticking while offline (ADR-0007).

## Glossary

- **Orders_View**: the date bar, the stats, the order list and its states.
- **Order**: one customer's order for one Business_Day. Its total is the sum of its Lines' changes in portions.
- **Line**: one change to an Order that is never edited afterwards: add, reduce, set, cancel, delete or note, with a change in portions, a message and a time.
- **Open_Order**: an Order that is not delivered and has a total above 0.
- **Cancelled_Order**: an Order that is not delivered and has a total of 0 or less.
- **Selected_Date**: the Business_Day on screen, kept in the page address.
- **Business_Day**: a calendar date in Vietnam time.
- **Change_Feed**: the Backend's live changes to the orders of the Selected_Date.
- **Load_Limit**: the most Orders loaded for one day; far above the busiest day, so it never hides a real Order.
- **Highlight_Time**: how long a changed row stays highlighted; long enough to find it with the eye, short enough not to distract.

## Requirements

### Requirement 1: Choose the day

**User Story:** As a chef, I want to see today's orders by default and move to other days, so that I can prepare and check deliveries.

#### Acceptance Criteria

1. WHEN the Orders_View opens without a valid date in the page address, THE Orders_View SHALL show today's Business_Day (00:30 on 22 Nov in Vietnam is 22 Nov, S5).
2. THE Orders_View SHALL show the weekday, and "· Today" when the Selected_Date is today, above the short date (e.g. "Nov 23, 2026").
3. WHEN the user taps ‹ or ›, THE Orders_View SHALL move the Selected_Date one day back or forward.
4. WHEN the user picks a date in the phone's date picker, THE Orders_View SHALL show that date.
5. WHEN the Selected_Date changes, THE Orders_View SHALL keep it in the page address, so that the page can be bookmarked and refreshed (S28).
6. WHILE the Selected_Date is not today, THE Orders_View SHALL show "← Back to today", which returns to today.

### Requirement 2: The order list

**User Story:** As a chef, I want one clear row per customer, so that I know what to cook and deliver.

#### Acceptance Criteria

1. THE Orders_View SHALL show one row per Order of the Selected_Date, up to the Load_Limit, with the columns NAME, QTY. and MESSAGE.
2. THE Orders_View SHALL sort Open_Orders first, then delivered Orders, then Cancelled_Orders, each group by the time of its first Line, oldest first.
3. THE Orders_View SHALL show under the name the time of the first Line.
4. WHEN an Order has exactly one add Line and that Line did not come from voice, THE Orders_View SHALL show only that Line's message.
5. WHEN an Order has any other Lines, THE Orders_View SHALL list every Line with its mark ("+5", "−2", "=3", "✕", "✎"), its message and its time, and a mic icon for Lines that came from voice.
6. THE Orders_View SHALL show a Cancelled_Order muted, with "· Cancelled" after the name and its checkbox disabled.
7. WHEN the user taps a row, THE Orders_View SHALL expand or collapse its text.
8. THE Orders_View SHALL wrap long names and messages inside the row without horizontal scrolling (S7).

### Requirement 3: Stats

**User Story:** As a chef, I want to know how many orders and portions are left, so that I can plan the day.

#### Acceptance Criteria

1. THE Orders_View SHALL show "Orders R/N" where N counts Orders with a total above 0 and R counts those not delivered.
2. THE Orders_View SHALL show "Portions S/M" where M sums the totals above 0 and S sums those not delivered.
3. THE Orders_View SHALL NOT count Cancelled_Orders or Lines in either number (V16: open 5 and 2, delivered 3, one cancelled → Orders 2/3, Portions 7/10).

### Requirement 4: Loading states

**User Story:** As a chef on a weak connection, I want to see the last known list at once, so that I don't wait.

#### Acceptance Criteria

1. WHEN a day was loaded before on this device, THE Orders_View SHALL show the saved list at once and refresh it in the background.
2. WHILE a day that was never loaded on this device is loading, THE Orders_View SHALL show placeholder rows.
3. IF loading still fails after the automatic retries and there is no saved list, THEN THE Orders_View SHALL tell the chef the orders could not be loaded and offer a "Retry" button.
4. WHEN the day has no Orders, THE Orders_View SHALL tell the chef there are no orders for the day and show the stats as 0/0.

### Requirement 5: Mark delivered

**User Story:** As a helper, I want to tick an order when it leaves the kitchen, so that everyone sees what is left.

#### Acceptance Criteria

1. WHEN the user ticks an Order's checkbox, THE Orders_View SHALL show it as delivered at once, mark it "· pending" and move it below the Open_Orders.
2. WHEN the Backend confirms, THE Orders_View SHALL remove the "pending" mark.
3. IF the Backend still fails after the automatic retries, THEN THE Orders_View SHALL put the checkbox back and show a Toast saying the change was not saved and to try again (S10).
4. WHEN the user taps the same checkbox twice quickly, THE Orders_View SHALL end in the state of the last tap (S12).
5. WHEN the user unticks a delivered Order, THE Orders_View SHALL move it back among the Open_Orders (S9).
6. THE Orders_View SHALL let screen-reader users tell which customer each checkbox marks delivered.

### Requirement 6: Live updates

**User Story:** As a helper, I want changes from other phones and systems to appear without reloading, so that two of us never deliver the same order.

#### Acceptance Criteria

1. WHILE the page is visible, THE Orders_View SHALL follow the Change_Feed of the Selected_Date and reload the day when it reports a change.
2. WHEN the page is hidden, THE Orders_View SHALL stop following the Change_Feed.
3. WHEN the page becomes visible again, THE Orders_View SHALL reload the day and follow the Change_Feed again (S32).
4. WHEN the Selected_Date changes, THE Orders_View SHALL stop following the old date's changes.
5. WHEN a reload arrives while a tick is not yet confirmed, THE Orders_View SHALL keep the pending state of that Order.

### Requirement 7: Offline

**User Story:** As a helper in a basement with no signal, I want to see the last list and not lose taps, so that I am not misled.

#### Acceptance Criteria

1. WHILE the phone is offline, THE Orders_View SHALL tell the chef they are offline and that the list is the last one loaded.
2. WHILE the phone is offline, THE Orders_View SHALL disable the checkboxes.
3. WHEN the phone comes back online, THE Orders_View SHALL reload the day.

### Requirement 8: Highlight a changed order

**User Story:** As a chef, I want the order I just changed to stand out, so that I can check the result.

#### Acceptance Criteria

1. WHEN another feature reports that an Order on screen changed, THE Orders_View SHALL highlight its row for the Highlight_Time.
2. WHEN another feature reports that an Order on screen changed, THE Orders_View SHALL scroll its row into the middle of the screen.

## Quality

The ISO/IEC 25010 walk (WRITING-RULES §4). The scenarios are in `docs/architecture/quality/`.

| Characteristic | Requirements |
|---|---|
| Functional suitability | The requirements above. `design.md`, Testing Strategy, maps each criterion to its tests and names those without one. |
| Performance efficiency | Q-PERF-1, Q-PERF-2 |
| Compatibility | Q-CMP-1, Q-CMP-2, Q-CMP-3 |
| Interaction capability | Q-UX-1, Q-UX-2, Q-UX-3 |
| Reliability | Q-REL-1, Q-REL-3, Q-REL-4, Q-REL-5 |
| Security | Q-SEC-1, Q-SEC-3, Q-SEC-5, Q-SEC-6 |
| Maintainability | Q-MNT-1, Q-MNT-2, Q-MNT-3, Q-MNT-4 |
| Flexibility | Not applicable: runs wherever the app shell runs |
| Safety | Not applicable: the app controls no equipment. A wrong order is a business loss, covered by reliability. |
