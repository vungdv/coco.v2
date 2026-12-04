# Bếp Phương Bắc: product map

The order screen for Bếp Phương Bắc's kitchen. It replaces coco's Vue front end with plain Web Components (ADR-0001, ADR-0003). How specs are written and changed is in [WRITING-RULES.md](WRITING-RULES.md).

This is the product view. The architecture view (constraints, system context, quality requirements, risks and decisions, in arc42 order) is in [docs/architecture/](../docs/architecture/README.md).

**Goal:** every order of the day is cooked and delivered correctly, without two people delivering the same order, on a phone held in one hand.

**Users:** the chef (changes orders, often by voice), helpers (deliver and tick orders), and the owner (runs the app and manages staff).

## Story map

Activities run left to right in the order of a working day. Capabilities sit under the activity they serve.

| | Set up the app | Get in | Follow the day | Change orders |
|---|---|---|---|---|
| **User tasks** | Connect to the backend · choose a language · check health · read short messages | Sign in · set a password from an invite · stay signed in for a shift | Pick a day · read the list and totals · tick delivered · see other phones' changes · work with a weak signal | Change an order on screen · add a note by voice · take a walk-in order · say a command to the Assistant |
| **Capabilities** | [app-shell](app-shell/1.requirements.md) | [auth](auth/1.requirements.md) | [orders](orders/1.requirements.md) | [row-commands](row-commands/1.requirements.md) · [order-notes](order-notes/1.requirements.md) · [walk-in](walk-in/1.requirements.md) · [voice-commands](voice-commands/1.requirements.md) |

| Capability | Requirements | Status |
|---|---|---|
| app-shell | 1 Configuration · 2 Language · 4 Health · 5 Toasts (3, 6, 7 and 8 retired, ADR-0010) | Built in spikes A and B |
| auth | 1 Session state · 2 Sign in · 3 Set a password · 4 Staying signed in | Built in spikes A and B |
| orders | 1 Choose the day · 2 Order list · 3 Stats · 4 Loading · 5 Mark delivered · 6 Live updates · 7 Offline · 8 Highlight | Built in spikes A and B |
| row-commands | 1 Slide to reveal · 2 Sửa · 3 Confirm · 4 Apply once · 5 Result bar | Built in spikes A and B |
| order-notes | 1 Open the sheet · 2 Record · 3 Save | Built in spikes A and B |
| walk-in | 1 Take the name · 2 Find the customer · 3 Forms · 4 Errors | Built in spikes A and B; needs the talk bar, so off with voice |
| voice-commands | 1 Hold to talk · 2 Microphone fallback · 3 Track each command · 5 Hand a name to walk-in (4 retired, ADR-0011) | Built in spikes A and B; off until the deployment turns it on |

## IDs

| Kind | Form | Example |
|---|---|---|
| Functional requirement | capability + number | `orders 5`, criterion `orders 5.3` |
| Quality requirement | `Q-<characteristic>-<n>`: SEC, REL, PERF, CMP, UX, MNT | `Q-REL-2` |
| Risk or technical debt | `RISK-<n>` | `RISK-4` |
| Decision | `ADR-<nnnn>` | `ADR-0006` |

IDs are never renumbered or reused. Tests name the IDs they verify.
