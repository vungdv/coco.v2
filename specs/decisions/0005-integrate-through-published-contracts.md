# ADR-0005: Capabilities integrate only through published contracts

- Status: accepted
- Date: 2026-12-03

## Context and Problem Statement

Row commands, order notes and walk-in act on order rows that the orders capability renders. Voice commands hands names to walk-in. How do they cooperate without importing each other's code?

## Considered Options

- Published contracts: Backend RPCs and tables, DOM events on `window` (`bpb:*`), and the row data attributes written by orders. The app shell is the composition root.
- Direct imports of other capabilities' stores.

## Decision Outcome

Chosen option: **published contracts**, as AGENTS.md P2.2 requires. Each `design.md` lists the contracts it sends and uses. See Q-MNT-2.

### Consequences

- Good: a capability can change internally without touching others.
- Bad: contracts are strings (event names, data attributes), so contract tests must cover them.
