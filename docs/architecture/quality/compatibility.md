# Compatibility (ISO/IEC 25010)

Covers co-existence (sharing a phone and an origin with coco) and interoperability (sharing coco's Supabase project with other writers). The supported browsers aren't stated yet (RISK-5).

### Q-CMP-1: Runs in the kitchen's browsers

| Source | Stimulus | Environment | Response | Response measure |
|---|---|---|---|---|
| Staff | Open the app on their own phone | The mobile browsers the kitchen uses: iOS Safari and Android Chrome (versions not stated) | Every capability works. Gaps in a browser are worked around in the shared modules, never in a capability (Safari: `AbortSignal.any` combined by hand, speech recognition restarted after a pause). | The e2e suite passes on every supported browser |

**Affects:** all capabilities · **Verified by:** e2e on Playwright's engines; the supported list is open (RISK-5)

### Q-CMP-2: Shares a phone and an origin with coco

| Source | Stimulus | Environment | Response | Response measure |
|---|---|---|---|---|
| A phone that used coco, spike A or spike B | Opens one of the others | All three are served from the origin `vungdv.github.io` and share `localStorage` | The language chosen in one app carries over to the others. The orders cache stays separate for each app (Q-SEC-5). | Same Locale in all three apps. No app reads another app's orders cache. |

**Affects:** app-shell 2.1, orders 4.1 · **Verified by:** review (app-shell design, Storage)

### Q-CMP-3: Works alongside the other writers of orders

| Source | Stimulus | Environment | Response | Response measure |
|---|---|---|---|---|
| Zalo, the Assistant, coco, or another phone | Writes to the same orders while this app is in use | coco's production Supabase project | This app reads and writes only through coco's tables, RPCs and Realtime, unchanged. Order lines are only ever appended, so no writer overwrites another's lines. The `delivered` flag is set in place, so the last write wins; every phone then converges on the server's value (Q-REL-4). | This repo has no migrations. Every Backend call is a contract listed in a `2.design.md`. |

**Affects:** auth, orders, row-commands, order-notes, walk-in, voice-commands · **Verified by:** integration tests on Supabase Local with coco's migrations at a pinned commit (ADR-0009) · **Decision:** ADR-0001
