// docs/specs/forecast: the Estimate, the advice, the chart's lines and the review (domain), and the store's timing,
// storage, Toasts and errors with a fake DayPort, Backend and clock.
import { beforeEach, describe, expect, it } from 'vitest'
import {
  advise, clampPrepared, COOK_MORE_DEADLINE, CHART_WINDOW, estimate, lateAfter, MAX_PREPARED, minuteOfDay, pastSameDays,
  review, series, status, valueAt,
} from '../src/forecast/domain/forecast.ts'

globalThis.window = new EventTarget() as unknown as Window & typeof globalThis // emit() dispatches on window
const { ForecastStore, PREPARED_KEEP_DAYS } = await import('../src/forecast/store.ts')
/** every Toast sent, in order */
const sent: string[] = []
window.addEventListener('bpb:toast', (e) => sent.push((e as CustomEvent).detail.key))

const at = (day: string, hm: string) => `${day}T${hm}:00+07:00`
const ln = (day: string, hm: string, quantity: number) => ({ quantity, placed_at: at(day, hm) })
const H = (h: number, m = 0) => h * 60 + m

/** A past day with `before` portions placed at 08:00 and `late` placed at 10:00. */
const pastDay = (date: string, before: number, late: number) =>
  ({ date, lines: [ln(date, '08:00', before), ...(late ? [ln(date, '10:00', late)] : [])] })

describe('the Estimate: main scenario', () => {
  it('Given Ordered_So_Far 20 and Late_Portions 8, 10 and 12, Then the Estimate is 30 (R1.3)', () => {
    const h = [pastDay('2026-11-30', 30, 8), pastDay('2026-11-23', 30, 10), pastDay('2026-11-16', 30, 12)]
    expect(estimate(20, h, H(9))).toEqual({ value: 30, basis: 3 })
  })
  it('Given today, Then the Past_Same_Days are the same weekday in each of the 4 weeks before', () =>
    expect(pastSameDays('2026-12-07')).toEqual(['2026-11-30', '2026-11-23', '2026-11-16', '2026-11-09']))
  it('Given Lines at 08:59, 09:00 and 09:01 and a pre-order the evening before, When it is 09:00, Then only 09:01 is late (R1.3)', () => {
    const d = '2026-11-30'
    const day = { date: d, lines: [ln('2026-11-29', '20:00', 4), ln(d, '08:59', 1), ln(d, '09:00', 2), ln(d, '09:01', 3)] }
    expect(lateAfter(day, H(9))).toBe(3)
  })
  it('Given 09:30 in Vietnam, Then the Time_Of_Day is 570 minutes, whatever the phone\'s time zone', () =>
    expect(minuteOfDay(new Date('2026-12-07T02:30:00Z'))).toBe(570))
})

describe('the Estimate: edge cases', () => {
  it('Given a past weekday with no Line, Then it is skipped as a closed day (R1.5 glossary)', () => {
    const h = [pastDay('2026-11-30', 30, 10), { date: '2026-11-23', lines: [] }, pastDay('2026-11-16', 30, 20)]
    expect(estimate(20, h, H(9))).toEqual({ value: 35, basis: 2 })
  })
  it('Given fewer Past_Same_Days than Min_History, Then there is no Estimate (R1.5)', () =>
    expect(estimate(20, [pastDay('2026-11-30', 30, 10)], H(9))).toEqual({ value: null, basis: 1 }))
  it('Given a reduce and a cancel after the time, Then they count as negative, and the Estimate is never below 0 (R1.6)', () => {
    const d = (date: string) => ({ date, lines: [ln(date, '08:00', 10), ln(date, '10:00', -4), ln(date, '11:00', -6)] })
    expect(lateAfter(d('2026-11-30'), H(9))).toBe(-10)
    expect(estimate(3, [d('2026-11-30'), d('2026-11-23')], H(9)).value).toBe(0)
  })
})

describe('the advice (R3.1, R4)', () => {
  it('Given Estimate − prepared of +6, +5, −5 and −6, Then short, ok, ok, spare (Tolerance 5)', () =>
    expect([56, 55, 45, 44].map((e) => status(e, 50))).toEqual(['short', 'ok', 'ok', 'spare']))
  it('Given short at 09:29 and at 09:30, Then cook more, then warn customers (R4.1, R4.2)', () => {
    expect(advise(40, 70, 50, COOK_MORE_DEADLINE - 1)?.key).toBe('forecast.shortCook')
    expect(advise(40, 70, 50, COOK_MORE_DEADLINE)?.key).toBe('forecast.shortWarn')
  })
  it('Given spare and on track, Then advertise, and the prepared portions match (R4.3, R4.4)', () => {
    expect(advise(22, 32, 50, H(10))).toEqual({ key: 'forecast.spare', status: 'spare', n: 18, allOrdered: false })
    expect(advise(31, 52, 50, H(10))?.key).toBe('forecast.onTrack')
  })
  it('Given more ordered than prepared, Then allOrdered is set beside the status advice, even when it says spare (R4.5)', () => {
    expect(advise(60, 90, 50, H(9))).toEqual({ key: 'forecast.shortCook', status: 'short', n: 40, allOrdered: true })
    expect(advise(60, 40, 50, H(9))?.allOrdered).toBe(true)
  })
  it('Given no Prepared_Portions, Then no advice (R3.1)', () => expect(advise(20, 30, null, H(9))).toBe(null))
  it('Given −1, 1000 and 12.4, Then 0, 999 and 12 (R3.3)', () =>
    expect([-1, 1000, 12.4].map(clampPrepared)).toEqual([0, MAX_PREPARED, 12]))
})

describe('the chart (R7)', () => {
  const today = '2026-12-07'
  const h = [pastDay('2026-11-30', 30, 10), pastDay('2026-11-23', 30, 20)]
  const day = { date: today, lines: [ln(today, '07:00', 12), ln(today, '08:30', 8)] }

  it('Given 09:00, Then today\'s line runs from 06:00 to now and ends at Ordered_So_Far (R7.2)', () => {
    const s = series(day, h, H(9), 20, 35)
    expect(s.actual[0]).toEqual([CHART_WINDOW.from, 0])
    expect(s.actual.at(-1)).toEqual([H(9), 20])
    expect(valueAt(s.actual, H(7, 30))).toEqual(12)
  })
  it('Given 09:00, Then the forecast starts at Ordered_So_Far, grows as the past days did, and ends at the Estimate (R7.3)', () => {
    const s = series(day, h, H(9), 20, 35)
    expect(s.forecast[0]).toEqual([H(9), 20])
    expect(valueAt(s.forecast, H(10))).toBe(35) // both past days' late Lines came at 10:00
    expect(s.forecast.at(-1)).toEqual([CHART_WINDOW.to, 35])
  })
  it('Given 05:00, Then there is no line for today yet and the forecast starts at the window', () => {
    const s = series(day, h, H(5), 0, 15)
    expect(s.actual).toEqual([])
    expect(s.forecast[0]).toEqual([CHART_WINDOW.from, 0])
  })
  it('Given a time outside a line, Then it has no value there', () =>
    expect(valueAt([[360, 1], [400, 5]] as [number, number][], 420)).toBe(null))
})

describe('the review of a past day (R6, R7.6)', () => {
  const d = '2026-11-30'
  const day = { date: d, lines: [ln(d, '07:00', 30), ln(d, '09:15', 10), ln(d, '10:00', 20), ln(d, '11:30', 6)] }
  const late = (date: string, n: number) => ({ date, lines: [ln(date, '09:00', 40), ln(date, '10:30', n)] })

  it('Given a day that had 40 by 9:30 and ended at 66, with Late_Portions 30, 26 and 28, Then at 9:30 ~68, +2, 3% over (R6.1, R6.2)', () => {
    const r = review(day, 66, [late('2026-11-23', 30), late('2026-11-16', 26), late('2026-11-09', 28)])
    if (!r) throw new Error('no review')
    expect(r.finalTotal).toBe(66)
    expect(r.rows.find((x) => x.time === COOK_MORE_DEADLINE)).toEqual({ time: 570, estimate: 68, error: 2, share: 3 })
    expect(r.rows.map((x) => x.time)).toEqual([H(8), H(9, 30), H(11)])
  })
  it('Given the review, Then the whole day is a solid line and the 9:30 forecast a dashed one from 9:30 (R7.6)', () => {
    const r = review(day, 66, [late('2026-11-23', 30), late('2026-11-16', 26)])
    if (!r) throw new Error('no review')
    expect(r.chart.actual.at(-1)).toEqual([CHART_WINDOW.to, 66])
    expect(r.chart.forecast[0]).toEqual([COOK_MORE_DEADLINE, 40])
  })
  it('Given fewer than Min_History Past_Same_Days before the day, Then no review (R6.4)', () =>
    expect(review(day, 66, [late('2026-11-23', 30), { date: '2026-11-16', lines: [] }])).toBe(null))
})

// ---- the store ----

const TODAY = '2026-12-07'
const HISTORY: Record<string, { date: string; lines: { quantity: number; placed_at: string }[] }> = Object.fromEntries(pastSameDays(TODAY).map((d, i) => [d, pastDay(d, 30, 8 + 2 * i)])) // late 8, 10, 12, 14

/** A store on `date` at `now`, with today's Lines; the Backend serves HISTORY unless told to fail. */
function setup({ date = TODAY, now = at(TODAY, '09:00'), lines = [ln(TODAY, '07:00', 20)], fail = new Set<string>() } = {}) {
  const clock = { now: new Date(now) }
  const listeners: (() => void)[] = []
  const port = {
    date: () => date, lines: () => lines, loading: () => false,
    portions: () => lines.reduce((n, l) => n + l.quantity, 0),
    onChange: (cb: () => void) => { listeners.push(cb); return () => {} },
  }
  const calls: string[] = []
  const backend = {
    listDayLines: async (d: string) => {
      calls.push(d)
      if (fail.has(d)) throw new Error('offline')
      return HISTORY[d] ?? { date: d, lines: [] }
    },
  }
  let tick: (() => void) | null = null
  const store = new ForecastStore(backend, port, { now: () => clock.now, every: (fn: () => void) => { tick = fn; return () => {} }, backoffMs: 0 })
  const from = sent.length
  return {
    store, clock, calls, fail,
    get toasts() { return sent.slice(from) },
    setDate: (d: string) => { date = d },
    setLines: (l: typeof lines) => { lines = l },
    change: () => listeners.forEach((f) => f()),
    tick: () => (tick as (() => void) | null)?.(),
    settle: async () => { for (let i = 0; i < 6; i++) await new Promise((r) => setTimeout(r, 0)) },
  }
}

describe('ForecastStore: main scenarios', () => {
  beforeEach(() => localStorage.clear())

  it('Given today at 09:00 with 20 ordered, Then the Estimate is 20 + mean(8, 10, 12, 14) = 31 on the last 4 days (R1.1, R1.4)', async () => {
    const t = setup()
    t.store.start()
    expect(t.store.state.history).toBe('loading') // R5.1
    await t.settle()
    expect(t.store.state.mode).toBe('today')
    expect([t.store.state.soFar, t.store.state.estimate, t.store.state.basis]).toEqual([20, 31, 4])
    expect(t.store.state.chart).toBeTruthy()
  })
  it('Given a later day, Then the panel is hidden; back on today, the forecast shows (R1.1, R1.2)', async () => {
    const t = setup({ date: '2026-12-08' })
    t.store.start()
    expect(t.store.state.mode).toBe('hidden')
    t.setDate(TODAY)
    t.change()
    await t.settle()
    expect(t.store.state.estimate).toBe(31)
  })
  it('When an order arrives, Then the Estimate follows; When the clock passes 10:00, Then the late portions are gone (R2.1, R2.2)', async () => {
    const t = setup()
    t.store.start()
    await t.settle()
    t.setLines([ln(TODAY, '07:00', 20), ln(TODAY, '08:55', 5)])
    t.change()
    expect(t.store.state.estimate).toBe(36)
    t.clock.now = new Date(at(TODAY, '10:30'))
    t.tick()
    expect(t.store.state.estimate).toBe(25)
  })
  it('Given prepared portions set, Then they are kept for the day and the advice shows at once (R3.4)', async () => {
    const t = setup()
    t.store.start()
    await t.settle()
    t.store.setPrepared(50)
    expect(t.store.state.prepared).toBe(50)
    expect(t.store.state.advice?.key).toBe('forecast.spare')
  })
})

describe('ForecastStore: Toasts (R4.6)', () => {
  beforeEach(() => localStorage.clear())

  it('When the advice becomes short, Then one Toast; the same advice again sends none; 09:30 while short sends one more', async () => {
    const t = setup()
    t.store.start()
    await t.settle()
    t.store.setPrepared(20)
    t.change()
    t.clock.now = new Date(at(TODAY, '09:10'))
    t.tick()
    expect(t.toasts).toEqual(['forecast.toast.shortCook'])
    t.clock.now = new Date(at(TODAY, '09:30'))
    t.tick()
    expect(t.toasts).toEqual(['forecast.toast.shortCook', 'forecast.toast.shortWarn'])
  })
  it('Given the page reloads with the same advice, Then no second Toast', async () => {
    const a = setup()
    a.store.start()
    await a.settle()
    a.store.setPrepared(20)
    const b = setup()
    b.store.start()
    await b.settle()
    expect(b.toasts).toEqual([])
  })
})

describe('ForecastStore: days', () => {
  beforeEach(() => localStorage.clear())

  it('When the Business_Day changes, Then the new weekday\'s history loads and the new day has no prepared portions (R2.3, R3.6)', async () => {
    const t = setup()
    t.store.start()
    await t.settle()
    t.store.setPrepared(50)
    const tomorrow = '2026-12-08'
    t.clock.now = new Date(at(tomorrow, '07:00'))
    t.setDate(tomorrow)
    t.setLines([])
    t.tick()
    await t.settle()
    expect(t.calls).toContain('2026-12-01')
    expect(t.store.state.prepared).toBe(null)
  })
  it('Given a past day, Then the review shows with its prepared portions and no Toast (R6.1, R6.3)', async () => {
    const past = '2026-11-30'
    const t = setup({ date: past, lines: [ln(past, '08:00', 30), ln(past, '10:00', 8)] })
    t.store.setPrepared(35)
    t.store.start()
    await t.settle()
    expect(t.store.state.mode).toBe('review')
    expect(t.store.state.prepared).toBe(35)
    expect(t.store.state.review?.finalTotal).toBe(38)
    expect(t.toasts).toEqual([])
  })
  it(`Given prepared portions older than ${PREPARED_KEEP_DAYS} days, When another is saved, Then the old one is gone (R6.3)`, async () => {
    const old = '2026-09-01'
    const t = setup({ date: old })
    t.store.setPrepared(40)
    t.setDate(TODAY)
    t.store.setPrepared(50)
    t.setDate(old)
    t.store.retry() // recompute for the old day
    expect(t.store.state.prepared).toBe(null)
  })
})

describe('ForecastStore: errors and offline (R5)', () => {
  beforeEach(() => localStorage.clear())

  it('Given one past day that fails every attempt, Then the whole history fails; Retry loads it (R5.2)', async () => {
    const t = setup({ fail: new Set(['2026-11-23']) })
    t.store.start()
    await t.settle()
    await t.settle()
    expect(t.store.state.history).toBe('failed')
    expect(t.store.state.estimate).toBe(null)
    expect(t.store.state.soFar).toBe(20)
    t.fail.clear()
    t.store.retry()
    await t.settle()
    expect(t.store.state.estimate).toBe(31)
  })
  it('Given offline, Then the last Estimate stays with the time it was computed (R5.4)', async () => {
    const t = setup()
    t.store.start()
    await t.settle()
    const computedAt = t.store.state.computedAt
    t.store.state.online = false
    t.clock.now = new Date(at(TODAY, '10:30'))
    t.tick()
    expect(t.store.state.estimate).toBe(31)
    expect(t.store.state.computedAt).toBe(computedAt)
  })
  it('Given the history cached for today, When the page opens again, Then it is not loaded twice', async () => {
    const a = setup()
    a.store.start()
    await a.settle()
    const b = setup()
    b.store.start()
    expect(b.calls).toEqual([])
    expect(b.store.state.estimate).toBe(31)
  })
})
