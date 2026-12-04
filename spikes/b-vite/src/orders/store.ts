// Orders store (docs/specs/orders design): one day's orders, cached, optimistic toggles, live updates.
import { isValidDate, todayVN } from '../shared/date.ts'
import { emit, EVENTS } from '../shared/events.ts'
import { retry } from '../shared/http.ts'
import { readJSON, writeJSON } from '../shared/storage.ts'
import type { Backend } from '../shared/backend/index.ts'
import { normalize, sortOrders, summarize, type Order } from './domain/orders.ts'

// Tuning Values (docs/specs/orders design)
export const LOAD_TRIES = 3          // a day's list: ride out a short signal drop
export const TOGGLE_TRIES = 2        // a tick must feel instant: one quick retry, then roll back
export const TOGGLE_BACKOFF_MS = 300

/** The selected date lives in the hash: #/?date=2026-11-21 (bookmarkable, S28). */
export function dateFromHash(hash = location.hash): string {
  const d = new URLSearchParams(hash.split('?')[1] ?? '').get('date')
  return isValidDate(d) ? d : todayVN()
}

export function setDate(d: string): void {
  if (isValidDate(d)) location.hash = `#/?date=${d}`
}

const cacheKey = (d: string) => `orders:${d}`

export class OrdersStore extends EventTarget {
  readonly backend: Backend
  date = dateFromHash()
  list: Order[] = []
  loading = true
  error: 'orders.loadFailed' | null = null
  online = navigator.onLine
  private readonly versions = new Map<string, number>() // last tap wins (S12)
  private loadSeq = 0
  private unsubscribe: (() => void) | null = null

  constructor(backend: Backend) {
    super()
    this.backend = backend
  }

  get orders() { return sortOrders(this.list) }
  get summary() { return summarize(this.list) }
  private changed() { this.dispatchEvent(new Event('change')) }

  private readonly onHash = () => {
    const d = dateFromHash()
    if (d === this.date) return
    this.date = d
    emit(EVENTS.dateChanged, { date: d })
    this.load()
    this.subscribe()
  }
  private readonly onOnline = () => { this.online = true; this.changed(); this.load(false) }
  private readonly onOffline = () => { this.online = false; this.changed() }
  private readonly onVisibility = () => {
    if (document.hidden) this.unsubscribeFeed()
    else { this.load(false); this.subscribe() } // iOS suspends background sockets (M9, S32)
  }

  start(): void {
    window.addEventListener('hashchange', this.onHash)
    window.addEventListener('online', this.onOnline)
    window.addEventListener('offline', this.onOffline)
    document.addEventListener('visibilitychange', this.onVisibility)
    this.load()
    this.subscribe()
  }

  stop(): void {
    this.unsubscribeFeed()
    window.removeEventListener('hashchange', this.onHash)
    window.removeEventListener('online', this.onOnline)
    window.removeEventListener('offline', this.onOffline)
    document.removeEventListener('visibilitychange', this.onVisibility)
  }

  private subscribe() {
    this.unsubscribeFeed()
    this.unsubscribe = this.backend.onOrdersChange(this.date, () => this.load(false))
  }
  private unsubscribeFeed() { this.unsubscribe?.(); this.unsubscribe = null }

  /**
   * Stale-while-revalidate (M6): show the cache, then refresh. A background refresh (`showSkeleton` false) changes
   * nothing on screen until the server answers: the list stays, ticks still saving included (Realtime can beat an
   * RPC's answer), and so does a load error with its Retry until a refresh succeeds.
   */
  async load(showSkeleton = true): Promise<void> {
    const seq = ++this.loadSeq
    const d = this.date
    if (showSkeleton) {
      const cached = readJSON(cacheKey(d)) as Parameters<typeof normalize>[0][] | null
      if (cached) { this.list = cached.map(normalize); this.loading = false }
      else { this.list = []; this.loading = true }
      this.error = null
      this.changed()
    }
    try {
      const fresh = (await retry(() => this.backend.listOrders(d), LOAD_TRIES)).map((r) => normalize(r as Parameters<typeof normalize>[0]))
      if (seq !== this.loadSeq) return
      const pending = new Map(this.list.filter((o) => o.pending).map((o) => [o.id, o]))
      this.list = fresh.map((o) => pending.get(o.id) ?? o) // keep toggles that haven't synced (R6.5)
      this.error = null
      writeJSON(cacheKey(d), fresh)
    } catch {
      if (seq === this.loadSeq && this.loading) this.error = 'orders.loadFailed' // nothing on screen to fall back on
    } finally {
      if (seq === this.loadSeq) { this.loading = false; this.changed() }
    }
  }

  /** Optimistic; the latest tap on an order wins; rollback + toast on failure (S8–S12). */
  async toggle(id: string): Promise<void> {
    const o = this.list.find((x) => x.id === id)
    if (!o || !this.online) return
    const next = !o.delivered
    const v = (this.versions.get(id) ?? 0) + 1
    this.versions.set(id, v)
    const prev = { delivered: o.delivered, delivered_at: o.delivered_at }
    Object.assign(o, { delivered: next, delivered_at: next ? new Date().toISOString() : null, pending: true })
    this.changed()
    try {
      await retry(() => this.backend.rpc('set_delivered', { p_id: id, p_delivered: next }), TOGGLE_TRIES, TOGGLE_BACKOFF_MS)
      if (this.versions.get(id) === v) o.pending = false
      writeJSON(cacheKey(this.date), this.list)
    } catch {
      if (this.versions.get(id) !== v) return
      Object.assign(o, prev, { pending: false })
      emit(EVENTS.toast, { key: 'orders.updateFailed' })
    }
    this.changed()
  }
}
