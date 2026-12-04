// Walk-in store (docs/specs/walk-in): listens for the name the talk bar hands over, runs the flow, saves through the RPCs.
// The Day_Orders are read from the orders table's published row contract, never from the orders store.
import { emit, EVENTS, on } from '../shared/events.js'
import { createWalkIn } from './domain/walk-in.js'

/** @typedef {import('./domain/walk-in.js').WalkInState} WalkInState */
/** @typedef {import('./domain/walk-in.js').Existing} Existing */

/** The rows on screen: .row[data-id][data-name][data-quantity][data-delivered]. @param {string} date @returns {Existing[]} */
export function rowsOnScreen(date, root = document) {
  return [...root.querySelectorAll('.slide > .row[data-id]')].map((el) => {
    const row = /** @type {HTMLElement} */ (el)
    return { id: row.dataset.id ?? '', customer_name: row.dataset.name ?? '', quantity: Number(row.dataset.quantity),
      delivered: row.dataset.delivered === 'true', delivery_date: date }
  })
}

export class WalkInStore extends EventTarget {
  /** @type {WalkInState | null} */
  state = null
  /** @type {(() => void)[]} */
  #cleanup = []

  /**
   * @param {import('../shared/backend/index.js').Backend} backend
   * @param {{ getDate: () => string }} screen
   */
  constructor(backend, screen) {
    super()
    this.flow = createWalkIn(
      {
        add: (c) => backend.rpc('add_order',
          { p_delivery_date: c.date, p_customer_name: c.name, p_quantity: c.quantity, p_command_id: c.commandId }),
        apply: (c) => backend.rpc('apply_order_command',
          { p_order_id: c.orderId, p_op: c.op, p_quantity: c.quantity, p_command_id: c.commandId }),
      },
      () => rowsOnScreen(screen.getDate()),
      (s) => { this.state = s; this.dispatchEvent(new Event('change')) },
      (result) => { // R3.8: the row result bar shows it; the orders list highlights it
        emit(EVENTS.rowResult, { result })
        emit(EVENTS.orderChanged, { orderId: result.orderId })
      },
    )
  }

  start() {
    this.#cleanup.push(
      on(EVENTS.walkInName, (/** @type {{ heard: string, date: string }} */ d) => this.flow.open(d.heard, d.date)),
      on(EVENTS.dateChanged, () => this.flow.close()), // R4.4
    )
  }

  stop() {
    this.#cleanup.forEach((f) => f())
    this.#cleanup = []
    this.flow.close()
  }
}
