// Row commands in flight (spec v4 §7.4): one per order, retried with the same command_id so a lost
// response replays instead of adding a second line (R4.2, R4.3). Moved from coco lib/rowTracker.ts.
import { retry } from '../shared/http.ts'
import { outcome, SEND_BACKOFF_MS, SEND_TRIES, type ApplyResult, type RowOp, type RowResult } from './domain/row-commands.ts'

export interface RowCommand { orderId: string; op: RowOp; quantity: number | null; note?: string; commandId: string }

export function createRowTracker(
  applyCommand: (command: RowCommand) => Promise<ApplyResult>,
  onChange: (list: RowResult[], busy: ReadonlySet<string>) => void,
  opts: { now?: () => number; newId?: () => string; tries?: number; backoffMs?: number; sleep?: (ms: number) => Promise<unknown> } = {},
) {
  const now = opts.now ?? (() => Date.now())
  const newId = opts.newId ?? (() => crypto.randomUUID())
  let list: RowResult[] = [] // newest first
  const busy = new Set<string>() // order ids with a command in flight
  const emit = () => onChange(list, busy)
  const patch = (id: string, p: Partial<RowResult>) => { list = list.map((r) => (r.id === id ? { ...r, ...p } : r)); emit() }

  /** Returns the result, or null when this order already has a command in flight. */
  async function apply(order: { id: string; customer_name: string }, op: RowOp, quantity: number | null = null) {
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

  function dismiss(id: string) { list = list.filter((r) => r.id !== id); emit() }

  /** Shows a command saved elsewhere (walk-in, notes) in the same result bar. */
  function report(result: RowResult) { list = [result, ...list]; emit() }

  return { apply, report, dismiss, get list() { return list }, isBusy: (orderId: string) => busy.has(orderId) }
}
