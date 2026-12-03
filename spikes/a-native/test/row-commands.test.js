// specs/row-commands. Ported from coco lib/rowCommands.test.ts.
import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it, mock } from 'node:test'
import { translate } from '../src/shared/i18n/index.js'
import {
  actionsFor, canSave, clampQuantity, CONFIRM_MS, createConfirm, createSwipe, DONE_VISIBLE_MS, outcome, rowResultText,
  visibleResults,
} from '../src/row-commands/domain/row-commands.js'
import { createRowTracker } from '../src/row-commands/row-tracker.js'

const order = (p = {}) => ({ id: 'o1', customer_name: 'Mút Xốp Năm Phương', quantity: 7, delivered: false, ...p })
const say = (k, p) => translate('vi', k, p)

describe('tray actions (R1.6, R1.7)', () => {
  it('Given an open order, Then the tray offers Sửa, Huỷ and Xoá; order-notes can add Ghi chú in front', () => {
    assert.deepEqual(actionsFor(order()), ['set', 'cancel', 'delete'])
    assert.deepEqual(actionsFor(order(), ['note']), ['note', 'set', 'cancel', 'delete'])
  })
  it('Given a cancelled order, Then Huỷ is hidden, so it cannot be cancelled twice (R7)', () => {
    assert.deepEqual(actionsFor(order({ quantity: 0 })), ['set', 'delete'])
  })
  it('Given a delivered order, Then the row offers nothing and does not slide (R8)', () => {
    assert.deepEqual(actionsFor(order({ delivered: true })), [])
  })
})

describe('slide to reveal (R1.1–R1.3, R14)', () => {
  it('Given a drag 60 px left, When released, Then the tray stays open', () => {
    const s = createSwipe(216)
    s.start(300, 100)
    assert.deepEqual(s.move(240, 102), { axis: 'x', offset: -60 })
    assert.equal(s.end(), true)
  })
  it('Given a mostly vertical drag, Then the axis locks to y, so the list scrolls and no tray opens', () => {
    const s = createSwipe(216)
    s.start(300, 100)
    assert.equal(s.move(292, 140).axis, 'y')
    assert.equal(s.move(200, 140).offset, 0)
    assert.equal(s.end(), false)
  })
  it('Given less than 10 px of movement, Then no direction is chosen yet (a tap is still a tap)', () => {
    const s = createSwipe(216)
    s.start(300, 100)
    assert.equal(s.move(294, 104).axis, 'none')
  })
  it('Given a short drag under 40 px, When released, Then the tray snaps shut', () => {
    const s = createSwipe(216)
    s.start(300, 100)
    s.move(270, 100)
    assert.equal(s.end(), false)
  })
  it('Given a long drag, Then the row never moves further than the tray width or to the right', () => {
    const s = createSwipe(144)
    s.start(300, 100)
    assert.equal(s.move(0, 100).offset, -144)
    assert.equal(s.move(400, 100).offset, 0)
  })
  it('Given an open tray, When the chef slides right, Then it closes', () => {
    const s = createSwipe(216, true)
    s.start(100, 100)
    assert.equal(s.move(400, 100).offset, 0)
    assert.equal(s.end(), false)
  })
})

describe('confirmation (R3)', () => {
  beforeEach(() => mock.timers.enable({ apis: ['setTimeout'] }))
  afterEach(() => mock.timers.reset())

  it('Given Huỷ is tapped once, Then it is armed; tapped again, Then it is confirmed', () => {
    const c = createConfirm(() => {})
    assert.equal(c.tap('o1:cancel'), 'armed')
    assert.equal(c.tap('o1:cancel'), 'confirmed')
    assert.equal(c.armed, null)
  })
  it('Given Xoá is armed and 3 s pass, Then it reverts, so a late tap only arms it again', () => {
    const seen = []
    const c = createConfirm((a) => seen.push(a))
    c.tap('o1:delete')
    mock.timers.tick(CONFIRM_MS)
    assert.equal(c.armed, null)
    assert.equal(c.tap('o1:delete'), 'armed')
    assert.deepEqual(seen, ['o1:delete', null, 'o1:delete'])
  })
  it('Given Huỷ is armed, When Xoá is tapped, Then Xoá is armed instead and nothing is confirmed', () => {
    const c = createConfirm(() => {})
    c.tap('o1:cancel')
    assert.equal(c.tap('o1:delete'), 'armed')
    assert.equal(c.armed, 'o1:delete')
  })
  it('Given an armed button, When anything else is touched, Then it disarms', () => {
    const c = createConfirm(() => {})
    c.tap('o1:delete')
    c.reset()
    assert.equal(c.tap('o1:delete'), 'armed')
  })
})

describe('Sửa stepper (R2.2, R2.4)', () => {
  it('Given any input, Then the number stays within 0–999 and is whole', () => {
    assert.deepEqual([clampQuantity(-1), clampQuantity(4.7), clampQuantity(1200), clampQuantity(Number('abc'))], [0, 4, 999, 0])
  })
  it('Given the number equals the current total, Then Save is disabled', () => {
    assert.deepEqual([canSave(7, 7), canSave(4, 7), canSave(0, 7)], [false, true, true])
  })
})

describe('outcome and result text (R5)', () => {
  const res = (p) => ({ id: 'c1', orderId: 'o1', name: 'Lê Hương', op: 'set', state: 'done', at: '2026-11-30T02:00:00Z', ...p })
  const ar = (status, total = 4, delta = -3) => ({ status, order: { id: 'o1', quantity: total }, line: { quantity: delta } })

  it('Given created or replayed, Then it is done with the new total and delta (R10)', () => {
    assert.deepEqual(outcome(ar('created')), { state: 'done', total: 4, delta: -3 })
    assert.deepEqual(outcome(ar('replayed')), { state: 'done', total: 4, delta: -3 })
  })
  it('Given not_open, no_open_order or conflict, Then the matching failure (R5.4, R5.5)', () => {
    assert.deepEqual([outcome(ar('not_open')).error, outcome(ar('no_open_order')).error, outcome(ar('conflict')).error],
      ['not_open', 'not_open', 'conflict'])
  })
  it('Given a set from 7 to 4, Then the bar says "Lê Hương = 4 suất" and "từ 7"', () => {
    assert.deepEqual(rowResultText(res({ total: 4, delta: -3 }), say), { title: 'Lê Hương = 4 suất', detail: 'từ 7' })
  })
  it('Given cancel, delete and failures, Then the bar names the order or the reason', () => {
    assert.equal(rowResultText(res({ op: 'cancel' }), say).title, 'Đã huỷ đơn Lê Hương')
    assert.equal(rowResultText(res({ op: 'delete' }), say).title, 'Đã xoá đơn Lê Hương')
    assert.equal(rowResultText(res({ state: 'failed', error: 'not_open' }), say).title, 'Đơn đã giao hoặc đã xoá')
    assert.equal(rowResultText(res({ state: 'failed', error: 'network' }), say).title, 'Không gửi được, thử lại')
  })
  it('Given a done result older than 5 s, Then it fades, but a failure stays; at most 2 show (R5.3, R5.7, R5.8)', () => {
    const now = 100_000
    const list = [res({ id: 'a', doneAt: now - DONE_VISIBLE_MS }), res({ id: 'b', state: 'failed', error: 'network' }),
      res({ id: 'c', doneAt: now - 1000 }), res({ id: 'd', state: 'sending' })]
    assert.deepEqual(visibleResults(list, now).map((r) => r.id), ['b', 'c'])
  })
})

describe('row tracker (R4)', () => {
  const ok = { status: 'created', order: { id: 'o1', quantity: 0 }, line: { quantity: -7 } }
  let n = 0
  const opts = () => ({ newId: () => `k${++n}`, tries: 3, backoffMs: 0, sleep: async () => {} })
  beforeEach(() => { n = 0 })

  it('Given Huỷ is confirmed twice quickly, Then one call is sent and the second is ignored (R15)', async () => {
    const apply = mock.fn(async () => ok)
    const t = createRowTracker(apply, () => {}, opts())
    const [a, b] = await Promise.all([t.apply(order(), 'cancel'), t.apply(order(), 'cancel')])
    assert.equal(apply.mock.callCount(), 1)
    assert.equal(a?.state, 'done')
    assert.equal(b, null)
  })
  it('Given the first response is lost, When it retries, Then it reuses the same command_id (R10)', async () => {
    let calls = 0
    const apply = mock.fn(async () => { if (++calls === 1) throw new Error('timeout'); return { ...ok, status: 'replayed' } })
    const t = createRowTracker(apply, () => {}, opts())
    const r = await t.apply(order(), 'cancel')
    assert.deepEqual(apply.mock.calls.map((c) => c.arguments[0].commandId), ['k1', 'k1'])
    assert.equal(r?.state, 'done')
  })
  it('Given the network keeps failing, Then the result shows "try again" and the row is free again', async () => {
    const apply = mock.fn(async () => { throw new Error('offline') })
    const t = createRowTracker(apply, () => {}, opts())
    const r = await t.apply(order(), 'set', 4)
    assert.partialDeepStrictEqual(r, { state: 'failed', error: 'network' })
    assert.equal(t.isBusy('o1'), false)
  })
  it('Given a command in flight, Then the order is busy until it ends', async () => {
    let resolve = (_r) => {}
    const apply = mock.fn(() => new Promise((r) => { resolve = r }))
    const t = createRowTracker(apply, () => {}, opts())
    const p = t.apply(order(), 'set', 4)
    assert.equal(t.isBusy('o1'), true)
    assert.equal(t.list[0].state, 'sending')
    resolve(ok)
    await p
    assert.equal(t.isBusy('o1'), false)
  })
})
