// Row commands domain (specs/row-commands). Pure; moved from coco lib/rowCommands.ts without behaviour changes.
// The demo maths (applyLocal) moved to the demo backend, which answers apply_order_command.
import type { MessageKey } from '../../shared/i18n/index.ts'

export type RowOp = 'note' | 'set' | 'cancel' | 'delete'
/** What apply_order_command answers (spec v4 §6). */
export type ApplyStatus = 'created' | 'replayed' | 'conflict' | 'no_open_order' | 'not_open'
export interface ApplyResult {
  status: ApplyStatus
  order: { id: string; quantity: number } | null
  line: { quantity: number } | null
}
/** The result-bar entry of one row command. */
export interface RowResult {
  id: string // the command_id
  orderId: string
  name: string
  op: RowOp
  state: 'sending' | 'done' | 'failed'
  error?: 'not_open' | 'conflict' | 'network'
  total?: number
  delta?: number
  at: string
  doneAt?: number
}
export type Axis = 'none' | 'x' | 'y'

// Tuning Values (specs/row-commands design). Tests import these; retune here and in the design row.
export const LOCK_PX = 10       // direction lock: the drag axis is decided once the finger has moved this far
export const OPEN_PX = 40       // Open_Threshold: a release at or beyond this keeps the tray open
export const BUTTON_PX = 72     // one tray button
export const CONFIRM_MS = 3_000 // Confirm_Window: Huỷ? / Xoá? reverts after this
export const DONE_VISIBLE_MS = 5_000 // Success_Time
export const MAX_RESULTS = 2 // Result_Limit
export const MAX_QUANTITY = 999 // business rule (requirements R2.2), not a tuning value
export const SEND_TRIES = 3       // a Command is retried with the same Command_Id (R10)
export const SEND_BACKOFF_MS = 400

const isCancelled = (o: { delivered: boolean; quantity: number }) => !o.delivered && o.quantity <= 0

/**
 * What the tray offers (F7): delivered rows don't slide; a cancelled order can't be cancelled again.
 * `extra` are ops other features add (order-notes adds 'note' in front).
 */
export function actionsFor(o: { delivered: boolean; quantity: number }, extra: RowOp[] = []): RowOp[] {
  if (o.delivered) return []
  return [...extra, ...(isCancelled(o) ? ['set', 'delete'] as RowOp[] : ['set', 'cancel', 'delete'] as RowOp[])]
}

/** One drag on a row: lock the direction, then follow the finger within the tray width (R14). */
export function createSwipe(trayPx: number, startOpen = false) {
  let x0 = 0, y0 = 0
  let axis: Axis = 'none'
  const base = startOpen ? -trayPx : 0
  let offset = base
  return {
    start(x: number, y: number) { x0 = x; y0 = y; axis = 'none'; offset = base },
    /** Returns the row's offset (≤ 0) and the locked axis. */
    move(x: number, y: number): { axis: Axis; offset: number } {
      const dx = x - x0, dy = y - y0
      if (axis === 'none' && Math.hypot(dx, dy) >= LOCK_PX) axis = Math.abs(dx) > Math.abs(dy) ? 'x' : 'y'
      if (axis === 'x') offset = Math.max(-trayPx, Math.min(0, base + dx))
      return { axis, offset }
    },
    /** True when the tray should stay open after the finger lifts. */
    end(): boolean { return axis === 'x' ? offset <= -OPEN_PX : startOpen },
    get axis() { return axis },
  }
}

/**
 * The two-tap confirmation (F6): the first tap arms one button, the second applies it. It disarms after
 * CONFIRM_MS or when anything else is touched (`reset`).
 */
export function createConfirm(onChange: (armed: string | null) => void, timers = {
  // wrapped: browsers throw "Illegal invocation" when setTimeout is called as a method of another object
  set: (f: () => void, ms: number) => setTimeout(f, ms),
  clear: (t: ReturnType<typeof setTimeout> | undefined) => clearTimeout(t),
}) {
  let armed: string | null = null
  let timer: ReturnType<typeof setTimeout> | undefined
  const arm = (k: string | null) => {
    armed = k
    timers.clear(timer)
    if (k) timer = timers.set(() => arm(null), CONFIRM_MS)
    onChange(armed)
  }
  return {
    tap(key: string): 'armed' | 'confirmed' {
      if (armed === key) { arm(null); return 'confirmed' }
      arm(key)
      return 'armed'
    },
    reset() { if (armed) arm(null) },
    get armed() { return armed },
  }
}

/** Stepper bounds; non-numbers read as 0. */
export const clampQuantity = (n: number) => Math.max(0, Math.min(MAX_QUANTITY, Math.trunc(Number.isFinite(n) ? n : 0)))
/** R4: Save is off while the number equals the current total. */
export const canSave = (n: number, total: number) => clampQuantity(n) !== total

/** Map the RPC answer to the result bar. A replay is a success: the command was applied once. */
export function outcome(r: ApplyResult): Pick<RowResult, 'state' | 'error' | 'total' | 'delta'> {
  switch (r.status) {
    case 'created':
    case 'replayed': return { state: 'done', total: r.order?.quantity ?? 0, delta: r.line?.quantity ?? 0 }
    case 'conflict': return { state: 'failed', error: 'conflict' }
    case 'no_open_order':
    case 'not_open': return { state: 'failed', error: 'not_open' }
  }
}

type Say = (key: MessageKey, params?: Record<string, string | number>) => string
const ERRORS: Record<NonNullable<RowResult['error']>, MessageKey> = {
  not_open: 'row.notOpen', conflict: 'row.conflict', network: 'row.sendFailed',
}

export function rowResultText(r: RowResult, say: Say): { title: string; detail: string } {
  const name = r.name
  if (r.state === 'sending') return { title: name, detail: say('row.sending') }
  if (r.state === 'failed') return { title: say(ERRORS[r.error ?? 'network']), detail: name }
  if (r.op === 'note') return { title: say('row.noted', { name }), detail: '' }
  if (r.op === 'delete') return { title: say('voice.deleted', { name }), detail: '' }
  if (r.op === 'cancel') return { title: say('voice.cancelled', { name }), detail: '' }
  const quantity = r.total ?? 0
  const before = quantity - (r.delta ?? 0)
  return { title: say('voice.total', { name, quantity }), detail: r.delta ? say('voice.from', { before }) : '' }
}

/** Done results fade after DONE_VISIBLE_MS; failures stay until dismissed. */
export const visibleResults = (list: RowResult[], now: number) =>
  list.filter((r) => r.state !== 'done' || now - (r.doneAt ?? now) < DONE_VISIBLE_MS).slice(0, MAX_RESULTS)
