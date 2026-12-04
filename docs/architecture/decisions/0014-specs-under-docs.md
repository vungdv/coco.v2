# ADR-0014: Keep the product view and the writing rules under `docs/`, beside the architecture view

- Status: accepted
- Date: 2026-12-04

## Context and Problem Statement

ADR-0012 split the documentation into a product view (`specs/`) and an architecture view (`docs/architecture/`). The two views sat in different top-level folders, so a reader had no single place to start, and the links between them crossed the repository root (ADR-0012, Consequences).

## Considered Options

- Move `specs/` to `docs/specs/`, beside `docs/architecture/`, and the writing rules, which govern both views, to `docs/`.
- Keep `specs/` at the root.

## Decision Outcome

Chosen option: **move to `docs/`**. All documentation is under `docs/`: one folder per view, and `WRITING-RULES.md` beside them because it covers both. Each capability folder and every file in it is unchanged.

### Delta

| Where | Change |
|---|---|
| `specs/` | MOVED to `docs/specs/`. No content or ID changes. |
| `specs/WRITING-RULES.md` | MOVED to `docs/WRITING-RULES.md`. The structure tree shows both views and the rules under `docs/`. |
| `.specsmd/simple/` | MODIFIED: the path schema, scan path, state detection, skills and templates use `docs/specs/` and `docs/WRITING-RULES.md`. |
| `.claude/` specsmd agent and command | MODIFIED: scan `docs/specs/`. |
| architecture view, READMEs, PLAN.md, site, e2e and spike comments | MODIFIED: references use `docs/specs/`. ADRs are unchanged. |

### Consequences

- Good: both views and the rules for writing them are under `docs/`, and links between them stay inside it. `docs/specs/` holds only the map and the capabilities.
- Bad: `.specsmd/simple/` now differs from the specsmd release in its root folder as well as its file names (ADR-0013). Reinstalling or upgrading specsmd must keep `docs/specs/`, or it will find no specs.
- Neutral: ADRs written before this one name `specs/` and `specs/WRITING-RULES.md`.
