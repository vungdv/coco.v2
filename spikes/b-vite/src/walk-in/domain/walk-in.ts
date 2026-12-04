// The walk-in flow (docs/specs/walk-in): which dialog is open, and saving it. Pure; moved from coco lib/walkIn.ts.
import { retry } from '../../shared/http.ts'
import { cleanName, findMatches } from './name-match.ts'

export const MAX_QUANTITY = 999 // business rule (requirements R3.2, R3.3), not a tuning value

export interface Existing { id: string; customer_name: string; quantity: number; delivery_date: string; delivered: boolean }
export interface AddCommand { date: string; name: string; quantity: number; commandId: string }
export interface SetCommand { orderId: string; op: 'set'; quantity: number; commandId: string }
export interface AddResult {
  status: 'created' | 'replayed' | 'conflict' | 'exists'
  order: { id: string; customer_name: string; quantity: number } | null
  line: { quantity: number } | null
}
export interface ApplyAnswer { status: string; order: { id: string; quantity: number } | null; line: { quantity: number } | null }
export interface WalkInRepo { add(c: AddCommand): Promise<AddResult>; apply(c: SetCommand): Promise<ApplyAnswer> }

export type WalkInStep =
  | { kind: 'new'; name: string }
  | { kind: 'confirm'; order: Existing } // R2.2, R2.3
  | { kind: 'pick'; orders: Existing[] } // R2.4
  | { kind: 'edit'; order: Existing }    // R2.5

export interface WalkInState {
  step: WalkInStep
  date: string // the date on screen when the chef started talking
  saving: boolean
  error: 'network' | 'conflict' | 'not_open' | null // shown in the open form (R4.3)
}

/** The bpb:row-result contract (docs/specs/row-commands design). */
export interface WalkInResult {
  id: string; orderId: string; name: string; op: 'set'; state: 'done'; total: number; delta: number; at: string; doneAt: number
}

/** Stepper bounds for the forms: the new order form starts at 1 (R3.2), the edit form at 0 (R3.3). */
export const clampQuantity = (n: number, min: number) =>
  Math.max(min, Math.min(MAX_QUANTITY, Math.trunc(Number.isFinite(n) ? n : 0)))

export function createWalkIn(
  repo: WalkInRepo,
  getOrders: () => Existing[], // the Day_Orders
  onChange: (state: WalkInState | null) => void,
  onSaved: (result: WalkInResult) => void,
  opts: { now?: () => number; newId?: () => string; tries?: number; backoffMs?: number;
    sleep?: (ms: number) => Promise<unknown> } = {},
) {
  const now = opts.now ?? (() => Date.now())
  const newId = opts.newId ?? (() => crypto.randomUUID())
  let state: WalkInState | null = null
  let last: { content: string; id: string } | null = null
  let session = 0 // a save that finishes after its dialog was replaced must not touch the new one

  const set = (next: WalkInState | null) => { state = next; onChange(state) }
  const show = (step: WalkInStep, date: string) => set({ step, date, saving: false, error: null })
  const ask = (matches: Existing[], date: string) =>
    show(matches.length === 1 ? { kind: 'confirm', order: matches[0] } : { kind: 'pick', orders: matches }, date)

  /** R4.1: the same content reuses its id, so a repeat replays; changed content is a new command. */
  const commandId = (content: string) => (last?.content === content ? last : (last = { content, id: newId() })).id

  /** R2.6, R3.9, R4.4 */
  function close() { session++; last = null; set(null) }

  /** R1.1, R1.3, R1.4, R2.1–R2.4. */
  function open(heard: string, date: string) {
    const name = cleanName(heard)
    if (!name) return
    session++
    last = null
    const matches = findMatches(getOrders(), name)
    if (matches.length) ask(matches, date)
    else show({ kind: 'new', name }, date)
  }

  /** R2.5: "Yes", or one picked from the list. */
  function choose(order: Existing) { if (state) show({ kind: 'edit', order }, state.date) }

  function saved(id: string, order: { id: string; customer_name: string; quantity: number }, delta: number) {
    const at = now()
    onSaved({ id, orderId: order.id, name: order.customer_name, op: 'set', state: 'done',
      total: order.quantity, delta, at: new Date(at).toISOString(), doneAt: at })
  }

  async function send<T>(call: () => Promise<T>): Promise<{ mine: boolean; answer: T | null }> {
    const mine = session
    set({ ...state!, saving: true, error: null })
    try {
      const answer = await retry(call, opts.tries, opts.backoffMs, opts.sleep ? { sleep: opts.sleep } : {})
      return { mine: mine === session, answer }
    } catch {
      return { mine: mine === session, answer: null }
    }
  }
  const fail = (error: NonNullable<WalkInState['error']>) => set({ ...state!, saving: false, error })

  /** R3.5, R3.6, R3.8, R4.2. */
  async function saveNew(rawName: string, quantity: number) {
    if (!state || state.saving || state.step.kind !== 'new') return
    const name = cleanName(rawName)
    if (!name) return
    const date = state.date
    const matches = findMatches(getOrders(), name).filter((o) => o.delivery_date === date)
    if (matches.length) return ask(matches, date)
    const id = commandId(JSON.stringify([date, name, quantity]))
    const { mine, answer } = await send(() => repo.add({ date, name, quantity, commandId: id }))
    // a save that landed is reported even if its dialog is gone
    const landed = answer && (answer.status === 'created' || answer.status === 'replayed') ? answer.order : null
    if (landed) saved(id, landed, 0) // a new order has no "was N"
    if (!mine) return
    if (landed) close()
    else if (answer?.status === 'exists' && answer.order) ask([{ ...answer.order, delivery_date: date, delivered: false }], date)
    else fail(answer?.status === 'conflict' ? 'conflict' : 'network')
  }

  /** R3.7: set the existing order to `quantity`, like Sửa. */
  async function saveEdit(quantity: number) {
    if (!state || state.saving || state.step.kind !== 'edit') return
    const order = state.step.order
    const id = commandId(JSON.stringify([order.id, quantity]))
    const { mine, answer } = await send(() => repo.apply({ orderId: order.id, op: 'set', quantity, commandId: id }))
    const landed = answer && (answer.status === 'created' || answer.status === 'replayed')
    if (landed) saved(id, { ...order, quantity: answer.order?.quantity ?? quantity }, answer.line?.quantity ?? 0)
    if (!mine) return
    if (landed) close()
    else fail(!answer ? 'network' : answer.status === 'conflict' ? 'conflict' : 'not_open')
  }

  return { open, choose, close, saveNew, saveEdit, get state() { return state } }
}
