// Row commands store: visible results, busy orders, and the bpb:order-changed event after a change.
import { emit, EVENTS, on } from '../shared/events.ts'
import type { Backend } from '../shared/backend/index.ts'
import { visibleResults, type ApplyResult, type RowOp, type RowResult } from './domain/row-commands.ts'
import { createRowTracker } from './row-tracker.ts'

export const TICK_MS = 500 // how often the result bar rechecks for faded successes

export class RowCommandsStore extends EventTarget {
  all: RowResult[] = []
  busy: ReadonlySet<string> = new Set()
  now = Date.now()
  private readonly tracker
  private timer: ReturnType<typeof setInterval> | undefined
  private off: (() => void) | null = null

  constructor(backend: Backend) {
    super()
    this.tracker = createRowTracker(
      (c) => backend.rpc<ApplyResult>('apply_order_command', {
        p_order_id: c.orderId, p_op: c.op, p_quantity: c.quantity, p_command_id: c.commandId,
        ...(c.note ? { p_note: c.note } : {}),
      }),
      (list, busy) => { this.all = list; this.busy = new Set(busy); this.tick() },
    )
  }

  get results() { return visibleResults(this.all, this.now) }

  private tick() { this.now = Date.now(); this.dispatchEvent(new Event('change')) }

  start(): void {
    this.timer = setInterval(() => { if (this.all.length) this.tick() }, TICK_MS) // done results fade
    this.off = on<{ result: RowResult }>(EVENTS.rowResult, (d) => this.tracker.report(d.result))
  }
  stop(): void { clearInterval(this.timer); this.off?.() }

  async apply(order: { id: string; customer_name: string }, op: RowOp, quantity: number | null = null) {
    const r = await this.tracker.apply(order, op, quantity)
    if (r?.state === 'done' && op !== 'delete') emit(EVENTS.orderChanged, { orderId: order.id })
    return r
  }

  dismiss(id: string): void { this.tracker.dismiss(id) }
}
