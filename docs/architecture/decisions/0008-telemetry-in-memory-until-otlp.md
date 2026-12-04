# ADR-0008: Telemetry stays in memory until an OTLP exporter is added

- Status: accepted
- Date: 2026-12-03

## Context and Problem Statement

Q-MNT-1 needs traces, structured logs and metrics. Exporting them needs a collector and an account (Grafana Cloud), and the OpenTelemetry web SDK would take part of the 150 KB budget in spike B.

## Considered Options

- Create the trace context, logs and counters now, and add the exporter later as one module.
- Add the OpenTelemetry web SDK and the export now.

## Decision Outcome

Chosen option: **in memory first**. Every request carries W3C `traceparent`, logs are JSON with `trace_id` and `span_id`, and `shared/telemetry` counts calls, errors and latency. An OTLP exporter plugs into that module later without changing any capability.

### Consequences

- Good: the instrumentation contract is in place, and its size is measured.
- Bad: problems on a phone can't be seen centrally yet. Tracked as RISK-4.
