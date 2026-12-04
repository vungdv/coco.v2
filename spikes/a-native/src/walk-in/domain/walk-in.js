// The walk-in flow (docs/specs/walk-in): which dialog is open, and saving it. Pure; moved from coco lib/walkIn.ts.
import { retry } from '../../shared/http.js'
import { cleanName, findMatches } from './name-match.js'

export const MAX_QUANTITY = 999 // business rule (requirements R3.2, R3.3), not a tuning value

/**
 * @typedef {{ id: string, customer_name: string, quantity: number, delivery_date: string, delivered: boolean }} Existing
 * @typedef {{ date: string, name: string, quantity: number, commandId: string }} AddCommand
 * @typedef {{ orderId: string, op: 'set', quantity: number, commandId: string }} SetCommand
 * @typedef {{ status: 'created' | 'replayed' | 'conflict' | 'exists',
 *   order: { id: string, customer_name: string, quantity: number } | null, line: { quantity: number } | null }} AddResult
 * @typedef {{ status: string, order: { id: string, quantity: number } | null, line: { quantity: number } | null }} ApplyAnswer
 * @typedef {{ add(c: AddCommand): Promise<AddResult>, apply(c: SetCommand): Promise<ApplyAnswer> }} WalkInRepo
 * @typedef {{ kind: 'new', name: string } | { kind: 'confirm', order: Existing } | { kind: 'pick', orders: Existing[] }
 *   | { kind: 'edit', order: Existing }} WalkInStep
 * @typedef {{ step: WalkInStep, date: string, saving: boolean, error: 'network' | 'conflict' | 'not_open' | null }} WalkInState
 *   `date` is the date on screen when the chef started talking; `error` shows in the open form (R4.3).
 * @typedef {{ id: string, orderId: string, name: string, op: 'set', state: 'done', total: number, delta: number,
 *   at: string, doneAt: number }} WalkInResult
 *   The bpb:row-result contract (docs/specs/row-commands design).
 */

/** Stepper bounds for the forms: the new order form starts at 1 (R3.2), the edit form at 0 (R3.3). @param {number} n @param {number} min */
export const clampQuantity = (n, min) => Math.max(min, Math.min(MAX_QUANTITY, Math.trunc(Number.isFinite(n) ? n : 0)))

/**
 * @param {WalkInRepo} repo
 * @param {() => Existing[]} getOrders the Day_Orders
 * @param {(state: WalkInState | null) => void} onChange
 * @param {(result: WalkInResult) => void} onSaved
 * @param {{ now?: () => number, newId?: () => string, tries?: number, backoffMs?: number,
 *   sleep?: (ms: number) => Promise<unknown> }} [opts]
 */
export function createWalkIn(repo, getOrders, onChange, onSaved, opts = {}) {
  const now = opts.now ?? (() => Date.now())
  const newId = opts.newId ?? (() => crypto.randomUUID())
  /** @type {WalkInState | null} */
  let state = null
  /** @type {{ content: string, id: string } | null} */
  let last = null
  let session = 0 // a save that finishes after its dialog was replaced must not touch the new one

  const set = (/** @type {WalkInState | null} */ next) => { state = next; onChange(state) }
  const show = (/** @type {WalkInStep} */ step, /** @type {string} */ date) => set({ step, date, saving: false, error: null })
  const ask = (/** @type {Existing[]} */ matches, /** @type {string} */ date) =>
    show(matches.length === 1 ? { kind: 'confirm', order: matches[0] } : { kind: 'pick', orders: matches }, date)

  /** R4.1: the same content reuses its id, so a repeat replays; changed content is a new command. @param {string} content */
  const commandId = (content) => (last?.content === content ? last : (last = { content, id: newId() })).id

  /** R2.6, R3.9, R4.4 */
  function close() { session++; last = null; set(null) }

  /** R1.1, R1.3, R1.4, R2.1–R2.4. @param {string} heard @param {string} date */
  function open(heard, date) {
    const name = cleanName(heard)
    if (!name) return
    session++
    last = null
    const matches = findMatches(getOrders(), name)
    if (matches.length) ask(matches, date)
    else show({ kind: 'new', name }, date)
  }

  /** R2.5: "Yes", or one picked from the list. @param {Existing} order */
  function choose(order) { if (state) show({ kind: 'edit', order }, state.date) }

  /** @param {string} id @param {{ id: string, customer_name: string, quantity: number }} order @param {number} delta */
  function saved(id, order, delta) {
    const at = now()
    onSaved({ id, orderId: order.id, name: order.customer_name, op: 'set', state: 'done',
      total: order.quantity, delta, at: new Date(at).toISOString(), doneAt: at })
  }

  /**
   * @template T
   * @param {() => Promise<T>} call
   * @returns {Promise<{ mine: boolean, answer: T | null }>}
   */
  async function send(call) {
    const mine = session
    set({ .../** @type {WalkInState} */ (state), saving: true, error: null })
    try {
      const answer = await retry(call, opts.tries, opts.backoffMs, opts.sleep ? { sleep: opts.sleep } : {})
      return { mine: mine === session, answer }
    } catch {
      return { mine: mine === session, answer: null }
    }
  }
  const fail = (/** @type {NonNullable<WalkInState['error']>} */ error) =>
    set({ .../** @type {WalkInState} */ (state), saving: false, error })

  /** R3.5, R3.6, R3.8, R4.2. @param {string} rawName @param {number} quantity */
  async function saveNew(rawName, quantity) {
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

  /** R3.7: set the existing order to `quantity`, like Sửa. @param {number} quantity */
  async function saveEdit(quantity) {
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
