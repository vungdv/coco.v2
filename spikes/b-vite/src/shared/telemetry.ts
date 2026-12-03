// Observability (AGENTS.md P3.1): W3C trace context, JSON logs with trace ids, per-operation counters.
// Nothing leaves the browser yet; an OTLP exporter (Grafana Cloud) is a future component that
// subscribes here without changing any feature.

const hex = (bytes: number) => Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, '0')).join('')

export function newTrace(): { traceId: string; spanId: string; traceparent: string } {
  const traceId = hex(16)
  const spanId = hex(8)
  return { traceId, spanId, traceparent: `00-${traceId}-${spanId}-01` }
}

export interface OpStats { calls: number; errors: number; totalMs: number; maxMs: number }
type Listener = (op: string, ms: number, ok: boolean) => void

const stats = new Map<string, OpStats>()
const listeners = new Set<Listener>()

export function record(op: string, ms: number, ok: boolean): void {
  const s = stats.get(op) ?? { calls: 0, errors: 0, totalMs: 0, maxMs: 0 }
  s.calls++
  if (!ok) s.errors++
  s.totalMs += ms
  s.maxMs = Math.max(s.maxMs, ms)
  stats.set(op, s)
  listeners.forEach((l) => l(op, ms, ok))
}

export function snapshot(): Record<string, OpStats> {
  return Object.fromEntries([...stats].map(([op, s]) => [op, { ...s }]))
}

/** For a future exporter. */
export function subscribe(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** One JSON object per line; include trace_id and span_id when there is one. */
export function log(level: 'debug' | 'info' | 'warn' | 'error', msg: string, fields: Record<string, unknown> = {}): void {
  const line = JSON.stringify({ ts: new Date().toISOString(), level, msg, ...fields })
  console[level](line)
}
