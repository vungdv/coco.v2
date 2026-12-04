// docs/specs/orders R2, R3. Ported from coco lib/orders.test.ts.
import { describe, expect, it } from 'vitest'
import { lineLabel, normalize, showLines, sortOrders, summarize, type LineOp, type OrderLine } from '../src/orders/domain/orders.ts'

const o = (id: string, delivered: boolean, placed_at: string, quantity = 1, created_at = placed_at) => normalize({
  id, customer_name: id, delivery_date: '2026-11-21', delivered, delivered_at: null, created_at,
  lines: [{ id: `${id}-1`, op: 'add', quantity, requested_quantity: quantity, message: '', placed_at }],
})
const ln = (op: LineOp, quantity: number, requested: number | null, placed_at: string): OrderLine =>
  ({ id: `${op}${placed_at}`, op, quantity, requested_quantity: requested, message: '', placed_at })
const withLines = (id: string, delivered: boolean, lines: OrderLine[]) => normalize({
  id, customer_name: id, delivery_date: '2026-11-21', delivered, delivered_at: null, created_at: lines[0].placed_at, lines })

describe('sortOrders (R2.2)', () => {
  it('Given mixed orders, Then undelivered first, each group by placed_at', () => {
    expect(sortOrders([o('a', true, '1'), o('b', false, '3'), o('c', false, '2')]).map((x) => x.id)).toEqual(['c', 'b', 'a'])
  })
  it('Given an order backfilled late, Then it still sorts by when the customer placed it', () => {
    const late = o('late', false, '2026-11-21T00:10:00Z', 1, '2026-11-21T05:00:00Z')
    const early = o('early', false, '2026-11-21T02:00:00Z', 1, '2026-11-21T02:00:01Z')
    expect(sortOrders([early, late]).map((x) => x.id)).toEqual(['late', 'early'])
  })
  it('Given open, delivered and cancelled orders, Then cancelled sort last so the kitchen never cooks them (D7)', () => {
    const cancelled = withLines('x', false, [ln('add', 1, 1, '0'), ln('cancel', -1, null, '1')])
    expect(sortOrders([cancelled, o('d', true, '5'), o('a', false, '9')]).map((x) => x.id)).toEqual(['a', 'd', 'x'])
  })
})

describe('summarize (R3)', () => {
  it('Given one delivered and one pending order, Then it counts total and remaining orders and portions', () => {
    expect(summarize([o('a', true, '1', 5), o('b', false, '2', 2)])).toEqual({ orders: 2, ordersLeft: 1, portions: 7, portionsLeft: 2 })
  })
  it('Given open orders 5 and 2, a delivered 3 and a cancelled one, Then Orders 2/3 and Portions 7/10 (V16)', () => {
    const list = [o('a', false, '1', 5), o('b', false, '2', 2), o('c', true, '3', 3),
      withLines('x', false, [ln('add', 4, 4, '4'), ln('cancel', -4, null, '5')])]
    expect(summarize(list)).toEqual({ orders: 3, ordersLeft: 2, portions: 10, portionsLeft: 7 })
  })
  it('Given one customer with three lines, Then it counts as one order with the summed portions (V15)', () => {
    const lan = withLines('lan', false, [ln('add', 5, 5, '1'), ln('add', 2, 2, '2'), ln('reduce', -3, 3, '3')])
    expect(summarize([lan])).toEqual({ orders: 1, ordersLeft: 1, portions: 4, portionsLeft: 4 })
  })
})

describe('normalize', () => {
  it('Given an order cached in the v1 shape, Then it is read as one add line with its total, message and time', () => {
    const n = normalize({ id: 'a', customer_name: 'A', delivery_date: '2026-11-21', delivered: false, delivered_at: null,
      created_at: '2026-11-21T05:00:00Z', quantity: 5, message: 'Em 5 suất', placed_at: '2026-11-21T00:10:00Z' })
    expect([n.quantity, n.placed_at, n.lines.length, n.lines[0].op, n.lines[0].message]).toEqual([5, '2026-11-21T00:10:00Z', 1, 'add', 'Em 5 suất'])
  })
  it('Given a Supabase row with unordered order_lines, Then lines are sorted, total is their sum, row time is the first line', () => {
    const n = normalize({ id: 'a', customer_name: 'A', delivery_date: 'd', delivered: false, delivered_at: null, created_at: 'c',
      order_lines: [
        { id: '2', op: 'reduce', quantity: -2, requested_quantity: 2, message: 'bớt 2', placed_at: '2026-11-21T02:00:00Z' },
        { id: '1', op: 'add', quantity: 5, requested_quantity: 5, message: '5 suất', placed_at: '2026-11-21T01:00:00Z' },
      ] })
    expect([n.quantity, n.placed_at, n.lines.map((l) => l.id)]).toEqual([3, '2026-11-21T01:00:00Z', ['1', '2']])
    expect('order_lines' in n).toBe(false)
  })
})

describe('lineLabel / showLines (R2.4, R2.5)', () => {
  it('Given each op, Then the delta reads +5, −2, =3 (requested target), ✕, ✎', () => {
    expect([ln('add', 5, 5, ''), ln('reduce', -2, 10, ''), ln('set', -4, 3, ''), ln('cancel', -3, null, ''), ln('note', 0, null, '')].map(lineLabel))
      .toEqual(['+5', '−2', '=3', '✕', '✎'])
  })
  it('Given a single add line, Then only the message shows; with adjustments, Then each line is listed', () => {
    expect(showLines(o('a', false, '1'))).toBe(false)
    expect(showLines(withLines('b', false, [ln('add', 5, 5, '1'), ln('reduce', -1, 1, '2')]))).toBe(true)
  })
})
