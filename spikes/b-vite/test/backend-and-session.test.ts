// specs/app-shell R1 (demo backend answers the same contracts) and specs/auth R1, R3.
import { beforeEach, describe, expect, it } from 'vitest'
import { openedFromEmailLink, stateFor } from '../src/auth/session.ts'
import type { Backend } from '../src/shared/backend/index.ts'
import { createDemoBackend } from '../src/shared/backend/demo.ts'
import { todayVN } from '../src/shared/date.ts'

interface Row { id: string; customer_name: string; delivered: boolean; delivered_at: string | null; order_lines: { quantity: number }[] }
interface Applied { status: string }

describe('session state (auth R1, R3)', () => {
  const staff = { app_metadata: { role: 'staff' } }
  it('Given no user, Then the sign-in form; a staff user, Then the orders; anyone else, Then no access', () => {
    expect(stateFor(null, false, false)).toBe('signedout')
    expect(stateFor(staff, false, false)).toBe('ok')
    expect(stateFor({ app_metadata: {} }, false, false)).toBe('denied')
  })
  it('Given the page came from an invite link, Then the password form comes first, and after saving the role decides', () => {
    expect(stateFor(staff, true, false)).toBe('setpassword')
    expect(stateFor(staff, true, true)).toBe('ok')
  })
  it('Given invite and recovery hashes, Then they are recognised; a date hash is not', () => {
    expect(openedFromEmailLink('#access_token=x&type=invite')).toBe(true)
    expect(openedFromEmailLink('#access_token=x&type=recovery')).toBe(true)
    expect(openedFromEmailLink('#/?date=2026-12-03')).toBe(false)
  })
})

describe('demo backend: same contracts as Supabase', () => {
  let db: Backend
  beforeEach(() => { localStorage.clear(); db = createDemoBackend() })
  const today = todayVN()
  const list = async () => (await db.listOrders(today)) as Row[]
  const find = async (id: string) => (await list()).find((x) => x.id === id)
  const total = (o?: Row) => o?.order_lines.reduce((n, l) => n + l.quantity, 0)
  const command = (p_order_id: string, p_op: string, p_quantity: number | null, p_command_id: string) =>
    db.rpc<Applied>('apply_order_command', { p_order_id, p_op, p_quantity, p_command_id })

  it('Given a fresh demo, Then today has the 4 coco sample orders in the Supabase row shape', async () => {
    const rows = await list()
    expect(rows.map((o) => o.customer_name)).toEqual(['Honey', 'Chị Lan', 'Anh Minh', 'Cô Hạnh'])
    expect(rows.every((o) => Array.isArray(o.order_lines))).toBe(true)
  })
  it('Given set_delivered, Then the order is delivered with a time, and undo clears it (S8, S9)', async () => {
    await db.rpc('set_delivered', { p_id: 'demo-1', p_delivered: true })
    let o = await find('demo-1')
    expect(o?.delivered).toBe(true)
    expect(o?.delivered_at).toBeTruthy()
    await db.rpc('set_delivered', { p_id: 'demo-1', p_delivered: false })
    o = await find('demo-1')
    expect([o?.delivered, o?.delivered_at]).toEqual([false, null])
  })
  it('Given total 8, When set 6, Then a staff =6 line with delta −2 (R1, R2)', async () => {
    const r = await command('demo-3', 'set', 6, 'k1')
    expect(r).toMatchObject({ status: 'created', order: { quantity: 6 }, line: { quantity: -2, source: 'staff' } })
    expect(total(await find('demo-3'))).toBe(6)
  })
  it('Given the same command again, Then replayed; the same id with other content, Then conflict (R10)', async () => {
    await command('demo-1', 'set', 4, 'k1')
    const again = await command('demo-1', 'set', 4, 'k1')
    const other = await command('demo-1', 'set', 5, 'k1')
    expect([again.status, other.status]).toEqual(['replayed', 'conflict'])
  })
  it('Given delete, Then the order leaves the list; on a delivered order, Then not_open and nothing stored (R6, R8)', async () => {
    await command('demo-2', 'delete', null, 'k2')
    expect((await list()).some((o) => o.id === 'demo-2')).toBe(false)
    await db.rpc('set_delivered', { p_id: 'demo-1', p_delivered: true })
    expect((await command('demo-1', 'cancel', null, 'k3')).status).toBe('not_open')
  })
  it('Given bad input, Then the RPC raises like Postgres 22023 (R12)', async () => {
    await expect(command('demo-1', 'add', 1, 'k4')).rejects.toThrow()
    await expect(command('demo-1', 'set', null, 'k5')).rejects.toThrow()
    await expect(command('demo-1', 'cancel', 2, 'k6')).rejects.toThrow()
  })
  it('Given a write, Then change listeners are told, like Realtime', async () => {
    let calls = 0
    const off = db.onOrdersChange(today, () => { calls++ })
    await db.rpc('set_delivered', { p_id: 'demo-1', p_delivered: true })
    await new Promise((r) => setTimeout(r, 0))
    off()
    expect(calls).toBe(1)
  })
})
