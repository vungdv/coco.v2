# ADR-0004: Choose between no build and a thin build by measuring two spikes

- Status: proposed (decided from the scorecard)
- Date: 2026-12-03

## Context and Problem Statement

Under ADR-0003, the code can either run in the browser as written, or be written in TypeScript and bundled. Each choice changes walkability, type safety, config and the size budget (Q-PERF-1).

## Considered Options

- **A, no build:** `.js` ES modules with JSDoc types, `config.json` fetched at start.
- **B, thin build:** TypeScript (erasable syntax only) bundled by Vite, config set at build time.

## Decision Outcome

Pending. Both spikes implement the same specs and run the same e2e suite. The scorecard on the Pages site compares them. A follow-up ADR will record the choice and supersede this one.

### Consequences

- Specs must not depend on either option. Only `design.md` notes where A and B differ (config loading).
