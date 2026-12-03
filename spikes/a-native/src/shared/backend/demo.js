// Demo backend: a small "database" in localStorage that answers the same contracts as Supabase
// (orders select, set_delivered, apply_order_command, add_order, change feed), with the same maths as
// coco's place_order_line. Writes in another tab arrive through the `storage` event, like Realtime.
import { todayVN } from '../date.js'
import { readJSON, storageKey, writeJSON } from '../storage.js'
import { applyDemo, PICKUP_MS, WORK_MS } from './demo-assistant.js'

const KEY = 'demo-db-v1'

/**
 * @typedef {{ id: string, op: string, quantity: number, requested_quantity: number | null, message: string,
 *   placed_at: string, source?: string }} Line
 * @typedef {{ id: string, customer_name: string, delivery_date: string, delivered: boolean,
 *   delivered_at: string | null, created_at: string, deleted_at?: string | null, order_lines: Line[] }} Row
 */

/** The coco demo seed, for today. @returns {Row[]} */
function seed(day = todayVN()) {
  const at = (/** @type {string} */ hhmm) => new Date(`${day}T${hhmm}:00+07:00`).toISOString()
  /** @param {number} i @param {string} name @param {[string, number, number | null, string, string][]} lines */
  const mk = (i, name, lines) => ({
    id: `demo-${i}`, customer_name: name, delivery_date: day, delivered: false, delivered_at: null,
    created_at: at(`0${i}:00`), deleted_at: null,
    order_lines: lines.map(([op, quantity, requested, message, hhmm], j) =>
      ({ id: `demo-${i}-${j}`, op, quantity, requested_quantity: requested, message, placed_at: at(hhmm) })),
  })
  return [
    mk(1, 'Honey', [['add', 5, 5, 'Em 5 suất nhé 🍲', '07:15']]),
    mk(2, 'Chị Lan', [['add', 2, 2, 'Ít cay, giao trước 11h', '08:40']]),
    mk(3, 'Anh Minh', [['add', 10, 10, 'Giao tới công ty, gọi khi tới tầng 3. Cảm ơn bếp!', '09:05'],
      ['reduce', -2, 2, 'Bớt 2 suất nha bếp', '09:40']]),
    mk(4, 'Cô Hạnh', [['add', 3, 3, '3 suất', '08:10'], ['cancel', -3, null, 'Hủy giúp cô nhé', '10:02']]),
  ]
}

/** The demo restarts each day, so a visit on another day still shows today's sample orders. @returns {Row[]} */
function read() {
  const db = /** @type {{ seededFor: string, orders: Row[] } | null} */ (readJSON(KEY))
  if (db && db.seededFor === todayVN()) return db.orders
  const orders = seed()
  writeJSON(KEY, { seededFor: todayVN(), orders })
  return orders
}

/** @param {Row[]} orders */
function write(orders) {
  writeJSON(KEY, { seededFor: todayVN(), orders })
  notify()
}

/** @type {Set<() => void>} */
const listeners = new Set()
const notify = () => queueMicrotask(() => listeners.forEach((l) => l()))
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => { if (e.key === storageKey(KEY)) notify() })
}

/** @param {Row} o */
const total = (o) => o.order_lines.reduce((n, l) => n + l.quantity, 0)
/** @param {string} name */
const customerKey = (name) => name.trim().toLowerCase()
const invalid = (/** @type {string} */ msg) => Object.assign(new Error(msg), { code: '22023' })

/** @type {Record<string, (p: any) => unknown>} */
const rpcs = {
  set_delivered({ p_id, p_delivered }) {
    const orders = read()
    const o = orders.find((x) => x.id === p_id && !x.deleted_at)
    if (!o) throw invalid('order not found')
    o.delivered = p_delivered
    o.delivered_at = p_delivered ? new Date().toISOString() : null
    write(orders)
    return null
  },

  /** spec v4 §5 and v3.3 D3: one staff command on one order, idempotent by p_command_id. */
  apply_order_command({ p_order_id, p_op, p_quantity = null, p_command_id, p_note = null }) {
    if (!['set', 'cancel', 'delete', 'note'].includes(p_op)) throw invalid('bad op')
    if (p_op === 'set' && !(Number.isInteger(p_quantity) && p_quantity >= 0)) throw invalid('set needs a quantity')
    if (p_op !== 'set' && p_quantity !== null) throw invalid('only set takes a quantity')
    if ((p_op === 'note') !== (p_note !== null)) throw invalid('note needs p_note')
    const orders = read()
    const prior = orders.find((o) => o.order_lines.some((l) => l.id === p_command_id))
    if (prior) {
      const line = /** @type {Line} */ (prior.order_lines.find((l) => l.id === p_command_id))
      const same = prior.id === p_order_id && line.op === p_op && line.requested_quantity === p_quantity
        && line.message === (p_note ?? '')
      return { status: same ? 'replayed' : 'conflict', order: { id: prior.id, quantity: total(prior) }, line }
    }
    const o = orders.find((x) => x.id === p_order_id)
    if (!o || o.delivered || o.deleted_at) return { status: 'not_open', order: null, line: null }
    const now = new Date().toISOString()
    const delta = p_op === 'set' ? p_quantity - total(o) : p_op === 'note' ? 0 : -total(o)
    const line = { id: p_command_id, op: p_op, quantity: delta, requested_quantity: p_quantity, message: p_note ?? '',
      placed_at: now, source: 'staff' }
    o.order_lines.push(line)
    if (p_op === 'delete') o.deleted_at = now
    write(orders)
    return { status: 'created', order: { id: o.id, quantity: total(o) }, line }
  },

  /** spec v3.2 A2: create only; an open order for the same customer key answers `exists`. */
  add_order({ p_delivery_date, p_customer_name, p_quantity, p_command_id }) {
    const orders = read()
    /** @param {string} status @param {Row} o @param {Line | null} line */
    const answer = (status, o, line = null) =>
      ({ status, order: { id: o.id, customer_name: o.customer_name, quantity: total(o) }, line })
    const prior = orders.find((o) => o.order_lines.some((l) => l.id === p_command_id))
    if (prior) {
      const line = /** @type {Line} */ (prior.order_lines.find((l) => l.id === p_command_id))
      const same = line.op === 'add' && line.requested_quantity === p_quantity && prior.delivery_date === p_delivery_date
        && customerKey(prior.customer_name) === customerKey(p_customer_name)
      return answer(same ? 'replayed' : 'conflict', prior, line)
    }
    const open = orders.find((o) => !o.delivered && !o.deleted_at && o.delivery_date === p_delivery_date
      && customerKey(o.customer_name) === customerKey(p_customer_name))
    if (open) return answer('exists', open)
    const now = new Date().toISOString()
    const line = { id: p_command_id, op: 'add', quantity: p_quantity, requested_quantity: p_quantity, message: '',
      placed_at: now, source: 'staff' }
    const o = { id: `walkin-${p_command_id}`, customer_name: p_customer_name.trim(), delivery_date: p_delivery_date,
      delivered: false, delivered_at: null, created_at: now, deleted_at: null, order_lines: [line] }
    orders.push(o)
    write(orders)
    return answer('created', o, line)
  },
}

/**
 * Voice commands in demo mode: kept in memory; the stand-in Assistant picks each one up after PICKUP_MS and
 * applies it to the demo orders after WORK_MS, reporting progress like the live feed does.
 * @returns {import('./index.js').VoiceRepo}
 */
function createDemoVoice() {
  /** @typedef {import('./index.js').VoiceCommand} VoiceCommand */
  /** @type {Map<string, VoiceCommand>} */
  const commands = new Map()
  /** @type {Set<(c: VoiceCommand) => void>} */
  const watchers = new Set()
  const report = (/** @type {VoiceCommand} */ c) => { commands.set(c.id, c); watchers.forEach((w) => w(structuredClone(c))) }
  return {
    async send(transcript, delivery_date) {
      /** @type {VoiceCommand} */
      const c = { id: crypto.randomUUID(), transcript, delivery_date, status: 'queued', result: null }
      commands.set(c.id, c)
      setTimeout(() => {
        if (commands.get(c.id)?.status !== 'queued') return
        report({ ...c, status: 'processing' })
        setTimeout(() => {
          const out = applyDemo(read(), c, new Date().toISOString())
          if (out.status === 'done') write(out.orders)
          report({ ...c, status: out.status, result: out.result })
        }, WORK_MS)
      }, PICKUP_MS)
      return structuredClone(c)
    },
    async get(ids) { return ids.flatMap((id) => { const c = commands.get(id); return c ? [structuredClone(c)] : [] }) },
    async dismiss(id) {
      const c = commands.get(id)
      if (c?.status !== 'queued') return false
      report({ ...c, status: 'dismissed' })
      return true
    },
    subscribe(onChange) { watchers.add(onChange); return () => { watchers.delete(onChange) } },
  }
}

/** @returns {import('./index.js').Backend} */
export function createDemoBackend() {
  const staff = { app_metadata: { role: 'staff' } }
  return {
    mode: 'demo',
    async listOrders(date) {
      const rows = read().filter((o) => o.delivery_date === date && !o.deleted_at)
        .sort((a, b) => a.created_at.localeCompare(b.created_at))
      return structuredClone(rows)
    },
    async rpc(name, params) {
      const fn = rpcs[name]
      if (!fn) throw new Error(`demo backend has no rpc ${name}`)
      return structuredClone(fn(params))
    },
    onOrdersChange(_date, onChange) {
      listeners.add(onChange)
      return () => { listeners.delete(onChange) }
    },
    async ping() { return true },
    voiceCommands: createDemoVoice(),
    auth: {
      async getUser() { return staff },
      onChange() { return () => {} },
      async signIn() { return {} },
      async setPassword() { return {} },
      async signOut() {},
    },
  }
}
