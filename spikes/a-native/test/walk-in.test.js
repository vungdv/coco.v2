// specs/walk-in: name matching and the walk-in flow (ported from coco nameMatch.test.ts and walkIn.test.ts),
// and add_order in the demo backend.
import './helpers.js'
import assert from 'node:assert/strict'
import { beforeEach, describe, it, mock } from 'node:test'
import { createDemoBackend } from '../src/shared/backend/demo.js'
import { todayVN } from '../src/shared/date.js'
import { cleanName, findMatches, nameKey } from '../src/walk-in/domain/name-match.js'
import { clampQuantity, createWalkIn, MAX_QUANTITY } from '../src/walk-in/domain/walk-in.js'

/** @typedef {import('../src/walk-in/domain/walk-in.js').Existing} Existing */
/** @typedef {import('../src/walk-in/domain/walk-in.js').AddCommand} AddCommand */

const D = '2030-04-01'
/** @returns {Existing} */
const order = (/** @type {string} */ id, /** @type {string} */ name, quantity = 7, delivered = false) =>
  ({ id, customer_name: name, quantity, delivery_date: D, delivered })

describe('Name_Match', () => {
  for (const [a, b] of [['Hương Lê', 'Lê Hương'], ['lê hương', 'Lê Hương'], ['Chị Mai', 'Mai'], ['  Lê   Hương. ', 'Lê Hương'],
    ['Lê Hương'.normalize('NFD'), 'Lê Hương']]) {
    it(`Given "${a}" and "${b}", Then they are the same customer (word order, case, a leading title, spacing)`, () =>
      assert.equal(nameKey(a), nameKey(b)))
  }
  for (const [a, b, why] of [['Minh Anh', 'Anh Minh', 'a trailing title is a given name'], ['Le Huong', 'Lê Hương', 'accents count'],
    ['Hương', 'Lê Hương', 'part of a name is another customer']]) {
    it(`Given "${a}" and "${b}", Then they are different customers: ${why}`, () => assert.notEqual(nameKey(a), nameKey(b)))
  }
  it('Given a title alone, Then it is kept as the name', () => assert.equal(nameKey('Anh'), 'anh'))
  it('Given delivered and open orders with the name, Then only those not delivered match (Day_Orders)', () => {
    const list = [order('1', 'Lê Hương', 7, true), order('2', 'Hương Lê'), order('3', 'Lan')]
    assert.deepEqual(findMatches(list, 'Lê Hương').map((o) => o.id), ['2'])
  })
  it('Given nothing but punctuation, Then nothing matches and the name is empty (R1.2, R1.3)', () => {
    assert.deepEqual(findMatches([order('1', 'Lan')], ' . '), [])
    assert.equal(cleanName(' . '), '')
  })
})

/** @param {Existing[]} orders */
function setup(orders = []) {
  let n = 0
  const add = mock.fn(async (/** @type {AddCommand} */ c) =>
    /** @type {import('../src/walk-in/domain/walk-in.js').AddResult} */ ({ status: 'created', order: { id: 'new', customer_name: c.name, quantity: c.quantity }, line: { quantity: c.quantity } }))
  const apply = mock.fn(async (/** @type {import('../src/walk-in/domain/walk-in.js').SetCommand} */ c) =>
    ({ status: 'created', order: { id: c.orderId, quantity: c.quantity }, line: { quantity: c.quantity - 7 } }))
  /** @type {import('../src/walk-in/domain/walk-in.js').WalkInResult[]} */
  const saved = []
  const walk = createWalkIn({ add, apply }, () => orders, () => {}, (r) => saved.push(r),
    { newId: () => `id-${++n}`, backoffMs: 0, now: () => 0, sleep: async () => {} })
  const step = () => /** @type {import('../src/walk-in/domain/walk-in.js').WalkInState} */ (walk.state).step
  return { walk, add, apply, saved, step, orders }
}

describe('walk-in flow: main scenarios', () => {
  it('Given a new name, When saved, Then the order is created once and the dialog closes (R2.1, R3.6, R3.8)', async () => {
    const t = setup()
    t.walk.open('Lê Hương.', D)
    assert.deepEqual(t.step(), { kind: 'new', name: 'Lê Hương' })
    await t.walk.saveNew('Lê Hương', 4)
    assert.deepEqual(t.add.mock.calls.map((c) => c.arguments[0]), [{ date: D, name: 'Lê Hương', quantity: 4, commandId: 'id-1' }])
    assert.equal(t.walk.state, null)
    assert.partialDeepStrictEqual(t.saved, [{ name: 'Lê Hương', total: 4, delta: 0, state: 'done' }])
  })
  it('Given one open order with the name, When confirmed and saved, Then its total is set (R2.2, R2.5, R3.7)', async () => {
    const t = setup([order('a', 'Lê Hương')])
    t.walk.open('hương lê', D)
    assert.equal(t.step().kind, 'confirm')
    t.walk.choose(t.orders[0])
    await t.walk.saveEdit(4)
    assert.deepEqual(t.apply.mock.calls.map((c) => c.arguments[0]), [{ orderId: 'a', op: 'set', quantity: 4, commandId: 'id-1' }])
    assert.equal(t.add.mock.callCount(), 0)
    assert.partialDeepStrictEqual(t.saved, [{ name: 'Lê Hương', total: 4, delta: -3 }])
  })
  it('Given one cancelled order with the name, Then the question is asked about it (R2.3)', () => {
    const t = setup([order('a', 'Lan', 0)])
    t.walk.open('Lan', D)
    assert.partialDeepStrictEqual(t.step(), { kind: 'confirm', order: { id: 'a', quantity: 0 } })
  })
  it('Given two orders with the name, Then they are listed (R2.4)', () => {
    const t = setup([order('a', 'Lê Hương'), order('b', 'Chị Lê Hương')])
    t.walk.open('Lê Hương', D)
    assert.partialDeepStrictEqual(t.step(), { kind: 'pick', orders: [{ id: 'a' }, { id: 'b' }] })
  })
  it('Given "Say again", Then the dialog closes and nothing is saved (R2.6)', () => {
    const t = setup([order('a', 'Lan')])
    t.walk.open('Lan', D)
    t.walk.close()
    assert.equal(t.walk.state, null)
    assert.equal(t.add.mock.callCount() + t.apply.mock.callCount(), 0)
  })
})

describe('walk-in flow: edge cases and failures', () => {
  it('Given the name is edited to an existing one, When saved, Then it asks and stores nothing (R3.5)', async () => {
    const t = setup([order('a', 'Lan')])
    t.walk.open('Lam', D)
    await t.walk.saveNew('Lan', 2)
    assert.equal(t.step().kind, 'confirm')
    assert.equal(t.add.mock.callCount(), 0)
  })
  it('Given another phone created the order, When saved, Then it asks about that order (R4.2)', async () => {
    const t = setup()
    t.add.mock.mockImplementationOnce(async () => ({ status: 'exists', order: { id: 'x', customer_name: 'Lan', quantity: 3 }, line: null }))
    t.walk.open('Lan', D)
    await t.walk.saveNew('Lan', 2)
    assert.partialDeepStrictEqual(t.step(), { kind: 'confirm', order: { id: 'x', quantity: 3 } })
    assert.deepEqual(t.saved, [])
  })
  it('Given Save is tapped twice, Then one call is sent (R4.1)', async () => {
    const t = setup()
    t.walk.open('Lan', D)
    await Promise.all([t.walk.saveNew('Lan', 2), t.walk.saveNew('Lan', 2)])
    assert.equal(t.add.mock.callCount(), 1)
  })
  it('Given the network fails, Then the form stays open and a retry of the same content reuses the id (R4.1, R4.3)', async () => {
    const t = setup()
    t.add.mock.mockImplementation(async () => { throw new Error('offline') })
    t.walk.open('Lan', D)
    await t.walk.saveNew('Lan', 2)
    assert.partialDeepStrictEqual(t.walk.state, { error: 'network', saving: false, step: { kind: 'new' } })
    await t.walk.saveNew('Lan', 2)
    await t.walk.saveNew('Lan', 3)
    assert.deepEqual([...new Set(t.add.mock.calls.map((c) => c.arguments[0].commandId))], ['id-1', 'id-2'])
  })
  it('Given the order was delivered meanwhile, When the edit is saved, Then the reason shows in the form (R4.3)', async () => {
    const t = setup([order('a', 'Lan')])
    t.apply.mock.mockImplementationOnce(async () => ({ status: 'not_open', order: null, line: null }))
    t.walk.open('Lan', D)
    t.walk.choose(t.orders[0])
    await t.walk.saveEdit(2)
    assert.partialDeepStrictEqual(t.walk.state, { error: 'not_open', step: { kind: 'edit' } })
  })
  it('Given the dialog is closed during a save, Then the result still shows and nothing reopens', async () => {
    const t = setup()
    t.walk.open('Lan', D)
    const p = t.walk.saveNew('Lan', 2)
    t.walk.close()
    await p
    assert.equal(t.walk.state, null)
    assert.equal(t.saved.length, 1)
  })
  it('Given no words, Then nothing opens (R1.2)', () => {
    const t = setup()
    t.walk.open('  ', D)
    assert.equal(t.walk.state, null)
  })
})

describe('the forms keep the number in bounds (R3.2, R3.3)', () => {
  it('Given the new order form, Then it allows from one up to the maximum', () => {
    assert.deepEqual([clampQuantity(0, 1), clampQuantity(1, 1), clampQuantity(MAX_QUANTITY, 1), clampQuantity(MAX_QUANTITY + 1, 1)],
      [1, 1, MAX_QUANTITY, MAX_QUANTITY])
  })
  it('Given the edit form, Then it allows zero, and a non-number reads as the minimum', () => {
    assert.deepEqual([clampQuantity(-1, 0), clampQuantity(0, 0), clampQuantity(Number.NaN, 0)], [0, 0, 0])
  })
})

describe('add_order in the demo backend (R3.6, R4.1, R4.2)', () => {
  beforeEach(() => localStorage.clear())
  const c = { p_delivery_date: todayVN(), p_customer_name: 'Lan', p_quantity: 2, p_command_id: 'k' }
  it('Given a new name, Then it is created once, the same command replays, and the same name answers exists', async () => {
    const b = createDemoBackend()
    assert.equal((await b.rpc('add_order', c)).status, 'created')
    assert.equal((await b.rpc('add_order', c)).status, 'replayed')
    assert.equal((await b.rpc('add_order', { ...c, p_command_id: 'k2', p_customer_name: 'lan' })).status, 'exists')
    assert.equal((await b.listOrders(todayVN())).filter((o) => o.customer_name === 'Lan').length, 1)
  })
})
