# ADR-0013: Number a capability's spec files in reading order

- Status: accepted
- Date: 2026-12-04

## Context and Problem Statement

Each capability folder has `requirements.md`, `design.md` and `tasks.md`. File browsers sort them by name, which puts design first and requirements second. Readers should meet them in the order they are written and read: requirements, then design, then tasks.

## Considered Options

- Prefix each file with its phase number: `1.requirements.md`, `2.design.md`, `3.tasks.md`.
- Keep the names and rely on the structure in WRITING-RULES.

## Decision Outcome

Chosen option: **prefix with the phase number**. Every folder shows the three files in reading order.

### Delta

| Where | Change |
|---|---|
| all seven capabilities | RENAMED `requirements.md` → `1.requirements.md`, `design.md` → `2.design.md`, `tasks.md` → `3.tasks.md`. No content or ID changes. |
| `.specsmd/simple/` | MODIFIED: the path schema, state detection, skills and templates use the new names. The skill files themselves keep their names. |
| specs, architecture view, READMEs, PLAN.md, spike comments | MODIFIED: references use the new names. ADRs are unchanged. |

### Consequences

- Good: the reading order is visible in every capability folder.
- Bad: `.specsmd/simple/` now differs from the specsmd release (0.1.74) in its file names. Reinstalling or upgrading specsmd must keep these names, or it will treat every capability as not started.
- Neutral: ADRs written before this one name the old files.
