// Row commands in flight (spec v4 §7.4): one per order, retried with the same command_id so a lost
// response replays instead of adding a second line (R4.2, R4.3). Moved from coco lib/rowTracker.ts.
import { retry } from '../shared/http.js'
import { outcome, SEND_BACKOFF_MS, SEND_TRIES } from './domain/row-commands.js'

/**
 * @typedef {import('./domain/row-commands.js').RowOp} RowOp
 * @typedef {import('./domain/row-commands.js').RowResult} RowResult
 * @typedef {import('./domain/row-commands.js').ApplyResult} ApplyResult
 * @typedef {{ orderId: string, op: RowOp, quantity: number | null, note?: string, commandId: string }} RowCommand
 */

/**
 * @param {(command: RowCommand) => Promise<ApplyResult>} applyCommand
 * @param {(list: RowResult[], busy: ReadonlySet<string>) => void} onChange
 * @param {{ now?: () => number, newId?: () => string, tries?: number, backoffMs?: number, sleep?: (ms: number) => Promise<unknown> }} [opts]
 */
export function createRowTracker(applyCommand, onChange, opts = {}) {
  const now = opts.now ?? (() => Date.now())
  const newId = opts.newId ?? (() => crypto.randomUUID())
  /** @type {RowResult[]} newest first */
  let list = []
  /** @type {Set<string>} order ids with a command in flight */
  const busy = new Set()
  const emit = () => onChange(list, busy)
  /** @param {string} id @param {Partial<RowResult>} p */
  const patch = (id, p) => { list = list.map((r) => (r.id === id ? { ...r, ...p } : r)); emit() }

  /**
   * @param {{ id: string, customer_name: string }} order
   * @param {RowOp} op
   * @param {number | null} [quantity]
   * @returns {Promise<RowResult | null>} null when this order already has a command in flight
   */
  async function apply(order, op, quantity = null) {
    if (busy.has(order.id)) return null
    const id = newId()
    busy.add(order.id)
    list = [{ id, orderId: order.id, name: order.customer_name, op, state: 'sending', at: new Date(now()).toISOString() }, ...list]
    emit()
    try {
      const r = await retry(() => applyCommand({ orderId: order.id, op, quantity, commandId: id }),
        opts.tries ?? SEND_TRIES, opts.backoffMs ?? SEND_BACKOFF_MS, opts.sleep ? { sleep: opts.sleep } : {})
      const o = outcome(r)
      busy.delete(order.id)
      patch(id, { ...o, doneAt: o.state === 'done' ? now() : undefined })
    } catch {
      busy.delete(order.id)
      patch(id, { state: 'failed', error: 'network' })
    }
    return list.find((r) => r.id === id) ?? null
  }

  /** @param {string} id */
  function dismiss(id) { list = list.filter((r) => r.id !== id); emit() }

  /** Shows a command saved elsewhere (walk-in, notes) in the same result bar. @param {RowResult} result */
  function report(result) { list = [result, ...list]; emit() }

  return { apply, report, dismiss, get list() { return list }, isBusy: (/** @type {string} */ orderId) => busy.has(orderId) }
}
