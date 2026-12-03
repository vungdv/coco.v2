// specs/app-shell R1 (demo backend answers the same contracts) and specs/auth R1, R3.
import './helpers.js'
import assert from 'node:assert/strict'
import { beforeEach, describe, it } from 'node:test'
import { openedFromEmailLink, stateFor } from '../src/auth/session.js'
import { createDemoBackend } from '../src/shared/backend/demo.js'
import { todayVN } from '../src/shared/date.js'

describe('session state (auth R1, R3)', () => {
  const staff = { app_metadata: { role: 'staff' } }
  it('Given no user, Then the sign-in form; a staff user, Then the orders; anyone else, Then no access', () => {
    assert.equal(stateFor(null, false, false), 'signedout')
    assert.equal(stateFor(staff, false, false), 'ok')
    assert.equal(stateFor({ app_metadata: {} }, false, false), 'denied')
  })
  it('Given the page came from an invite link, Then the password form comes first, and after saving the role decides', () => {
    assert.equal(stateFor(staff, true, false), 'setpassword')
    assert.equal(stateFor(staff, true, true), 'ok')
  })
  it('Given invite and recovery hashes, Then they are recognised; a date hash is not', () => {
    assert.equal(openedFromEmailLink('#access_token=x&type=invite'), true)
    assert.equal(openedFromEmailLink('#access_token=x&type=recovery'), true)
    assert.equal(openedFromEmailLink('#/?date=2026-12-03'), false)
  })
})

describe('demo backend: same contracts as Supabase', () => {
  /** @type {ReturnType<typeof createDemoBackend>} */
  let db
  beforeEach(() => { localStorage.clear(); db = createDemoBackend() })
  const today = todayVN()
  const total = (o) => o.order_lines.reduce((n, l) => n + l.quantity, 0)

  it('Given a fresh demo, Then today has the 4 coco sample orders in the Supabase row shape', async () => {
    const rows = await db.listOrders(today)
    assert.deepEqual(rows.map((o) => o.customer_name), ['Honey', 'Chị Lan', 'Anh Minh', 'Cô Hạnh'])
    assert.ok(rows.every((o) => Array.isArray(o.order_lines)))
  })
  it('Given set_delivered, Then the order is delivered with a time, and undo clears it (S8, S9)', async () => {
    await db.rpc('set_delivered', { p_id: 'demo-1', p_delivered: true })
    let o = (await db.listOrders(today)).find((x) => x.id === 'demo-1')
    assert.equal(o.delivered, true)
    assert.ok(o.delivered_at)
    await db.rpc('set_delivered', { p_id: 'demo-1', p_delivered: false })
    o = (await db.listOrders(today)).find((x) => x.id === 'demo-1')
    assert.deepEqual([o.delivered, o.delivered_at], [false, null])
  })
  it('Given total 8, When set 6, Then a staff =6 line with delta −2 (R1, R2)', async () => {
    const r = await db.rpc('apply_order_command', { p_order_id: 'demo-3', p_op: 'set', p_quantity: 6, p_command_id: 'k1' })
    assert.partialDeepStrictEqual(r, { status: 'created', order: { quantity: 6 }, line: { quantity: -2, source: 'staff' } })
    const o = (await db.listOrders(today)).find((x) => x.id === 'demo-3')
    assert.equal(total(o), 6)
  })
  it('Given the same command again, Then replayed; the same id with other content, Then conflict (R10)', async () => {
    await db.rpc('apply_order_command', { p_order_id: 'demo-1', p_op: 'set', p_quantity: 4, p_command_id: 'k1' })
    const again = await db.rpc('apply_order_command', { p_order_id: 'demo-1', p_op: 'set', p_quantity: 4, p_command_id: 'k1' })
    const other = await db.rpc('apply_order_command', { p_order_id: 'demo-1', p_op: 'set', p_quantity: 5, p_command_id: 'k1' })
    assert.deepEqual([again.status, other.status], ['replayed', 'conflict'])
  })
  it('Given delete, Then the order leaves the list; on a delivered order, Then not_open and nothing stored (R6, R8)', async () => {
    await db.rpc('apply_order_command', { p_order_id: 'demo-2', p_op: 'delete', p_quantity: null, p_command_id: 'k2' })
    assert.equal((await db.listOrders(today)).some((o) => o.id === 'demo-2'), false)
    await db.rpc('set_delivered', { p_id: 'demo-1', p_delivered: true })
    const r = await db.rpc('apply_order_command', { p_order_id: 'demo-1', p_op: 'cancel', p_quantity: null, p_command_id: 'k3' })
    assert.equal(r.status, 'not_open')
  })
  it('Given bad input, Then the RPC raises like Postgres 22023 (R12)', async () => {
    await assert.rejects(db.rpc('apply_order_command', { p_order_id: 'demo-1', p_op: 'add', p_quantity: 1, p_command_id: 'k4' }))
    await assert.rejects(db.rpc('apply_order_command', { p_order_id: 'demo-1', p_op: 'set', p_quantity: null, p_command_id: 'k5' }))
    await assert.rejects(db.rpc('apply_order_command', { p_order_id: 'demo-1', p_op: 'cancel', p_quantity: 2, p_command_id: 'k6' }))
  })
  it('Given a write, Then change listeners are told, like Realtime', async () => {
    let calls = 0
    const off = db.onOrdersChange(today, () => { calls++ })
    await db.rpc('set_delivered', { p_id: 'demo-1', p_delivered: true })
    await new Promise((r) => setTimeout(r, 0))
    off()
    assert.equal(calls, 1)
  })
})
