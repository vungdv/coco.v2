# ADR-0010: Organise specs as a map, capabilities, a quality catalogue and ADRs

- Status: accepted; where the quality catalogue and the ADRs live is superseded by ADR-0012
- Date: 2026-12-04

## Context and Problem Statement

The specs were seven Simple Flow folders, one per bounded context. Nothing showed the whole product. Quality requirements were either missing or held in `app-shell` as if they were features, and decisions were spread through designs, README.md and PLAN.md. Specs must stay usable as the product grows and more people change it.

## Considered Options

- Living specs (`specs/WRITING-RULES.md`): a story map, capability folders, `quality/` by ISO/IEC 25010, and ADRs.
- Keep feature folders only, and add quality and decisions to each feature.

## Decision Outcome

Chosen option: **living specs**. Capability folders and their requirement IDs stay unchanged.

### Delta

| Capability | Change |
|---|---|
| (new) `README.md` | ADDED: product map and system context |
| (new) `quality/` | ADDED: Q-SEC-1…5, Q-REL-1…5, Q-PERF-1…2, Q-UX-1…4, Q-MNT-1…4, RISK-1…8 |
| (new) `decisions/` | ADDED: ADR-0001…0010, taken from README.md, PLAN.md and the designs |
| app-shell | REMOVED 3 → Q-UX-1, Q-UX-2 · REMOVED 6 → Q-REL-1 · REMOVED 7 → Q-MNT-1 · REMOVED 8 → Q-PERF-1, Q-MNT-3. The IDs are retired, not reused. |
| all seven | MODIFIED: Introduction gains non-goals; a Quality section adds the 25010 walk |
| row-commands | MODIFIED: spec.v4 trace tags read "v4 R14" so they can't be mistaken for row-commands 14 |

### Consequences

- Good: one page shows the product, and hidden quality needs have a home and a review trigger.
- Bad: the specsmd agent scans `specs/` for feature folders, so it sees `quality/` and `decisions/` as specs with no requirements.
