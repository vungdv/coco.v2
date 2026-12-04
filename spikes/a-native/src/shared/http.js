// Network calls (AGENTS.md P1.2 resilience): a 10 s timeout and a traceparent header on every Backend
// request, and retry with exponential backoff + jitter. The Supabase client uses tracedFetch as its fetch.
import { log, newTrace, record } from './telemetry.js'

export const TIMEOUT_MS = 10_000 // Request_Timeout (docs/specs/app-shell design, Tuning Values)
export const RETRY_TRIES = 3     // default attempts for a retried call
export const RETRY_BASE_MS = 400 // default first backoff; doubles each attempt

/** AbortSignal.any is Safari 17.4+; the app supports iOS 16, so combine by hand when it's missing. */
function anySignal(/** @type {AbortSignal[]} */ signals) {
  if ('any' in AbortSignal) return AbortSignal.any(signals)
  const c = new AbortController()
  for (const s of signals) {
    if (s.aborted) { c.abort(s.reason); break }
    s.addEventListener('abort', () => c.abort(s.reason), { once: true })
  }
  return c.signal
}

/** "POST rpc/set_delivered", "GET rest/orders", "POST auth/token" */
export function opName(/** @type {string} */ url, /** @type {string} */ method) {
  try {
    const path = new URL(url).pathname.replace(/^\/(rest|auth|functions)\/v1\//, '$1/').replace(/^rest\/rpc\//, 'rpc/')
    return `${method.toUpperCase()} ${path}`
  } catch { return `${method.toUpperCase()} ${url}` }
}

/**
 * fetch with a timeout, a fresh W3C traceparent and telemetry.
 * @param {RequestInfo | URL} input
 * @param {RequestInit} [init]
 */
export async function tracedFetch(input, init = {}) {
  const { traceId, spanId, traceparent } = newTrace()
  const req = input instanceof Request ? input : null
  const headers = new Headers(init.headers ?? req?.headers)
  headers.set('traceparent', traceparent)
  const timeout = AbortSignal.timeout(TIMEOUT_MS)
  const signal = init.signal ? anySignal([init.signal, timeout]) : timeout
  const method = init.method ?? req?.method ?? 'GET'
  const op = opName(req ? req.url : String(input), method)
  const t0 = performance.now()
  try {
    const res = await fetch(input, { ...init, headers, signal })
    record(op, performance.now() - t0, res.ok)
    if (!res.ok) log('warn', 'http error', { op, status: res.status, trace_id: traceId, span_id: spanId })
    return res
  } catch (e) {
    record(op, performance.now() - t0, false)
    log('error', 'http failed', { op, error: e instanceof Error ? e.name : String(e), trace_id: traceId, span_id: spanId })
    throw e
  }
}

const wait = (/** @type {number} */ ms) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Retry with exponential backoff (base × 2ⁿ) plus jitter of up to half the delay.
 * @template T
 * @param {() => Promise<T>} fn
 * @param {number} [tries]
 * @param {number} [baseMs]
 * @param {{ sleep?: (ms: number) => Promise<unknown>, random?: () => number }} [deps] for tests
 * @returns {Promise<T>}
 */
export async function retry(fn, tries = RETRY_TRIES, baseMs = RETRY_BASE_MS, { sleep = wait, random = Math.random } = {}) {
  let err
  for (let i = 0; i < tries; i++) {
    try { return await fn() } catch (e) {
      err = e
      if (i < tries - 1) {
        const delay = baseMs * 2 ** i
        await sleep(delay + random() * delay / 2)
      }
    }
  }
  throw err
}
