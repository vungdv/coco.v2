# Bếp Phương Bắc: product map

The order screen for Bếp Phương Bắc's kitchen. It replaces coco's Vue front end with plain Web Components (ADR-0001, ADR-0003). How specs are written and changed is in [WRITING-RULES.md](WRITING-RULES.md).

**Goal:** every order of the day is cooked and delivered correctly, without two people delivering the same order, on a phone held in one hand.

**Users:** the chef (changes orders, often by voice), helpers (deliver and tick orders), and the owner (runs the app and manages staff).

## Story map

Activities run left to right in the order of a working day. Capabilities sit under the activity they serve.

| | Set up the app | Get in | Follow the day | Change orders |
|---|---|---|---|---|
| **User tasks** | Connect to the backend · choose a language · check health · read short messages | Sign in · set a password from an invite · stay signed in for a shift | Pick a day · read the list and totals · tick delivered · see other phones' changes · work with a weak signal | Change an order on screen · add a note by voice · take a walk-in order · say a command to the Assistant |
| **Capabilities** | [app-shell](app-shell/requirements.md) | [auth](auth/requirements.md) | [orders](orders/requirements.md) | [row-commands](row-commands/requirements.md) · [order-notes](order-notes/requirements.md) · [walk-in](walk-in/requirements.md) · [voice-commands](voice-commands/requirements.md) |

| Capability | Requirements | Status |
|---|---|---|
| app-shell | 1 Configuration · 2 Language · 4 Health · 5 Toasts (3, 6, 7 and 8 retired, ADR-0010) | Built in spikes A and B |
| auth | 1 Session state · 2 Sign in · 3 Set a password · 4 Staying signed in | Built in spikes A and B |
| orders | 1 Choose the day · 2 Order list · 3 Stats · 4 Loading · 5 Mark delivered · 6 Live updates · 7 Offline · 8 Highlight | Built in spikes A and B |
| row-commands | 1 Slide to reveal · 2 Sửa · 3 Confirm · 4 Apply once · 5 Result bar | Built in spikes A and B |
| order-notes | 1 Open the sheet · 2 Record · 3 Save | Built in spikes A and B |
| walk-in | 1 Take the name · 2 Find the customer · 3 Forms · 4 Errors | Built in spikes A and B; needs the talk bar, so off with voice |
| voice-commands | 1 Hold to talk · 2 Microphone fallback · 3 Track each command · 5 Hand a name to walk-in (4 retired, ADR-0011) | Built in spikes A and B; off until the deployment turns it on |

## System context (C4 level 1)

```mermaid
graph LR
  staff([Chef and helpers]) -->|read and change orders| app[Order screen: this repo]
  owner([Owner]) -->|deploys, checks health, invites staff| app
  app -->|Auth, REST, RPC, Realtime| db[(Supabase project: coco's data model)]
  app -->|speech to text| speech[Browser speech recognition]
  assistant[Assistant] -->|claims voice commands, writes order lines| db
  zalo[Zalo integration] -->|writes order lines| db
```

The data model, its RPCs and its row level security belong to coco and do not change here (ADR-0001). Each capability's `design.md` lists the contracts it uses.

## IDs

| Kind | Form | Example |
|---|---|---|
| Functional requirement | capability + number | `orders 5`, criterion `orders 5.3` |
| Quality requirement | `Q-<characteristic>-<n>`: SEC, REL, PERF, CMP, UX, MNT | `Q-REL-2` |
| Risk or technical debt | `RISK-<n>` | `RISK-4` |
| Decision | `ADR-<nnnn>` | `ADR-0006` |

IDs are never renumbered or reused. Tests name the IDs they verify.

## Quality requirements

Cross-cutting requirements, one file per ISO/IEC 25010 characteristic that applies. Each capability's `requirements.md` ends with its 25010 walk.

| File | Scenarios |
|---|---|
| [security.md](quality/security.md) | Q-SEC-1 Only staff · 2 Standard sign-in · 3 Text never markup · 4 No secrets · 5 Separate caches · 6 Personal data |
| [reliability.md](quality/reliability.md) | Q-REL-1 Slow Backend · 2 Applied once · 3 Weak signal · 4 Converge on server state · 5 No silent failure |
| [performance.md](quality/performance.md) | Q-PERF-1 First view within budget · 2 Instant feedback |
| [compatibility.md](quality/compatibility.md) | Q-CMP-1 Kitchen browsers · 2 Shared origin with coco · 3 Other writers of orders |
| [interaction.md](quality/interaction.md) | Q-UX-1 One hand, any screen · 2 Target size · 3 Screen readers and keyboard · 4 Slips never lose an order |
| [maintainability.md](quality/maintainability.md) | Q-MNT-1 Observability · 2 Bounded contexts · 3 Web platform only · 4 Testable without the network |
| [risks.md](quality/risks.md) | RISK-1 to RISK-8: known gaps, reviewed at each milestone |

## Decisions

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
| [0010](decisions/0010-living-specs-structure.md) | Organise specs as map, capabilities, quality, ADRs | accepted |
| [0011](decisions/0011-apply-writing-rules-to-every-spec.md) | Apply the writing rules to every spec; the talk bar's swipe moves to voice-commands | accepted |
