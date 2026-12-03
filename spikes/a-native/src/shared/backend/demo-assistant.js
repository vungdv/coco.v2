// Demo mode only: a stand-in for the Assistant that understands the simple command forms and edits the demo orders.
// The real extraction lives in the Assistant; this only shows the flow without a backend. Moved from coco lib/demoVoice.ts.

/** @typedef {import('./demo.js').Row} Row */
/** @typedef {import('./index.js').VoiceCommand} VoiceCommand */
/** @typedef {import('./index.js').CommandResult} CommandResult */

// How long the stand-in takes to pick a command up, then to apply it: long enough to see each state.
export const PICKUP_MS = 600
export const WORK_MS = 900

const plain = (/** @type {string} */ s) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').toLowerCase()
const HONORIFICS = new Set(['chi', 'anh', 'em', 'co', 'chu', 'bac', 'ba', 'ong', 'ban'])
/** Word order is ignored; only a leading honorific is dropped, since "Anh" also ends names like "Minh Anh". */
const key = (/** @type {string} */ name) => {
  const words = plain(name).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean)
  return (words.length > 1 && HONORIFICS.has(words[0]) ? words.slice(1) : words).sort().join(' ')
}

/** @type {[NonNullable<CommandResult['op']>, RegExp][]} */
const PATTERNS = [
  ['delete', /^(.+?)[,\s]+(?:xoá|xóa) đơn$/iu],
  ['cancel', /^(.+?)[,\s]+(?:huỷ|hủy) đơn$/iu],
  ['add', /^(.+?)[,\s]+thêm (\d+)(?: suất| phần)?$/iu],
  ['reduce', /^(.+?)[,\s]+(?:bớt|giảm) (\d+)(?: suất| phần)?$/iu],
  ['set', /^(.+?)[,\s]+(\d+) (?:suất|phần)$/iu],
]

/** @param {string} transcript */
export function parseDemo(transcript) {
  const s = transcript.normalize('NFC').trim().replace(/[.!]+$/, '')
  for (const [op, re] of PATTERNS) {
    const m = re.exec(s)
    if (m) return { op, name: m[1].trim(), qty: m[2] === undefined ? null : Number(m[2]) }
  }
  return null
}

/** @param {Row} o */
const total = (o) => o.order_lines.reduce((n, l) => n + l.quantity, 0)

/**
 * Apply one command to the demo orders of its date.
 * @param {Row[]} orders @param {VoiceCommand} command @param {string} at
 * @returns {{ orders: Row[], status: 'done' | 'failed', result: CommandResult }}
 */
export function applyDemo(orders, command, at) {
  const fail = (/** @type {CommandResult} */ result) => ({ orders, status: /** @type {const} */ ('failed'), result })
  const p = parseDemo(command.transcript)
  if (!p) return fail({ error: 'not_understood' })
  const day = orders.filter((o) => o.delivery_date === command.delivery_date && !o.deleted_at && !o.delivered)
  const matches = day.filter((o) => key(o.customer_name) === key(p.name))
  const partial = matches.length ? matches
    : day.filter((o) => key(p.name).split(' ').every((w) => key(o.customer_name).split(' ').includes(w)))
  if (partial.length > 1) return fail({ error: 'ambiguous', detail: p.name, candidates: partial.map((o) => o.customer_name) })
  const found = partial[0]
  if (!found && p.op !== 'add' && p.op !== 'set') return fail({ error: 'not_found', detail: p.name })

  const before = found ? total(found) : 0
  const qty = p.qty ?? 0
  const delta = { add: qty, set: qty - before, reduce: -Math.min(qty, before), cancel: -before, delete: -before }[p.op]
  const line = { id: command.id, op: p.op, quantity: delta, requested_quantity: p.qty, message: command.transcript,
    placed_at: at, source: 'voice' }
  /** @type {Row} */
  const order = found
    ? { ...found, order_lines: [...found.order_lines, line], deleted_at: p.op === 'delete' ? at : found.deleted_at }
    : { id: `demo-${command.id}`, customer_name: p.name, delivery_date: command.delivery_date, delivered: false,
      delivered_at: null, created_at: at, deleted_at: null, order_lines: [line] }
  return {
    orders: [...orders.filter((o) => o.id !== order.id), order],
    status: 'done',
    result: { op: p.op, order_id: order.id, customer_name: order.customer_name, quantity: total(order), delta },
  }
}
