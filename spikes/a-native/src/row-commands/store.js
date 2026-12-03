// Row commands store: visible results, busy orders, and the bpb:order-changed event after a change.
import { emit, EVENTS, on } from '../shared/events.js'
import { visibleResults } from './domain/row-commands.js'
import { createRowTracker } from './row-tracker.js'

/** @typedef {import('./domain/row-commands.js').RowResult} RowResult */

export const TICK_MS = 500 // how often the result bar rechecks for faded successes

export class RowCommandsStore extends EventTarget {
  /** @param {import('../shared/backend/index.js').Backend} backend */
  constructor(backend) {
    super()
    /** @type {RowResult[]} */
    this.all = []
    /** @type {ReadonlySet<string>} */
    this.busy = new Set()
    this.now = Date.now()
    this.tracker = createRowTracker(
      (c) => backend.rpc('apply_order_command', {
        p_order_id: c.orderId, p_op: c.op, p_quantity: c.quantity, p_command_id: c.commandId,
        ...(c.note ? { p_note: c.note } : {}),
      }),
      (list, busy) => { this.all = list; this.busy = new Set(busy); this.#tick() },
    )
    /** @type {ReturnType<typeof setInterval> | undefined} */
    this.timer = undefined
    /** @type {(() => void) | null} */
    this.off = null
  }

  get results() { return visibleResults(this.all, this.now) }

  #tick() { this.now = Date.now(); this.dispatchEvent(new Event('change')) }

  start() {
    this.timer = setInterval(() => { if (this.all.length) this.#tick() }, TICK_MS) // done results fade
    this.off = on(EVENTS.rowResult, (/** @type {{ result: RowResult }} */ d) => this.tracker.report(d.result))
  }
  stop() { clearInterval(this.timer); this.off?.() }

  /**
   * @param {{ id: string, customer_name: string }} order
   * @param {import('./domain/row-commands.js').RowOp} op
   * @param {number | null} [quantity]
   */
  async apply(order, op, quantity = null) {
    const r = await this.tracker.apply(order, op, quantity)
    if (r?.state === 'done' && op !== 'delete') emit(EVENTS.orderChanged, { orderId: order.id })
    return r
  }

  /** @param {string} id */
  dismiss(id) { this.tracker.dismiss(id) }
}
