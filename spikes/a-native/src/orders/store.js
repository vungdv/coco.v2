// Orders store (docs/specs/orders design): one day's orders, cached, optimistic toggles, live updates.
import { isValidDate, todayVN } from '../shared/date.js'
import { emit, EVENTS } from '../shared/events.js'
import { retry } from '../shared/http.js'
import { readJSON, writeJSON } from '../shared/storage.js'
import { normalize, sortOrders, summarize } from './domain/orders.js'

/** @typedef {import('./domain/orders.js').Order} Order */

// Tuning Values (docs/specs/orders design)
export const LOAD_TRIES = 3          // a day's list: ride out a short signal drop
export const TOGGLE_TRIES = 2        // a tick must feel instant: one quick retry, then roll back
export const TOGGLE_BACKOFF_MS = 300

/** The selected date lives in the hash: #/?date=2026-11-21 (bookmarkable, S28). */
export function dateFromHash(hash = location.hash) {
  const d = new URLSearchParams(hash.split('?')[1] ?? '').get('date')
  return isValidDate(d) ? d : todayVN()
}

/** @param {string} d */
export function setDate(d) {
  if (isValidDate(d)) location.hash = `#/?date=${d}`
}

const cacheKey = (/** @type {string} */ d) => `orders:${d}`

export class OrdersStore extends EventTarget {
  /** @param {import('../shared/backend/index.js').Backend} backend */
  constructor(backend) {
    super()
    this.backend = backend
    this.date = dateFromHash()
    /** @type {Order[]} */
    this.list = []
    this.loading = true
    /** @type {'orders.loadFailed' | null} */
    this.error = null
    this.online = navigator.onLine
    /** @type {Map<string, number>} last tap wins (S12) */
    this.versions = new Map()
    this.loadSeq = 0
    /** @type {(() => void) | null} */
    this.unsubscribe = null
  }

  get orders() { return sortOrders(this.list) }
  get summary() { return summarize(this.list) }
  #changed() { this.dispatchEvent(new Event('change')) }

  #onHash = () => {
    const d = dateFromHash()
    if (d === this.date) return
    this.date = d
    emit(EVENTS.dateChanged, { date: d })
    this.load()
    this.#subscribe()
  }
  #onOnline = () => { this.online = true; this.#changed(); this.load(false) }
  #onOffline = () => { this.online = false; this.#changed() }
  #onVisibility = () => {
    if (document.hidden) this.#unsubscribe()
    else { this.load(false); this.#subscribe() } // iOS suspends background sockets (M9, S32)
  }

  start() {
    window.addEventListener('hashchange', this.#onHash)
    window.addEventListener('online', this.#onOnline)
    window.addEventListener('offline', this.#onOffline)
    document.addEventListener('visibilitychange', this.#onVisibility)
    this.load()
    this.#subscribe()
  }

  stop() {
    this.#unsubscribe()
    window.removeEventListener('hashchange', this.#onHash)
    window.removeEventListener('online', this.#onOnline)
    window.removeEventListener('offline', this.#onOffline)
    document.removeEventListener('visibilitychange', this.#onVisibility)
  }

  #subscribe() {
    this.#unsubscribe()
    this.unsubscribe = this.backend.onOrdersChange(this.date, () => this.load(false))
  }
  #unsubscribe() { this.unsubscribe?.(); this.unsubscribe = null }

  /**
   * Stale-while-revalidate (M6): show the cache, then refresh. A background refresh (`showSkeleton` false) changes
   * nothing on screen until the server answers: the list stays, ticks still saving included (Realtime can beat an
   * RPC's answer), and so does a load error with its Retry until a refresh succeeds.
   */
  async load(showSkeleton = true) {
    const seq = ++this.loadSeq
    const d = this.date
    if (showSkeleton) {
      const cached = /** @type {any[] | null} */ (readJSON(cacheKey(d)))
      if (cached) { this.list = cached.map(normalize); this.loading = false }
      else { this.list = []; this.loading = true }
      this.error = null
      this.#changed()
    }
    try {
      const fresh = (await retry(() => this.backend.listOrders(d), LOAD_TRIES)).map(normalize)
      if (seq !== this.loadSeq) return
      const pending = new Map(this.list.filter((o) => o.pending).map((o) => [o.id, o]))
      this.list = fresh.map((o) => pending.get(o.id) ?? o) // keep toggles that haven't synced (R6.5)
      this.error = null
      writeJSON(cacheKey(d), fresh)
    } catch {
      if (seq === this.loadSeq && this.loading) this.error = 'orders.loadFailed' // nothing on screen to fall back on
    } finally {
      if (seq === this.loadSeq) { this.loading = false; this.#changed() }
    }
  }

  /** Optimistic; the latest tap on an order wins; rollback + toast on failure (S8–S12). @param {string} id */
  async toggle(id) {
    const o = this.list.find((x) => x.id === id)
    if (!o || !this.online) return
    const next = !o.delivered
    const v = (this.versions.get(id) ?? 0) + 1
    this.versions.set(id, v)
    const prev = { delivered: o.delivered, delivered_at: o.delivered_at }
    Object.assign(o, { delivered: next, delivered_at: next ? new Date().toISOString() : null, pending: true })
    this.#changed()
    try {
      await retry(() => this.backend.rpc('set_delivered', { p_id: id, p_delivered: next }), TOGGLE_TRIES, TOGGLE_BACKOFF_MS)
      if (this.versions.get(id) === v) o.pending = false
      writeJSON(cacheKey(this.date), this.list)
    } catch {
      if (this.versions.get(id) !== v) return
      Object.assign(o, prev, { pending: false })
      emit(EVENTS.toast, { key: 'orders.updateFailed' })
    }
    this.#changed()
  }
}
