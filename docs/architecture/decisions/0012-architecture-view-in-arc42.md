# ADR-0012: Move quality requirements, risks and ADRs to an arc42 architecture view

- Status: accepted
- Date: 2026-12-04
- Supersedes: ADR-0010, only where the quality catalogue and the ADRs live

## Context and Problem Statement

ADR-0010 put the quality catalogue and the ADRs in `specs/`, next to the capability folders. An architect had to sort them out from the capabilities before reading them, and nothing gave them a single entry point. The specsmd agent read `specs/{feature-name}/` as a feature, so it took `quality/` and `decisions/` for specs with no requirements (ADR-0010, Consequences). `risks.md` sat in `quality/` although risk is not an ISO/IEC 25010 characteristic.

## Considered Options

- An arc42 architecture view in `docs/architecture/`, with `specs/` holding the product map and the capabilities only.
- `specs/architecture/`: the same split, kept under `specs/`.
- Move the capabilities into `specs/capabilities/`.

## Decision Outcome

Chosen option: **`docs/architecture/` in arc42 order**. ISO/IEC/IEEE 42010 keeps an architecture description (concerns, views, decision rationale) apart from the requirements (ISO/IEC/IEEE 29148). arc42 has a numbered section for each of the three: §9 decisions, §10 quality requirements, §11 risks. `docs/architecture/decisions` is a common home for ADRs (adr-tools, Log4brains).

`specs/architecture/` would still be found by specsmd as a feature. `specs/capabilities/` would break the specsmd path schema and the `specs/<capability>` references in the spikes' code and tests.

### Delta

| Where | Change |
|---|---|
| `specs/quality/*.md` | MOVED to `docs/architecture/quality/`, unchanged |
| `specs/quality/risks.md` | MOVED to `docs/architecture/risks.md`, unchanged |
| `specs/decisions/` | MOVED to `docs/architecture/decisions/`. ADR-0010's status notes this ADR. |
| (new) `docs/architecture/README.md` | ADDED: arc42 index. The system context, quality table and decision table move here from `specs/README.md`. |
| `specs/README.md` | MODIFIED: product map only, with a link to the architecture view |
| `specs/WRITING-RULES.md` | MODIFIED: structure and paths |
| all seven capabilities | MODIFIED: paths to the quality scenarios. No requirement ID changes. |

### Consequences

- Good: an architect starts at one page in arc42 order. Every folder under `specs/` is a capability, so specsmd sees only real specs.
- Bad: the cross-references between capabilities and quality scenarios now span two top-level folders.
