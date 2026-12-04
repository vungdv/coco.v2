# Reliability (ISO/IEC 25010)

Baseline: named resilience patterns (AGENTS.md P1.2). No SLIs, SLOs or error budget yet (RISK-3).

Glossary: **Request_Timeout** is how long the app waits for the Backend before giving up on a request. It is long enough for a slow 4G answer, and short enough that the screen never seems frozen. Values are in `app-shell/2.design.md`, Tuning Values.

### Q-REL-1: The Backend is slow or silent

| Source | Stimulus | Environment | Response | Response measure |
|---|---|---|---|---|
| Unstable 4G | A request gets no answer | Normal use | Abort after the Request_Timeout. Retry with exponential backoff and random jitter when the capability asks. Return the last error after the last attempt. | No request outlives the Request_Timeout. Phones that failed together don't retry together. |

**Affects:** every capability that calls the Backend · **Verified by:** unit tests of `retry` (attempts, backoff doubling with jitter, last error); the timeout has no test (RISK-8) · **From:** app-shell 6.1–6.3

### Q-REL-2: A repeated command is applied once

| Source | Stimulus | Environment | Response | Response measure |
|---|---|---|---|---|
| The network or a double tap | The same command arrives twice: a retry, or a second Save | Weak connection | The Backend stores it once and answers `replayed` | Exactly one order line per Command_Id |

**Affects:** row-commands 4.1–4.2, order-notes 3.5, walk-in 4.1 · **Verified by:** unit tests: retries and re-saves reuse one Command_Id (row-commands, order-notes, walk-in) · **Decision:** ADR-0006

### Q-REL-3: Weak or no signal

| Source | Stimulus | Environment | Response | Response measure |
|---|---|---|---|---|
| The phone | Goes offline, or loading fails | A basement with no signal | Show the last list loaded on this device and say it may be stale. Disable writes while offline. Reload when back online. | No write is attempted offline. The chef always sees a list or an explicit error. |

**Affects:** orders 4, 7; row-commands 4.4; voice-commands 1.8 · **Verified by:** unit: a failed background refresh keeps the list; offline has no test (RISK-8)

### Q-REL-4: Every phone converges on the server's state

| Source | Stimulus | Environment | Response | Response measure |
|---|---|---|---|---|
| Another phone, the Assistant or Zalo | Changes an order while a live change is missed, arrives late or arrives twice | Page hidden (iOS suspends the socket), weak signal | Reload on becoming visible. Re-check pending voice commands regularly. Never move progress backwards. | After the page becomes visible, one reload shows the server's state |

**Affects:** orders 6, voice-commands 3.7–3.8 · **Verified by:** e2e: a second tab updates over Realtime (orders 6.1); unit: voice progress never moves backwards. Reload on becoming visible has no test (RISK-8).

### Q-REL-5: A failed write is never silent

| Source | Stimulus | Environment | Response | Response measure |
|---|---|---|---|---|
| The Backend | A write still fails after its retries | Normal use | Put the screen back to the server's state and tell the chef: roll back with a toast, or keep ⚠ until dismissed, or keep the form and the typed values | Every write path has a failure test |

**Affects:** orders 5.3, row-commands 5.6, order-notes 3.7, walk-in 4.3, voice-commands 3.5 · **Verified by:** unit: the note and walk-in forms survive a failure, and ⚠ stays until dismissed. The tick rollback (orders 5.3) has no test (RISK-8). · **Decision:** ADR-0007
