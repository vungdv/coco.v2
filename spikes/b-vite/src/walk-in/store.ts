// Walk-in store (docs/specs/walk-in): listens for the name the talk bar hands over, runs the flow, saves through the RPCs.
// The Day_Orders are read from the orders table's published row contract, never from the orders store.
import type { Backend } from '../shared/backend/index.ts'
import { emit, EVENTS, on } from '../shared/events.ts'
import { createWalkIn, type AddResult, type ApplyAnswer, type Existing, type WalkInState } from './domain/walk-in.ts'

/** The rows on screen: .row[data-id][data-name][data-quantity][data-delivered]. */
export function rowsOnScreen(date: string, root: ParentNode = document): Existing[] {
  return [...root.querySelectorAll<HTMLElement>('.slide > .row[data-id]')].map((row) => ({
    id: row.dataset.id ?? '', customer_name: row.dataset.name ?? '', quantity: Number(row.dataset.quantity),
    delivered: row.dataset.delivered === 'true', delivery_date: date,
  }))
}

export class WalkInStore extends EventTarget {
  state: WalkInState | null = null
  readonly flow: ReturnType<typeof createWalkIn>
  private cleanup: (() => void)[] = []

  constructor(backend: Backend, screen: { getDate: () => string }) {
    super()
    this.flow = createWalkIn(
      {
        add: (c) => backend.rpc<AddResult>('add_order',
          { p_delivery_date: c.date, p_customer_name: c.name, p_quantity: c.quantity, p_command_id: c.commandId }),
        apply: (c) => backend.rpc<ApplyAnswer>('apply_order_command',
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
    this.cleanup.push(
      on<{ heard: string; date: string }>(EVENTS.walkInName, (d) => this.flow.open(d.heard, d.date)),
      on(EVENTS.dateChanged, () => this.flow.close()), // R4.4
    )
  }

  stop() {
    this.cleanup.forEach((f) => f())
    this.cleanup = []
    this.flow.close()
  }
}
