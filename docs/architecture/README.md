# Bếp Phương Bắc: architecture

The architect's view of the order screen, in the order of [arc42](https://arc42.org/)'s twelve sections. The product view (goals, users, story map, capabilities) is in [docs/specs/README.md](../specs/README.md). How both are written and changed is in [docs/WRITING-RULES.md](../WRITING-RULES.md).

A section that is short here points to where its content lives. arc42 is a checklist, not a template (WRITING-RULES §5).

## 1. Introduction and goals

The goal, the users and the story map are in [docs/specs/README.md](../specs/README.md). The top quality goals are the scenarios in §10, mainly Q-REL-2 (applied once), Q-UX-1 (one hand, any screen) and Q-SEC-1 (only staff).

## 2. Constraints

| Constraint | Source |
|---|---|
| Front end only. coco's data model, RPCs and row level security do not change. | ADR-0001 |
| Where coco's specs and code disagree, the code wins | ADR-0002 |
| Standard web platform (Custom Elements), no UI framework | ADR-0003, Q-MNT-3 |
| Capabilities integrate only through published contracts | ADR-0005, Q-MNT-2 |
| Project principles: standards first, vertical slices, observability by default | [AGENTS.md](../../AGENTS.md) |

## 3. Context and scope (C4 level 1)

Who and what the order screen works with. Yellow boxes are people, dark blue is this repo, and grey dashed boxes run outside it.

```mermaid
flowchart LR
  staff(["Chef and helpers"]) -->|read and change orders| app["Order screen<br/><small>this repo</small>"]
  owner(["Owner"]) -->|deploys, checks health,<br/>invites staff| app

  subgraph outsideBox ["Outside this repo"]
    db[("Supabase project<br/><small>coco's data model</small>")]
    speech["Browser speech recognition"]
    assistant["Assistant"]
    zalo["Zalo integration"]
  end

  app -->|Auth, REST, RPC, Realtime| db
  app -->|speech to text| speech
  assistant -->|claims voice commands,<br/>writes order lines| db
  zalo -->|writes order lines| db

  classDef person fill:#fff4d6,stroke:#c98a00,color:#3d2a00
  classDef key fill:#2f6fcf,stroke:#163d7a,stroke-width:3px,color:#ffffff
  classDef outside fill:#f3f3f3,stroke:#888888,stroke-dasharray:5 5,color:#333333
  classDef outsideGroup fill:none,stroke:#999999,stroke-dasharray:5 5
  class staff,owner person
  class app key
  class db,speech,assistant,zalo outside
  class outsideBox outsideGroup
```

The data model, its RPCs and its row level security belong to coco and do not change here (ADR-0001). Each capability's `2.design.md` lists the contracts it uses.

## 4. Solution strategy

The decisions that shape the solution are ADR-0003 (web platform), ADR-0004 (no build vs thin build, decided by spikes A and B against [build-choice-criteria.md](build-choice-criteria.md)), ADR-0005 (published contracts), ADR-0006 (Command_Id for exactly-once writes) and ADR-0007 (failed ticks roll back). See §9.

## 5. Building block view

One building block per capability (bounded context). Each `2.design.md` holds its C4 component view, contracts and tuning values.

| Capability | Design |
|---|---|
| app-shell | [2.design.md](../specs/app-shell/2.design.md): config, backend facade, http, telemetry, i18n, toast, events |
| auth | [2.design.md](../specs/auth/2.design.md) |
| orders | [2.design.md](../specs/orders/2.design.md) |
| row-commands | [2.design.md](../specs/row-commands/2.design.md) |
| order-notes | [2.design.md](../specs/order-notes/2.design.md) |
| walk-in | [2.design.md](../specs/walk-in/2.design.md) |
| voice-commands | [2.design.md](../specs/voice-commands/2.design.md) |

The events that join capabilities are listed in app-shell's design (Events).

## 6. Runtime view

Each capability's `2.design.md` describes its own flows.

## 7. Deployment view

- **Deployed site:** GitHub Pages ([pages.yml](../../.github/workflows/pages.yml)) serves `https://vungdv.github.io/coco.v2/`: a landing page and the scorecard at the root, spike A at `/coco.v2/a/` and spike B at `/coco.v2/b/`. They use the Supabase project set in the repository variables (12-factor).
- **Local development and CI:** Supabase Local, with coco's migrations at a pinned commit. They never use a real Supabase project (ADR-0009, Q-MNT-4).

## 8. Cross-cutting concepts

Shared services live in app-shell: backend facade, http (timeout and retry), telemetry (W3C Trace Context, ADR-0008), i18n and toast. See [app-shell design](../specs/app-shell/2.design.md). The scenarios they serve are in §10.

## 9. Architecture decisions

One MADR record per decision, in [decisions/](decisions/). ADRs are immutable: a new ADR supersedes an old one.

| ADR | Decision | Status |
|---|---|---|
| [0001](decisions/0001-front-end-only-keep-coco-data-model.md) | Rebuild only the front end; keep coco's data model | accepted |
| [0002](decisions/0002-code-wins-over-old-specs.md) | Where coco's specs and code disagree, the code wins | accepted |
| [0003](decisions/0003-standard-web-platform-no-framework.md) | Standard web platform, no UI framework | accepted |
| [0004](decisions/0004-compare-no-build-and-thin-build.md) | No build vs thin build, decided by spikes | proposed |
| [0005](decisions/0005-integrate-through-published-contracts.md) | Capabilities integrate only through published contracts | accepted |
| [0006](decisions/0006-client-command-id-for-exactly-once.md) | Client-made Command_Id for exactly-once writes | accepted |
| [0007](decisions/0007-roll-back-failed-ticks.md) | Failed ticks roll back; no offline queue | accepted |
| [0008](decisions/0008-telemetry-in-memory-until-otlp.md) | Telemetry in memory until an OTLP exporter | accepted |
| [0009](decisions/0009-no-demo-mode-test-on-supabase-local.md) | No demo mode; test on Supabase Local | accepted |
| [0010](decisions/0010-living-specs-structure.md) | Organise specs as map, capabilities, quality, ADRs | accepted; where quality and ADRs live superseded by ADR-0012 |
| [0011](decisions/0011-apply-writing-rules-to-every-spec.md) | Apply the writing rules to every spec; the talk bar's swipe moves to voice-commands | accepted |
| [0012](decisions/0012-architecture-view-in-arc42.md) | Quality requirements, risks and ADRs move to an arc42 architecture view | accepted |
| [0013](decisions/0013-number-spec-files-in-reading-order.md) | Number a capability's spec files in reading order | accepted |
| [0014](decisions/0014-specs-under-docs.md) | Keep the product view and the writing rules under `docs/`, beside the architecture view | accepted |

## 10. Quality requirements

Cross-cutting requirements as SEI scenarios, one file per ISO/IEC 25010 characteristic that applies, in [quality/](quality/). Each capability's `1.requirements.md` ends with its 25010 walk, which links these IDs.

| File | Scenarios |
|---|---|
| [security.md](quality/security.md) | Q-SEC-1 Only staff · 2 Standard sign-in · 3 Text never markup · 4 No secrets · 5 Separate caches · 6 Personal data |
| [reliability.md](quality/reliability.md) | Q-REL-1 Slow Backend · 2 Applied once · 3 Weak signal · 4 Converge on server state · 5 No silent failure |
| [performance.md](quality/performance.md) | Q-PERF-1 First view within budget · 2 Instant feedback |
| [compatibility.md](quality/compatibility.md) | Q-CMP-1 Kitchen browsers · 2 Shared origin with coco · 3 Other writers of orders |
| [interaction.md](quality/interaction.md) | Q-UX-1 One hand, any screen · 2 Target size · 3 Screen readers and keyboard · 4 Slips never lose an order |
| [maintainability.md](quality/maintainability.md) | Q-MNT-1 Observability · 2 Bounded contexts · 3 Web platform only · 4 Testable without the network |

## 11. Risks and technical debt

[risks.md](risks.md): RISK-1 to RISK-8, the known quality gaps, reviewed at each milestone.

## 12. Glossary

Each capability has its own glossary (its ubiquitous language) in its `1.requirements.md`. The ID forms are in [docs/specs/README.md](../specs/README.md#ids).
