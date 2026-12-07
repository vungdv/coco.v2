// Forecast domain (docs/specs/forecast, design "Method"). Pure: no DOM, no network, no clock of its own.
// Times are minutes into a Business_Day in Vietnam time (no daylight saving, so +07:00 is exact).
import { addDays } from '../../shared/date.js'

// Tuning Values (docs/specs/forecast design)
export const HISTORY_WEEKS = 4         // History_Weeks
export const MIN_HISTORY = 2           // Min_History
export const TOLERANCE = 5             // Tolerance, in portions
export const CHART_WINDOW = { from: 6 * 60, to: 13 * 60 } // Chart_Window: 06:00–13:00
export const CHART_STEP = 15           // minutes between chart points
export const REVIEW_TIMES = [8 * 60, 9 * 60 + 30, 11 * 60] // Review_Times: 08:00, 09:30, 11:00
// Business rules kept in requirements
export const COOK_MORE_DEADLINE = 9 * 60 + 30 // Cook_More_Deadline: 9:30 (R4.1, R4.2)
export const MAX_PREPARED = 999               // R3.3

/**
 * @typedef {{ quantity: number, placed_at: string }} Line
 * @typedef {{ date: string, lines: Line[] }} DayLines
 * @typedef {'short' | 'spare' | 'ok'} Status
 * @typedef {'forecast.shortCook' | 'forecast.shortWarn' | 'forecast.spare' | 'forecast.onTrack'} AdviceKey
 * @typedef {{ key: AdviceKey, status: Status, n: number, allOrdered: boolean }} Advice
 * @typedef {[number, number]} Point  [minute, portions]
 * @typedef {{ actual: Point[], forecast: Point[] }} Series
 * @typedef {{ time: number, estimate: number, error: number, share: number | null }} ReviewRow
 * @typedef {{ finalTotal: number, basis: number, rows: ReviewRow[], chart: Series }} Review
 */

/** The same weekday in each of the `weeks` weeks before `day`, newest first. */
export function pastSameDays(/** @type {string} */ day, weeks = HISTORY_WEEKS) {
  return Array.from({ length: weeks }, (_, i) => addDays(day, -7 * (i + 1)))
}

/** Minutes from the start of `day` (Vietnam) to `iso`; negative for the days before (pre-orders). */
export function minutesInto(/** @type {string} */ day, /** @type {string} */ iso) {
  return (Date.parse(iso) - Date.parse(`${day}T00:00:00+07:00`)) / 60_000
}

/** Time_Of_Day: minutes since midnight in Vietnam. */
export function minuteOfDay(/** @type {Date} */ now) {
  const vn = new Date(now.getTime() + 7 * 3_600_000)
  return vn.getUTCHours() * 60 + vn.getUTCMinutes() + vn.getUTCSeconds() / 60
}

/** Portions placed on `day`'s orders up to `minute` (inclusive); Infinity for the whole day. @param {DayLines} d */
export function cumulative(d, /** @type {number} */ minute) {
  let n = 0
  for (const l of d.lines) if (minute === Infinity || minutesInto(d.date, l.placed_at) <= minute) n += l.quantity
  return n
}

/** Late_Portions: what came after `minute`, reductions and cancellations negative. @param {DayLines} d */
export const lateAfter = (d, /** @type {number} */ minute) => cumulative(d, Infinity) - cumulative(d, minute)

/** Past_Same_Days: a day with no Line is taken as closed. @param {DayLines[]} history */
export const openDays = (history) => history.filter((d) => d.lines.length > 0)

const mean = (/** @type {number[]} */ xs) => xs.reduce((a, b) => a + b, 0) / xs.length

/**
 * The Estimate (R1.3): soFar plus the average Late_Portions, rounded, never below 0; null under Min_History (R1.5).
 * @param {number} soFar @param {DayLines[]} history @param {number} minute
 * @returns {{ value: number | null, basis: number }}
 */
export function estimate(soFar, history, minute) {
  const days = openDays(history)
  if (days.length < MIN_HISTORY) return { value: null, basis: days.length }
  return { value: Math.max(0, Math.round(soFar + mean(days.map((d) => lateAfter(d, minute))))), basis: days.length }
}

/** @returns {Status} */
export function status(/** @type {number} */ est, /** @type {number} */ prepared) {
  if (est - prepared > TOLERANCE) return 'short'
  if (prepared - est > TOLERANCE) return 'spare'
  return 'ok'
}

/**
 * The advice (R4): none without Prepared_Portions (R3.1); cook more before the deadline, warn after it;
 * allOrdered on top of it when more is ordered than prepared (R4.5).
 * @returns {Advice | null}
 */
export function advise(/** @type {number} */ soFar, /** @type {number} */ est, /** @type {number | null} */ prepared, /** @type {number} */ minute) {
  if (prepared === null) return null
  const st = status(est, prepared)
  /** @type {AdviceKey} */
  const key = st === 'short' ? (minute < COOK_MORE_DEADLINE ? 'forecast.shortCook' : 'forecast.shortWarn')
    : st === 'spare' ? 'forecast.spare' : 'forecast.onTrack'
  return { key, status: st, n: Math.abs(est - prepared), allOrdered: soFar > prepared }
}

/** R3.3: a whole number from 0 to MAX_PREPARED. */
export function clampPrepared(/** @type {number} */ n) {
  return Number.isFinite(n) ? Math.min(MAX_PREPARED, Math.max(0, Math.round(n))) : 0
}

/** Chart minutes from the window start up to `until` (inclusive of `until`). */
function steps(/** @type {number} */ from, /** @type {number} */ until) {
  const out = []
  for (let m = from; m < until; m += CHART_STEP) out.push(m)
  out.push(until)
  return out
}
const clampMinute = (/** @type {number} */ m) => Math.min(CHART_WINDOW.to, Math.max(CHART_WINDOW.from, m))
const round1 = (/** @type {number} */ n) => Math.round(n * 10) / 10

/**
 * The chart (R7.2, R7.3): the day's portions up to `minute`, then the forecast from there to the window's end.
 * The forecast line at `u` is base + mean(cum(d, u) − cum(d, minute)), and its last point is `endValue` (the Estimate).
 * @param {DayLines} day @param {DayLines[]} history @param {number} minute @param {number} base @param {number} endValue
 * @returns {Series}
 */
export function series(day, history, minute, base, endValue) {
  const now = clampMinute(minute)
  /** @type {Point[]} */
  const actual = minute < CHART_WINDOW.from ? [] : steps(CHART_WINDOW.from, now).map((m) => [m, cumulative(day, m)])
  if (actual.length) actual[actual.length - 1] = [now, base]
  const days = openDays(history)
  /** @type {Point[]} */
  const forecast = []
  if (minute < CHART_WINDOW.to && days.length) {
    const from = days.map((d) => cumulative(d, minute))
    for (const m of steps(now, CHART_WINDOW.to)) {
      forecast.push([m, round1(base + mean(days.map((d, i) => cumulative(d, m) - from[i])))])
    }
    forecast[0] = [now, base]
    forecast[forecast.length - 1] = [CHART_WINDOW.to, endValue]
  }
  return { actual, forecast }
}

/**
 * Review a past day (R6, R7.6): the Estimate it would have had at each Review_Time, against its Final_Total.
 * null when the day had fewer Past_Same_Days than Min_History (R6.4).
 * @param {DayLines} day @param {number} finalTotal @param {DayLines[]} history
 * @returns {Review | null}
 */
export function review(day, finalTotal, history, times = REVIEW_TIMES) {
  const basis = openDays(history).length
  if (basis < MIN_HISTORY) return null
  const rows = times.map((time) => {
    const est = /** @type {number} */ (estimate(cumulative(day, time), history, time).value)
    const error = est - finalTotal
    return { time, estimate: est, error, share: finalTotal > 0 ? Math.round((Math.abs(error) / finalTotal) * 100) : null }
  })
  const atDeadline = cumulative(day, COOK_MORE_DEADLINE)
  const fc = series(day, history, COOK_MORE_DEADLINE, atDeadline,
    /** @type {number} */ (estimate(atDeadline, history, COOK_MORE_DEADLINE).value))
  /** @type {Point[]} */
  const actual = steps(CHART_WINDOW.from, CHART_WINDOW.to).map((m) => [m, cumulative(day, m)])
  actual[actual.length - 1] = [CHART_WINDOW.to, finalTotal]
  return { finalTotal, basis, rows, chart: { actual, forecast: fc.forecast } }
}

/** "9:30" from minutes. */
export function clock(/** @type {number} */ minute) {
  const m = Math.floor(minute)
  return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`
}

/** The portions of a line at `minute`, read off its points (linear between them); null outside it. @param {Point[]} pts */
export function valueAt(pts, /** @type {number} */ minute) {
  if (!pts.length || minute < pts[0][0] || minute > pts[pts.length - 1][0]) return null
  for (let i = 1; i < pts.length; i++) {
    const [m0, v0] = pts[i - 1], [m1, v1] = pts[i]
    if (minute <= m1) return m1 === m0 ? v1 : v0 + ((v1 - v0) * (minute - m0)) / (m1 - m0)
  }
  return pts[pts.length - 1][1]
}
