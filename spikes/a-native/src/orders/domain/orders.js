// Orders domain (docs/specs/orders). Pure; moved from coco lib/orders.ts without behaviour changes.

/**
 * @typedef {'add' | 'reduce' | 'set' | 'cancel' | 'delete' | 'note'} LineOp
 * @typedef {{ id: string, op: LineOp, quantity: number, requested_quantity: number | null, message: string,
 *   placed_at: string, source?: string }} OrderLine
 * @typedef {{ id: string, customer_name: string, delivery_date: string, delivered: boolean,
 *   delivered_at: string | null, created_at: string, lines: OrderLine[], quantity: number, placed_at: string,
 *   pending?: boolean }} Order
 * @typedef {{ orders: number, ordersLeft: number, portions: number, portionsLeft: number }} Summary
 */

/**
 * Accepts a Supabase row (`order_lines`), a cached Order (`lines`) or a v1 order (read as one 'add' line),
 * and derives the total and the first line's time.
 * @param {any} raw
 * @returns {Order}
 */
export function normalize(raw) {
  const { order_lines, lines: own, message, ...o } = raw
  /** @type {OrderLine[]} */
  const lines = [...(own ?? order_lines ?? [{
    id: `${o.id}:v1`, op: 'add', quantity: o.quantity ?? 0, requested_quantity: o.quantity ?? 0,
    message: message ?? '', placed_at: o.placed_at ?? o.created_at,
  }])].sort((a, b) => a.placed_at.localeCompare(b.placed_at))
  return {
    ...o,
    lines,
    quantity: lines.reduce((n, l) => n + l.quantity, 0),
    placed_at: lines[0]?.placed_at ?? o.created_at,
  }
}

/** An undelivered order whose lines sum to 0 was cancelled (spec v2 D7). @param {Pick<Order, 'delivered' | 'quantity'>} o */
export const isCancelled = (o) => !o.delivered && o.quantity <= 0

/** @param {Order} o */
const rank = (o) => (isCancelled(o) ? 2 : o.delivered ? 1 : 0)

/** Open first, then delivered, then cancelled; each group by placed_at ascending. @param {Order[]} list */
export function sortOrders(list) {
  return [...list].sort((a, b) => rank(a) - rank(b) || a.placed_at.localeCompare(b.placed_at))
}

/** Counts orders, not lines; cancelled orders count for nothing (V16). @param {Order[]} list @returns {Summary} */
export function summarize(list) {
  const active = list.filter((o) => o.quantity > 0)
  const left = active.filter((o) => !o.delivered)
  return {
    orders: active.length,
    ordersLeft: left.length,
    portions: active.reduce((n, o) => n + o.quantity, 0),
    portionsLeft: left.reduce((n, o) => n + o.quantity, 0),
  }
}

/** The mark before a line's message: +5, −2, =3, ✕, or ✎ for a note. @param {OrderLine} l */
export function lineLabel(l) {
  switch (l.op) {
    case 'add': return `+${l.quantity}`
    case 'reduce': return `−${-l.quantity}`
    case 'set': return `=${l.requested_quantity}`
    case 'cancel':
    case 'delete': return '✕'
    case 'note': return '✎'
  }
}

/** A lone add line reads like a v1 order: just the message. @param {Order} o */
export const showLines = (o) => !(o.lines.length === 1 && o.lines[0].op === 'add' && o.lines[0].source !== 'voice')
