# Maintainability (ISO/IEC 25010)

Observability lives here, under analysability.

### Q-MNT-1: Follow a problem from the phone to the database

| Source | Stimulus | Environment | Response | Response measure |
|---|---|---|---|---|
| The developer | A chef reports a failure | Production | Find the request and its logs by trace id | Every Backend request carries a new W3C `traceparent`. Every log line is one JSON object with `trace_id` and `span_id`. Calls, errors and latency are counted per operation. |

**Affects:** app-shell (shared `http` and `telemetry`), and through them every capability · **Verified by:** e2e: every Backend call carries `traceparent` (supabase-contract); unit: `traceparent` format and counters · **Baseline:** W3C Trace Context, OpenTelemetry; export later (ADR-0008, RISK-4) · **From:** app-shell 7.1–7.5

### Q-MNT-2: A capability changes without touching the others

| Source | Stimulus | Environment | Response | Response measure |
|---|---|---|---|---|
| The developer | Changes one capability | Development | Only that capability's folder changes, unless a published contract changes | No import crosses capability folders |

**Affects:** all capabilities · **Verified by:** review only (RISK-7) · **Baseline:** AGENTS.md P2.2, DDD bounded contexts · **Decision:** ADR-0005

### Q-MNT-3: The code needs nothing beyond the web platform to read

| Source | Stimulus | Environment | Response | Response measure |
|---|---|---|---|---|
| A new developer | Reads the code | Development | It uses only HTML, CSS, JavaScript and Web Components | No UI framework among the dependencies |

**Affects:** all capabilities · **Verified by:** review of `package.json` · **Decision:** ADR-0003 · **From:** app-shell 8.2

### Q-MNT-4: The logic can be tested without the network

| Source | Stimulus | Environment | Response | Response measure |
|---|---|---|---|---|
| The developer | Changes a store or domain module | Development, CI | Unit tests replace only the `Backend` facade. Integration tests use the real Supabase stack locally. | Tests name the criteria they verify and import tuning constants, never literals |

**Affects:** all capabilities · **Verified by:** CI · **Decision:** ADR-0009
