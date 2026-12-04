// docs/specs/row-commands. Ported from coco lib/rowCommands.test.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { translate, type MessageKey } from '../src/shared/i18n/index.ts'
import {
  actionsFor, BUTTON_PX, canSave, clampQuantity, CONFIRM_MS, createConfirm, createSwipe, DONE_VISIBLE_MS, LOCK_PX,
  MAX_RESULTS, OPEN_PX, outcome, rowResultText, SEND_TRIES, visibleResults, type ApplyResult, type ApplyStatus, type RowResult,
} from '../src/row-commands/domain/row-commands.ts'
import { createRowTracker, type RowCommand } from '../src/row-commands/row-tracker.ts'

const order = (p = {}) => ({ id: 'o1', customer_name: 'Mút Xốp Năm Phương', quantity: 7, delivered: false, ...p })
const say = (k: MessageKey, p?: Record<string, string | number>) => translate('vi', k, p)

describe('tray actions (R1.6, R1.7)', () => {
  it('Given an open order, Then the tray offers Sửa, Huỷ and Xoá; order-notes can add Ghi chú in front', () => {
    expect(actionsFor(order())).toEqual(['set', 'cancel', 'delete'])
    expect(actionsFor(order(), ['note'])).toEqual(['note', 'set', 'cancel', 'delete'])
  })
  it('Given a cancelled order, Then Huỷ is hidden, so it cannot be cancelled twice (R1.7)', () => {
    expect(actionsFor(order({ quantity: 0 }))).toEqual(['set', 'delete'])
  })
  it('Given a delivered order, Then the row offers nothing and does not slide (R1.6)', () => {
    expect(actionsFor(order({ delivered: true }))).toEqual([])
  })
})

// Tuning values come from the constants 2.design.md names, so retuning one never renames a test.
describe('slide to reveal (R1.1–R1.3)', () => {
  const trayPx = 3 * BUTTON_PX // Sửa, Huỷ, Xoá
  /** Drag a closed row straight left by `px`. */
  const dragLeft = (px: number) => {
    const s = createSwipe(trayPx)
    s.start(300, 100)
    return { s, moved: s.move(300 - px, 100) }
  }

  it('Given a drag left that reaches the Open_Threshold, When released, Then the tray stays open (R1.1)', () => {
    const { s, moved } = dragLeft(OPEN_PX)
    expect(moved).toEqual({ axis: 'x', offset: -OPEN_PX })
    expect(s.end()).toBe(true)
  })
  it('Given a drag left that stops just short of the Open_Threshold, When released, Then the tray snaps shut (R1.2)', () => {
    const { s, moved } = dragLeft(OPEN_PX - 1)
    expect(moved.axis).toBe('x')
    expect(s.end()).toBe(false)
  })
  it('Given a mostly vertical drag, Then the axis locks to y, so the list scrolls and no tray opens (R1.3)', () => {
    const s = createSwipe(trayPx)
    s.start(300, 100)
    expect(s.move(292, 140).axis).toBe('y')
    expect(s.move(200, 140).offset).toBe(0)
    expect(s.end()).toBe(false)
  })
  it('Given movement just short of the direction lock, Then no direction is chosen yet (a tap is still a tap)', () => {
    const s = createSwipe(trayPx)
    s.start(300, 100)
    expect(s.move(300 - (LOCK_PX - 1), 100).axis).toBe('none')
    expect(s.move(300 - LOCK_PX, 100).axis).toBe('x')
  })
  it('Given a long drag, Then the row never moves further than the tray width or to the right', () => {
    const s = createSwipe(2 * BUTTON_PX)
    s.start(300, 100)
    expect(s.move(0, 100).offset).toBe(-2 * BUTTON_PX)
    expect(s.move(400, 100).offset).toBe(0)
  })
  it('Given an open tray, When the chef slides right, Then it closes', () => {
    const s = createSwipe(trayPx, true)
    s.start(100, 100)
    expect(s.move(400, 100).offset).toBe(0)
    expect(s.end()).toBe(false)
  })
})

describe('confirmation (R3)', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('Given Huỷ is tapped once, Then it is armed; tapped again, Then it is confirmed', () => {
    const c = createConfirm(() => {})
    expect(c.tap('o1:cancel')).toBe('armed')
    expect(c.tap('o1:cancel')).toBe('confirmed')
    expect(c.armed).toBe(null)
  })
  it('Given Xoá is armed, When the second tap comes just before the Confirm_Window ends, Then it is confirmed (R3.2)', () => {
    const c = createConfirm(() => {})
    c.tap('o1:delete')
    vi.advanceTimersByTime(CONFIRM_MS - 1)
    expect(c.tap('o1:delete')).toBe('confirmed')
  })
  it('Given Xoá is armed and the Confirm_Window ends, Then it reverts, so a late tap only arms it again (R3.3)', () => {
    const seen: (string | null)[] = []
    const c = createConfirm((a) => seen.push(a))
    c.tap('o1:delete')
    vi.advanceTimersByTime(CONFIRM_MS)
    expect(c.armed).toBe(null)
    expect(c.tap('o1:delete')).toBe('armed')
    expect(seen).toEqual(['o1:delete', null, 'o1:delete'])
  })
  it('Given Huỷ is armed, When Xoá is tapped, Then Xoá is armed instead and nothing is confirmed', () => {
    const c = createConfirm(() => {})
    c.tap('o1:cancel')
    expect(c.tap('o1:delete')).toBe('armed')
    expect(c.armed).toBe('o1:delete')
  })
  it('Given an armed button, When anything else is touched, Then it disarms', () => {
    const c = createConfirm(() => {})
    c.tap('o1:delete')
    c.reset()
    expect(c.tap('o1:delete')).toBe('armed')
  })
})

describe('Sửa stepper (R2.2, R2.5)', () => {
  it('Given any input, Then the number stays within 0–999 and is whole', () => {
    expect([clampQuantity(-1), clampQuantity(4.7), clampQuantity(1200), clampQuantity(Number('abc'))]).toEqual([0, 4, 999, 0])
  })
  it('Given the number equals the current total, Then Save is disabled', () => {
    expect([canSave(7, 7), canSave(4, 7), canSave(0, 7)]).toEqual([false, true, true])
  })
})

describe('outcome and result text (R5)', () => {
  const res = (p: Partial<RowResult>): RowResult =>
    ({ id: 'c1', orderId: 'o1', name: 'Lê Hương', op: 'set', state: 'done', at: '2026-11-30T02:00:00Z', ...p })
  const ar = (status: ApplyStatus, total = 4, delta = -3): ApplyResult => ({ status, order: { id: 'o1', quantity: total }, line: { quantity: delta } })

  it('Given created or replayed, Then it is done with the new total and delta (R5.2)', () => {
    expect(outcome(ar('created'))).toEqual({ state: 'done', total: 4, delta: -3 })
    expect(outcome(ar('replayed'))).toEqual({ state: 'done', total: 4, delta: -3 })
  })
  it('Given not_open, no_open_order or conflict, Then the matching failure (R5.4, R5.5)', () => {
    expect([outcome(ar('not_open')).error, outcome(ar('no_open_order')).error, outcome(ar('conflict')).error])
      .toEqual(['not_open', 'not_open', 'conflict'])
  })
  it('Given a set from 7 to 4, Then the bar says "Lê Hương = 4 suất" and "từ 7"', () => {
    expect(rowResultText(res({ total: 4, delta: -3 }), say)).toEqual({ title: 'Lê Hương = 4 suất', detail: 'từ 7' })
  })
  it('Given cancel, delete and failures, Then the bar names the order or the reason', () => {
    expect(rowResultText(res({ op: 'cancel' }), say).title).toBe('Đã huỷ đơn Lê Hương')
    expect(rowResultText(res({ op: 'delete' }), say).title).toBe('Đã xoá đơn Lê Hương')
    expect(rowResultText(res({ state: 'failed', error: 'not_open' }), say).title).toBe('Đơn đã giao hoặc đã xoá')
    expect(rowResultText(res({ state: 'failed', error: 'network' }), say).title).toBe('Không gửi được, thử lại')
  })
  it('Given successes just inside and just past the Success_Time, Then only the one inside still shows (R5.3)', () => {
    const now = 100_000
    const list = [res({ id: 'inside', doneAt: now - DONE_VISIBLE_MS + 1 }), res({ id: 'past', doneAt: now - DONE_VISIBLE_MS })]
    expect(visibleResults(list, now).map((r) => r.id)).toEqual(['inside'])
  })
  it('Given an old failure, Then it stays until dismissed (R5.7)', () => {
    const now = 100_000
    const failed = res({ id: 'f', state: 'failed', error: 'network', at: new Date(now - 10 * DONE_VISIBLE_MS).toISOString() })
    expect(visibleResults([failed], now).map((r) => r.id)).toEqual(['f'])
  })
  it('Given one entry more than the Result_Limit, Then only the newest Result_Limit entries show, newest first (R5.8)', () => {
    const now = 100_000
    const list = Array.from({ length: MAX_RESULTS + 1 }, (_, i) => res({ id: `r${i}`, state: 'failed', error: 'network' }))
    expect(visibleResults(list, now).map((r) => r.id)).toEqual(list.slice(0, MAX_RESULTS).map((r) => r.id))
  })
  it('Given a faded success ahead of more live entries than the Result_Limit, Then it gives up its place to failures, sends and live successes (R5.3, R5.8)', () => {
    const now = 100_000
    const kinds: Partial<RowResult>[] = [{ state: 'failed', error: 'network' }, { state: 'sending' }, { doneAt: now - 1 }]
    const live = Array.from({ length: MAX_RESULTS + 1 }, (_, i) => res({ id: `live${i}`, ...kinds[i % kinds.length] }))
    const list = [res({ id: 'faded', doneAt: now - DONE_VISIBLE_MS }), ...live]
    expect(visibleResults(list, now).map((r) => r.id)).toEqual(live.slice(0, MAX_RESULTS).map((r) => r.id))
  })
})

describe('row tracker (R4)', () => {
  const ok: ApplyResult = { status: 'created', order: { id: 'o1', quantity: 0 }, line: { quantity: -7 } }
  let n = 0
  const opts = () => ({ newId: () => `k${++n}`, backoffMs: 0, sleep: async () => {} }) // tries: the SEND_TRIES default
  beforeEach(() => { n = 0 })

  it('Given Huỷ is confirmed twice quickly, Then one call is sent and the second is ignored (R4.3)', async () => {
    const apply = vi.fn(async (_c: RowCommand) => ok)
    const t = createRowTracker(apply, () => {}, opts())
    const [a, b] = await Promise.all([t.apply(order(), 'cancel'), t.apply(order(), 'cancel')])
    expect(apply).toHaveBeenCalledTimes(1)
    expect(a?.state).toBe('done')
    expect(b).toBe(null)
  })
  it('Given the first response is lost, When it retries, Then it reuses the same command_id (R4.2)', async () => {
    let calls = 0
    const apply = vi.fn(async (_c: RowCommand): Promise<ApplyResult> => {
      if (++calls === 1) throw new Error('timeout')
      return { ...ok, status: 'replayed' }
    })
    const t = createRowTracker(apply, () => {}, opts())
    const r = await t.apply(order(), 'cancel')
    expect(apply.mock.calls.map(([c]) => c.commandId)).toEqual(['k1', 'k1'])
    expect(r?.state).toBe('done')
  })
  it('Given the network keeps failing, Then every attempt reuses one command_id, the result says "try again" and the row is free again (R4.2, R5.6)', async () => {
    const apply = vi.fn(async (_c: RowCommand): Promise<ApplyResult> => { throw new Error('offline') })
    const t = createRowTracker(apply, () => {}, opts())
    const r = await t.apply(order(), 'set', 4)
    expect(apply).toHaveBeenCalledTimes(SEND_TRIES)
    expect(new Set(apply.mock.calls.map(([c]) => c.commandId))).toEqual(new Set(['k1']))
    expect(r).toMatchObject({ state: 'failed', error: 'network' })
    expect(t.isBusy('o1')).toBe(false)
  })
  it('Given a command in flight, Then the order is busy until it ends', async () => {
    let resolve = (_r: ApplyResult) => {}
    const apply = vi.fn((_c: RowCommand) => new Promise<ApplyResult>((r) => { resolve = r }))
    const t = createRowTracker(apply, () => {}, opts())
    const p = t.apply(order(), 'set', 4)
    expect(t.isBusy('o1')).toBe(true)
    expect(t.list[0].state).toBe('sending')
    resolve(ok)
    await p
    expect(t.isBusy('o1')).toBe(false)
  })
})
