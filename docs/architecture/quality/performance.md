# Performance efficiency (ISO/IEC 25010)

Baseline: an agreed budget (M5). No latency SLOs yet (RISK-3).

### Q-PERF-1: The first view is fast on a mid-range phone

| Source | Stimulus | Environment | Response | Response measure |
|---|---|---|---|---|
| A chef | Opens the app | Mid-range phone, 4G | The order list shows | At most 150 KB of JavaScript (gzipped) is loaded before the list shows |

**Affects:** all capabilities (they share the budget) · **Verified by:** `scripts/scorecard.mjs` in CI · **From:** app-shell 8.1

### Q-PERF-2: Feedback feels instant

| Source | Stimulus | Environment | Response | Response measure |
|---|---|---|---|---|
| A chef | Opens a day seen before, ticks an order, or saves a walk-in order | Normal use | Show the saved list, then refresh it in the background. Show the tick before the Backend confirms. Show the result. | The walk-in result appears within 1 second. "At once" has no measure yet (RISK-3). |

**Affects:** orders 4.1, 5.1; walk-in 3.8 · **Verified by:** none yet (RISK-8)
