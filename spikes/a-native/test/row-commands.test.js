// docs/specs/row-commands. Ported from coco lib/rowCommands.test.ts.
import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it, mock } from 'node:test'
import { translate } from '../src/shared/i18n/index.js'
import {
  actionsFor, BUTTON_PX, canSave, clampQuantity, CONFIRM_MS, createConfirm, createSwipe, DONE_VISIBLE_MS, LOCK_PX,
  MAX_RESULTS, OPEN_PX, outcome, rowResultText, SEND_TRIES, visibleResults,
} from '../src/row-commands/domain/row-commands.js'
import { createRowTracker } from '../src/row-commands/row-tracker.js'

const order = (p = {}) => ({ id: 'o1', customer_name: 'Mút Xốp Năm Phương', quantity: 7, delivered: false, ...p })
const say = (k, p) => translate('vi', k, p)

describe('tray actions (R1.6, R1.7)', () => {
  it('Given an open order, Then the tray offers Sửa, Huỷ and Xoá; order-notes can add Ghi chú in front', () => {
    assert.deepEqual(actionsFor(order()), ['set', 'cancel', 'delete'])
    assert.deepEqual(actionsFor(order(), ['note']), ['note', 'set', 'cancel', 'delete'])
  })
  it('Given a cancelled order, Then Huỷ is hidden, so it cannot be cancelled twice (R1.7)', () => {
    assert.deepEqual(actionsFor(order({ quantity: 0 })), ['set', 'delete'])
  })
  it('Given a delivered order, Then the row offers nothing and does not slide (R1.6)', () => {
    assert.deepEqual(actionsFor(order({ delivered: true })), [])
  })
})

// Tuning values come from the constants 2.design.md names, so retuning one never renames a test.
describe('slide to reveal (R1.1–R1.3)', () => {
  const trayPx = 3 * BUTTON_PX // Sửa, Huỷ, Xoá
  /** Drag a closed row straight left by `px`. */
  const dragLeft = (/** @type {number} */ px) => {
    const s = createSwipe(trayPx)
    s.start(300, 100)
    return { s, moved: s.move(300 - px, 100) }
  }

  it('Given a drag left that reaches the Open_Threshold, When released, Then the tray stays open (R1.1)', () => {
    const { s, moved } = dragLeft(OPEN_PX)
    assert.deepEqual(moved, { axis: 'x', offset: -OPEN_PX })
    assert.equal(s.end(), true)
  })
  it('Given a drag left that stops just short of the Open_Threshold, When released, Then the tray snaps shut (R1.2)', () => {
    const { s, moved } = dragLeft(OPEN_PX - 1)
    assert.equal(moved.axis, 'x')
    assert.equal(s.end(), false)
  })
  it('Given a mostly vertical drag, Then the axis locks to y, so the list scrolls and no tray opens (R1.3)', () => {
    const s = createSwipe(trayPx)
    s.start(300, 100)
    assert.equal(s.move(292, 140).axis, 'y')
    assert.equal(s.move(200, 140).offset, 0)
    assert.equal(s.end(), false)
  })
  it('Given movement just short of the direction lock, Then no direction is chosen yet (a tap is still a tap)', () => {
    const s = createSwipe(trayPx)
    s.start(300, 100)
    assert.equal(s.move(300 - (LOCK_PX - 1), 100).axis, 'none')
    assert.equal(s.move(300 - LOCK_PX, 100).axis, 'x')
  })
  it('Given a long drag, Then the row never moves further than the tray width or to the right', () => {
    const s = createSwipe(2 * BUTTON_PX)
    s.start(300, 100)
    assert.equal(s.move(0, 100).offset, -2 * BUTTON_PX)
    assert.equal(s.move(400, 100).offset, 0)
  })
  it('Given an open tray, When the chef slides right, Then it closes', () => {
    const s = createSwipe(trayPx, true)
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
  it('Given Xoá is armed, When the second tap comes just before the Confirm_Window ends, Then it is confirmed (R3.2)', () => {
    const c = createConfirm(() => {})
    c.tap('o1:delete')
    mock.timers.tick(CONFIRM_MS - 1)
    assert.equal(c.tap('o1:delete'), 'confirmed')
  })
  it('Given Xoá is armed and the Confirm_Window ends, Then it reverts, so a late tap only arms it again (R3.3)', () => {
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

describe('Sửa stepper (R2.2, R2.5)', () => {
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

  it('Given created or replayed, Then it is done with the new total and delta (R5.2)', () => {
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
  it('Given successes just inside and just past the Success_Time, Then only the one inside still shows (R5.3)', () => {
    const now = 100_000
    const list = [res({ id: 'inside', doneAt: now - DONE_VISIBLE_MS + 1 }), res({ id: 'past', doneAt: now - DONE_VISIBLE_MS })]
    assert.deepEqual(visibleResults(list, now).map((r) => r.id), ['inside'])
  })
  it('Given an old failure, Then it stays until dismissed (R5.7)', () => {
    const now = 100_000
    const failed = res({ id: 'f', state: 'failed', error: 'network', at: new Date(now - 10 * DONE_VISIBLE_MS).toISOString() })
    assert.deepEqual(visibleResults([failed], now).map((r) => r.id), ['f'])
  })
  it('Given one entry more than the Result_Limit, Then only the newest Result_Limit entries show, newest first (R5.8)', () => {
    const now = 100_000
    const list = Array.from({ length: MAX_RESULTS + 1 }, (_, i) => res({ id: `r${i}`, state: 'failed', error: 'network' }))
    assert.deepEqual(visibleResults(list, now).map((r) => r.id), list.slice(0, MAX_RESULTS).map((r) => r.id))
  })
  it('Given a faded success ahead of more live entries than the Result_Limit, Then it gives up its place to failures, sends and live successes (R5.3, R5.8)', () => {
    const now = 100_000
    const kinds = [{ state: 'failed', error: 'network' }, { state: 'sending' }, { doneAt: now - 1 }]
    const live = Array.from({ length: MAX_RESULTS + 1 }, (_, i) => res({ id: `live${i}`, ...kinds[i % kinds.length] }))
    const list = [res({ id: 'faded', doneAt: now - DONE_VISIBLE_MS }), ...live]
    assert.deepEqual(visibleResults(list, now).map((r) => r.id), live.slice(0, MAX_RESULTS).map((r) => r.id))
  })
})

describe('row tracker (R4)', () => {
  const ok = { status: 'created', order: { id: 'o1', quantity: 0 }, line: { quantity: -7 } }
  let n = 0
  const opts = () => ({ newId: () => `k${++n}`, backoffMs: 0, sleep: async () => {} }) // tries: the SEND_TRIES default
  beforeEach(() => { n = 0 })

  it('Given Huỷ is confirmed twice quickly, Then one call is sent and the second is ignored (R4.3)', async () => {
    const apply = mock.fn(async () => ok)
    const t = createRowTracker(apply, () => {}, opts())
    const [a, b] = await Promise.all([t.apply(order(), 'cancel'), t.apply(order(), 'cancel')])
    assert.equal(apply.mock.callCount(), 1)
    assert.equal(a?.state, 'done')
    assert.equal(b, null)
  })
  it('Given the first response is lost, When it retries, Then it reuses the same command_id (R4.2)', async () => {
    let calls = 0
    const apply = mock.fn(async () => { if (++calls === 1) throw new Error('timeout'); return { ...ok, status: 'replayed' } })
    const t = createRowTracker(apply, () => {}, opts())
    const r = await t.apply(order(), 'cancel')
    assert.deepEqual(apply.mock.calls.map((c) => c.arguments[0].commandId), ['k1', 'k1'])
    assert.equal(r?.state, 'done')
  })
  it('Given the network keeps failing, Then every attempt reuses one command_id, the result says "try again" and the row is free again (R4.2, R5.6)', async () => {
    const apply = mock.fn(async () => { throw new Error('offline') })
    const t = createRowTracker(apply, () => {}, opts())
    const r = await t.apply(order(), 'set', 4)
    assert.equal(apply.mock.callCount(), SEND_TRIES)
    assert.deepEqual(new Set(apply.mock.calls.map((c) => c.arguments[0].commandId)), new Set(['k1']))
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
