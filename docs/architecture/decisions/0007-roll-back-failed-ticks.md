# ADR-0007: A failed delivered tick rolls back instead of queueing offline

- Status: accepted
- Date: 2026-12-03

## Context and Problem Statement

spec.md M7 described queueing ticks made offline, but coco never built it. coco disables checkboxes offline and rolls back a tick that fails after retries.

## Considered Options

- Roll back and tell the chef (coco's code).
- Queue the tick offline and sync it later (spec.md M7).

## Decision Outcome

Chosen option: **roll back**, following ADR-0002. A queued tick could be replayed after another phone has changed the order, and two people might deliver the same order.

### Consequences

- Good: the screen never shows a tick the server doesn't have (Q-REL-5).
- Bad: no ticking without a signal (orders 7.2).
