# ADR-0006: A client-made Command_Id makes retried writes apply once

- Status: accepted
- Date: 2026-12-03

## Context and Problem Statement

Writes are retried on a weak connection (Q-REL-1). A retry, or a second tap on Save, must not change an order twice (Q-REL-2).

## Considered Options

- The client makes a UUID per command and sends it with every attempt. The RPC stores it once and answers `replayed` to repeats.
- Retry without a key, and detect duplicates afterwards.
- Never retry writes.

## Decision Outcome

Chosen option: **a client-made Command_Id**, the same pattern as the `Idempotency-Key` HTTP header. coco's `apply_order_command` and `add_order` RPCs already support it.

### Consequences

- Good: retries are safe, and `replayed` counts as success.
- Bad: the same id with other content is a `conflict` that the chef must see (row-commands 5.5).
