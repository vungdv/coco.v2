// Observability (AGENTS.md P3.1): W3C trace context, JSON logs with trace ids, per-operation counters.
// Nothing leaves the browser yet; an OTLP exporter (Grafana Cloud) is a future component that
// subscribes here without changing any feature.

/** @param {number} bytes */
const hex = (bytes) => Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, '0')).join('')

/** @returns {{ traceId: string, spanId: string, traceparent: string }} */
export function newTrace() {
  const traceId = hex(16)
  const spanId = hex(8)
  return { traceId, spanId, traceparent: `00-${traceId}-${spanId}-01` }
}

/** @typedef {{ calls: number, errors: number, totalMs: number, maxMs: number }} OpStats */

/** @type {Map<string, OpStats>} */
const stats = new Map()
/** @type {Set<(op: string, ms: number, ok: boolean) => void>} */
const listeners = new Set()

/** @param {string} op @param {number} ms @param {boolean} ok */
export function record(op, ms, ok) {
  const s = stats.get(op) ?? { calls: 0, errors: 0, totalMs: 0, maxMs: 0 }
  s.calls++
  if (!ok) s.errors++
  s.totalMs += ms
  s.maxMs = Math.max(s.maxMs, ms)
  stats.set(op, s)
  listeners.forEach((l) => l(op, ms, ok))
}

/** @returns {Record<string, OpStats>} */
export function snapshot() {
  return Object.fromEntries([...stats].map(([op, s]) => [op, { ...s }]))
}

/** For a future exporter. @param {(op: string, ms: number, ok: boolean) => void} listener */
export function subscribe(listener) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/**
 * One JSON object per line.
 * @param {'debug' | 'info' | 'warn' | 'error'} level
 * @param {string} msg
 * @param {Record<string, unknown>} [fields] include trace_id and span_id when there is one
 */
export function log(level, msg, fields = {}) {
  const line = JSON.stringify({ ts: new Date().toISOString(), level, msg, ...fields })
  console[level](line)
}
