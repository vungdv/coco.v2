// Orders domain (specs/orders). Pure; moved from coco lib/orders.ts without behaviour changes.

export type LineOp = 'add' | 'reduce' | 'set' | 'cancel' | 'delete' | 'note'

/** One immutable customer message (spec v2 §3). `quantity` is the signed delta it applied. */
export interface OrderLine {
  id: string
  op: LineOp
  quantity: number
  requested_quantity: number | null
  message: string
  placed_at: string
  source?: string
}

/** One customer's order for a day; `quantity` and `placed_at` are derived from its lines. */
export interface Order {
  id: string
  customer_name: string
  delivery_date: string
  delivered: boolean
  delivered_at: string | null
  created_at: string
  lines: OrderLine[]
  quantity: number
  placed_at: string
  pending?: boolean
}

export interface Summary { orders: number; ordersLeft: number; portions: number; portionsLeft: number }

type RawOrder = Omit<Order, 'lines' | 'quantity' | 'placed_at'> & {
  lines?: OrderLine[]; order_lines?: OrderLine[]
  quantity?: number; message?: string; placed_at?: string // v1 shape (offline cache, old demo data)
}

/** Accepts a Supabase row, a cached Order, or a v1 order (read as one 'add' line) and derives totals. */
export function normalize(raw: RawOrder): Order {
  const { order_lines, lines: own, message, ...o } = raw
  const lines = [...(own ?? order_lines ?? [{
    id: `${o.id}:v1`, op: 'add' as const, quantity: o.quantity ?? 0, requested_quantity: o.quantity ?? 0,
    message: message ?? '', placed_at: o.placed_at ?? o.created_at,
  }])].sort((a, b) => a.placed_at.localeCompare(b.placed_at))
  return {
    ...o,
    lines,
    quantity: lines.reduce((n, l) => n + l.quantity, 0),
    placed_at: lines[0]?.placed_at ?? o.created_at,
  }
}

/** An undelivered order whose lines sum to 0 was cancelled (spec v2 D7). */
export const isCancelled = (o: Pick<Order, 'delivered' | 'quantity'>) => !o.delivered && o.quantity <= 0

const rank = (o: Order) => (isCancelled(o) ? 2 : o.delivered ? 1 : 0)

/** Open first, then delivered, then cancelled; each group by placed_at ascending. */
export function sortOrders(list: Order[]): Order[] {
  return [...list].sort((a, b) => rank(a) - rank(b) || a.placed_at.localeCompare(b.placed_at))
}

/** Counts orders, not lines; cancelled orders count for nothing (V16). */
export function summarize(list: Order[]): Summary {
  const active = list.filter((o) => o.quantity > 0)
  const left = active.filter((o) => !o.delivered)
  return {
    orders: active.length,
    ordersLeft: left.length,
    portions: active.reduce((n, o) => n + o.quantity, 0),
    portionsLeft: left.reduce((n, o) => n + o.quantity, 0),
  }
}

/** The mark before a line's message: +5, −2, =3, ✕, or ✎ for a note. */
export function lineLabel(l: OrderLine): string {
  switch (l.op) {
    case 'add': return `+${l.quantity}`
    case 'reduce': return `−${-l.quantity}`
    case 'set': return `=${l.requested_quantity}`
    case 'cancel':
    case 'delete': return '✕'
    case 'note': return '✎'
  }
}

/** A lone add line reads like a v1 order: just the message. */
export const showLines = (o: Order) => !(o.lines.length === 1 && o.lines[0].op === 'add' && o.lines[0].source !== 'voice')
