// Forecast store (docs/specs/forecast design): today's Estimate and advice, or the review of a past day.
// Ordered_So_Far and the day's Lines come from a DayPort that the app shell builds from the orders store,
// so the forecast never counts orders itself and never imports another feature.
import { addDays, todayVN } from '../shared/date.ts'
import { emit, EVENTS } from '../shared/events.ts'
import { retry } from '../shared/http.ts'
import type { MessageKey } from '../shared/i18n/index.ts'
import { readJSON, writeJSON } from '../shared/storage.ts'
import { log } from '../shared/telemetry.ts'
import {
  advise, clampPrepared, estimate, minuteOfDay, pastSameDays, review, series,
  type Advice, type AdviceKey, type DayLines, type Line, type Review, type Series,
} from './domain/forecast.ts'

export interface DayPort {
  date(): string
  portions(): number
  lines(): Line[]
  loading(): boolean
  onChange(cb: () => void): () => void
}
export interface HistoryRepo { listDayLines(date: string): Promise<DayLines> }
type HistoryStatus = 'loading' | 'ready' | 'failed'
export interface ForecastState {
  mode: 'today' | 'review' | 'hidden'; date: string; soFar: number
  history: HistoryStatus; ordersLoading: boolean
  estimate: number | null; basis: number; prepared: number | null; advice: Advice | null
  chart: Series | null; review: Review | null; online: boolean; computedAt: string | null
}

// Tuning Values (docs/specs/forecast design)
export const REFRESH_MS = 5 * 60_000    // Refresh_Interval
export const HISTORY_TRIES = 3          // like a day's list (orders LOAD_TRIES)
export const PREPARED_KEEP_DAYS = 60    // Prepared_Portions shown in a review (R6.3)

const PREPARED_KEY = 'forecast:prepared' // { [date]: n }
const HISTORY_KEY = 'forecast:history'   // { day, fetchedAt, days } for today's weekday only
const TOASTED_KEY = 'forecast:toasted'   // { date, key } the last advice seen, so a Toast shows once (R4.6)

const TOASTS: Partial<Record<AdviceKey, MessageKey>> = { 'forecast.shortCook': 'forecast.toast.shortCook',
  'forecast.shortWarn': 'forecast.toast.shortWarn', 'forecast.spare': 'forecast.toast.spare' }

const online = () => globalThis.navigator?.onLine ?? true

export class ForecastStore extends EventTarget {
  state: ForecastState = { mode: 'hidden', date: '', soFar: 0, history: 'loading', ordersLoading: true, estimate: null,
    basis: 0, prepared: null, advice: null, chart: null, review: null, online: online(), computedAt: null }
  private history = new Map<string, { status: HistoryStatus; days: DayLines[] }>()
  private cleanup: (() => void)[] = []
  private readonly now: () => Date
  private readonly every: (fn: () => void, ms: number) => () => void
  private readonly backoffMs: number | undefined
  private readonly backend: HistoryRepo
  private readonly port: DayPort

  constructor(backend: HistoryRepo, port: DayPort,
    { now = () => new Date(), every, backoffMs }: { now?: () => Date; every?: (fn: () => void, ms: number) => () => void; backoffMs?: number } = {}) {
    super()
    this.backend = backend
    this.port = port
    this.now = now
    this.every = every ?? ((fn, ms) => { const id = setInterval(fn, ms); return () => clearInterval(id) })
    this.backoffMs = backoffMs
  }

  private sync = () => {
    try { this.compute() } catch (e) { // R5.3: never throw into the shell; the order list is untouched
      log('warn', 'forecast failed', { error: e instanceof Error ? e.message : String(e) })
    }
    this.dispatchEvent(new Event('change'))
  }
  private onOnline = () => { this.state.online = online(); this.sync() }
  private onVisible = () => { if (!document.hidden) this.sync() }

  start() {
    this.cleanup.push(this.port.onChange(this.sync)) // R2.1
    this.cleanup.push(this.every(() => { if (typeof document === 'undefined' || !document.hidden) this.sync() }, REFRESH_MS)) // R2.2
    if (typeof document !== 'undefined') {
      window.addEventListener('online', this.onOnline)
      window.addEventListener('offline', this.onOnline)
      document.addEventListener('visibilitychange', this.onVisible)
      this.cleanup.push(() => {
        window.removeEventListener('online', this.onOnline)
        window.removeEventListener('offline', this.onOnline)
        document.removeEventListener('visibilitychange', this.onVisible)
      })
    }
    this.sync()
  }

  stop() {
    this.cleanup.forEach((f) => f())
    this.cleanup = []
  }

  /** R5.2, R6.6: load the history of the day on screen again. */
  retry() {
    this.history.delete(this.port.date())
    this.sync()
  }

  /** R3.4: kept on this phone for the day on screen, pruned after PREPARED_KEEP_DAYS. */
  setPrepared(n: number) {
    const oldest = addDays(todayVN(this.now()), -PREPARED_KEEP_DAYS)
    const all = (readJSON(PREPARED_KEY) ?? {}) as Record<string, number>
    const kept: Record<string, number> = {}
    for (const [d, v] of Object.entries(all)) if (d >= oldest) kept[d] = v
    kept[this.port.date()] = clampPrepared(n)
    writeJSON(PREPARED_KEY, kept)
    this.sync()
  }

  private preparedFor(date: string): number | null {
    const v = (readJSON(PREPARED_KEY) as Record<string, unknown> | null)?.[date]
    return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 999 ? v : null
  }

  /** The Past_Same_Days of `date`: from the cache for today, else from the Backend, all or nothing (design, Error Handling). */
  private async load(date: string, isToday: boolean) {
    const entry: { status: HistoryStatus; days: DayLines[] } = { status: 'loading', days: [] }
    this.history.set(date, entry)
    const cached = (isToday ? readJSON(HISTORY_KEY) : null) as { day: string; days: DayLines[] } | null
    if (cached?.day === date && Array.isArray(cached.days)) {
      Object.assign(entry, { status: 'ready', days: cached.days })
      return
    }
    try {
      const days = await Promise.all(pastSameDays(date).map((d) => retry(() => this.backend.listDayLines(d), HISTORY_TRIES, this.backoffMs)))
      Object.assign(entry, { status: 'ready', days })
      if (isToday) writeJSON(HISTORY_KEY, { day: date, fetchedAt: this.now().toISOString(), days })
    } catch (e) {
      entry.status = 'failed'
      log('warn', 'forecast history failed', { date, error: e instanceof Error ? e.message : String(e) })
    }
    if (this.history.get(date) === entry) this.sync()
  }

  private compute() {
    const s = this.state
    const now = this.now()
    const today = todayVN(now)
    const date = this.port.date()
    const mode = date > today ? 'hidden' : date === today ? 'today' : 'review' // R1.1, R1.2, R6.1
    if (mode !== s.mode || date !== s.date) {
      Object.assign(s, { estimate: null, basis: 0, advice: null, chart: null, review: null, computedAt: null })
    }
    s.mode = mode
    s.date = date
    if (mode === 'hidden') return
    s.prepared = this.preparedFor(date)
    if (!this.history.has(date)) void this.load(date, mode === 'today')
    const h = this.history.get(date) as { status: HistoryStatus; days: DayLines[] }
    s.history = h.status
    s.ordersLoading = this.port.loading()
    s.soFar = this.port.portions()
    if (h.status !== 'ready' || s.ordersLoading) return
    const day = { date, lines: this.port.lines() }

    if (mode === 'review') {
      s.review = review(day, s.soFar, h.days)
      return
    }
    if (!s.online && s.computedAt) return // R5.4: keep the last Estimate and its time
    const minute = minuteOfDay(now)
    const e = estimate(s.soFar, h.days, minute)
    s.estimate = e.value
    s.basis = e.basis
    if (e.value === null) { s.chart = null; s.advice = null; return } // R1.5
    s.chart = series(day, h.days, minute, s.soFar, e.value)
    s.advice = advise(s.soFar, e.value, s.prepared, minute)
    s.computedAt = now.toISOString()
    this.toastOnce(date, s.advice)
  }

  /** R4.6: a Toast when the advice becomes short or spare, or turns from cook-more to warn; once per change. */
  private toastOnce(date: string, advice: Advice | null) {
    const key = advice?.key ?? null
    const last = readJSON(TOASTED_KEY) as { date: string; key: string | null } | null
    if (last?.date === date && last.key === key) return
    writeJSON(TOASTED_KEY, { date, key })
    const toast = key && TOASTS[key]
    if (toast) emit(EVENTS.toast, { key: toast })
  }
}
