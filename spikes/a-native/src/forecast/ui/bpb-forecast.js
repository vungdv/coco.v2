// Forecast panel (docs/specs/forecast, option D): the Estimate, a chart of the day, the advice, and the prepared
// sheet; or, on a past day, the review. Markup is static; data goes in with textContent and SVG attributes only.
import { formatParts, formatTime } from '../../shared/date.js'
import { $, $btn, template } from '../../shared/dom.js'
import { applyI18n, locale, t, tag } from '../../shared/i18n/index.js'
import { CHART_WINDOW, clampPrepared, clock, COOK_MORE_DEADLINE, MAX_PREPARED, valueAt } from '../domain/forecast.js'

/** @typedef {import('../domain/forecast.js').Point} Point */

// The chart's drawing box, in SVG units (viewBox 0 0 330 176): plot x 30–300, y 148 (0 portions) up to 22.
const X0 = 30, X1 = 300, Y0 = 148, Y1 = 22
const X_TICKS = [6, 8, 10, 12].map((h) => h * 60)

const ICONS = `
  <svg class="fc-icon i-short" viewBox="0 0 24 24" aria-hidden="true"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/><path d="M12 9v4"/><path d="M12 17h.01"/></svg>
  <svg class="fc-icon i-spare" viewBox="0 0 24 24" aria-hidden="true"><path d="m3 11 18-5v12L3 14v-3Z"/><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6"/></svg>
  <svg class="fc-icon i-ok" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7"/></svg>`

const view = template(`
  <section class="fc card">
    <div class="fc-head"><span class="fc-eyebrow"></span><span class="fc-basis"></span></div>
    <div class="fc-main">
      <p class="fc-big"><span class="fc-est"></span> <span class="fc-unit" data-i18n="forecast.portionsToday"></span></p>
      <p class="fc-ended"></p>
      <button type="button" class="btn ghost fc-prepared"></button>
      <span class="fc-prepared-text"></span>
    </div>
    <p class="fc-sofar"></p>
    <p class="fc-note"></p>
    <button type="button" class="btn fc-retry" data-i18n="app.retry"></button>
    <div class="fc-chart">
      <svg class="fc-svg" viewBox="0 0 330 176" role="img">
        <path class="fc-grid" d=""/>
        <text class="fc-tick t0" x="24" text-anchor="end"></text>
        <text class="fc-tick t1" x="24" text-anchor="end"></text>
        <text class="fc-tick t2" x="24" text-anchor="end"></text>
        <path class="fc-deadline" d=""/>
        <text class="fc-deadline-label" y="12" text-anchor="middle"></text>
        <path class="fc-area" d=""/>
        <path class="fc-prep" d=""/>
        <text class="fc-prep-label" x="34"></text>
        <path class="fc-line fc-forecast" d=""/>
        <path class="fc-line fc-actual" d=""/>
        <circle class="fc-now" r="5"/>
        <text class="fc-now-label" text-anchor="middle"></text>
        <text class="fc-end-label" x="326" text-anchor="end"></text>
        <text class="fc-end-label2" x="326" text-anchor="end"></text>
        <text class="fc-x x0" y="168" text-anchor="middle"></text>
        <text class="fc-x x1" y="168" text-anchor="middle"></text>
        <text class="fc-x x2" y="168" text-anchor="middle"></text>
        <text class="fc-x x3" y="168" text-anchor="middle"></text>
        <path class="fc-cursor" d=""/>
      </svg>
      <div class="fc-legend">
        <span class="lg lg-actual"><svg viewBox="0 0 20 4" aria-hidden="true"><path d="M0 2H20"/></svg><span class="lg-text"></span></span>
        <span class="lg lg-forecast"><svg viewBox="0 0 20 4" aria-hidden="true"><path d="M0 2H20"/></svg><span class="lg-text"></span></span>
        <span class="lg lg-prep"><svg viewBox="0 0 20 4" aria-hidden="true"><path d="M0 2H20"/></svg><span class="lg-text" data-i18n="forecast.legend.prepared"></span></span>
      </div>
      <p class="fc-readout" aria-live="polite"></p>
    </div>
    <div class="fc-advice" role="status">${ICONS}<p><strong class="fc-advice-title"></strong> <span class="fc-advice-text"></span></p></div>
    <p class="fc-hint" data-i18n="forecast.setHint"></p>
    <ul class="fc-rows"></ul>
    <p class="fc-foot"></p>
  </section>`)

const sheetView = template(`
  <dialog class="sheet-dialog" aria-labelledby="fc-sheet-title">
    <section class="sheet" tabindex="-1">
      <h2 id="fc-sheet-title" class="sheet-title" data-i18n="forecast.preparedTitle"></h2>
      <div class="stepper">
        <button type="button" class="step less" data-i18n-label="row.less">−</button>
        <input class="qty-input" type="number" inputmode="numeric" min="0" max="${MAX_PREPARED}" data-i18n-label="row.quantity">
        <button type="button" class="step more" data-i18n-label="row.more">+</button>
      </div>
      <div class="sheet-actions">
        <button type="button" class="btn ghost close" data-i18n="row.cancel"></button>
        <button type="button" class="btn primary save" data-i18n="row.save"></button>
      </div>
    </section>
  </dialog>`)

/** Round the axis up to a clean number. */
const niceMax = (/** @type {number} */ v) => { const step = v > 100 ? 50 : 10; return Math.max(step, Math.ceil((v * 1.1) / step) * step) }

export class BpbForecast extends HTMLElement {
  /** @type {import('../store.js').ForecastStore} */
  store
  n = 0
  /** @type {{ actual: Point[], forecast: Point[] } | null} the lines on show, for the read-out (R7.8) */
  #lines = null
  #render = () => this.render()

  connectedCallback() {
    this.replaceChildren(view(), sheetView())
    $btn('.fc-retry', this).addEventListener('click', () => this.store.retry())
    $btn('.fc-prepared', this).addEventListener('click', () => this.#openSheet())
    this.#wireSheet()
    const svg = /** @type {SVGSVGElement} */ (/** @type {unknown} */ (this.querySelector('.fc-svg')))
    svg.addEventListener('pointerdown', (e) => this.#readout(svg, e))
    svg.addEventListener('pointermove', (e) => this.#readout(svg, e))
    svg.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') this.#readout(svg, null) })
    this.store.addEventListener('change', this.#render)
    locale.addEventListener('change', this.#render)
    this.render()
  }

  disconnectedCallback() {
    this.store.removeEventListener('change', this.#render)
    locale.removeEventListener('change', this.#render)
  }

  get #dialog() { return /** @type {HTMLDialogElement} */ (this.querySelector('dialog')) }

  #wireSheet() {
    const dialog = this.#dialog
    const input = /** @type {HTMLInputElement} */ ($('.qty-input', dialog))
    const setN = (/** @type {number} */ n, write = true) => {
      this.n = clampPrepared(n)
      if (write) input.value = String(this.n)
      $btn('.less', dialog).disabled = this.n <= 0
      $btn('.more', dialog).disabled = this.n >= MAX_PREPARED
    }
    this.setN = setN
    const save = () => { this.store.setPrepared(this.n); dialog.close() } // R3.4
    $btn('.less', dialog).addEventListener('click', () => setN(this.n - 1))
    $btn('.more', dialog).addEventListener('click', () => setN(this.n + 1))
    input.addEventListener('input', () => setN(Number(input.value), false))
    input.addEventListener('focus', () => input.select())
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') save() })
    $btn('.save', dialog).addEventListener('click', save)
    $btn('.close', dialog).addEventListener('click', () => dialog.close()) // R3.5
    dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close() }) // the backdrop
  }
  /** @type {(n: number) => void} */
  setN = () => {}

  /** R3.2: at the Prepared_Portions, else at the Estimate. */
  #openSheet() {
    const s = this.store.state
    applyI18n(this.#dialog)
    this.setN(s.prepared ?? s.estimate ?? 0)
    this.#dialog.showModal()
    $('.sheet', this.#dialog).focus()
  }

  render() {
    const s = this.store.state
    this.hidden = s.mode === 'hidden' // R1.2
    if (s.mode === 'hidden') return
    applyI18n(this)
    const el = (/** @type {string} */ sel) => $(sel, this)
    const show = (/** @type {string} */ sel, /** @type {boolean} */ on) => { el(sel).hidden = !on }
    const today = s.mode === 'today'
    const weekday = formatParts(s.date, tag()).weekday
    const rv = s.review

    el('.fc-eyebrow').textContent = t(today ? 'forecast.title' : 'forecast.review.title')
    const basis = today ? (s.estimate !== null ? s.basis : 0) : (rv?.basis ?? 0)
    el('.fc-basis').textContent = basis ? t(today ? 'forecast.basis' : 'forecast.review.basis', { count: basis, weekday }) : ''

    // Today (R1, R3, R4, R5) or the review (R6)
    const ready = today ? s.estimate !== null : !!rv
    show('.fc-big', today && ready)
    el('.fc-est').textContent = `~${s.estimate}`
    show('.fc-ended', !today && !s.ordersLoading)
    el('.fc-ended').textContent = t('forecast.review.ended', { n: s.soFar })
    show('.fc-prepared', today && s.history === 'ready' && !s.ordersLoading)
    el('.fc-prepared').textContent = s.prepared === null ? t('forecast.setPrepared') : t('forecast.prepared', { n: s.prepared })
    show('.fc-prepared-text', !today && s.prepared !== null)
    el('.fc-prepared-text').textContent = t('forecast.prepared', { n: s.prepared ?? 0 })
    show('.fc-sofar', today)
    el('.fc-sofar').textContent = t('forecast.soFar', { n: s.soFar })

    const failed = s.history === 'failed'
    const note = s.history === 'loading' || s.ordersLoading ? t('forecast.loading')
      : failed ? t(today ? 'forecast.unavailable' : 'forecast.review.unavailable')
      : !ready ? t(today ? 'forecast.noHistory' : 'forecast.review.noHistory')
      : today && !s.online && s.computedAt ? t('forecast.asOf', { time: formatTime(s.computedAt) }) : ''
    show('.fc-note', !!note)
    el('.fc-note').textContent = note
    el('.fc-note').classList.toggle('bad', failed)
    show('.fc-retry', failed) // R5.2, R6.6

    this.#renderChart(s, ready)
    this.#renderAdvice(today && ready ? s.advice : null)
    show('.fc-hint', today && ready && s.prepared === null)

    show('.fc-rows', !today && !!rv)
    show('.fc-foot', !today && !!rv)
    if (!today && rv) {
      const items = rv.rows.map((r) => {
        const li = document.createElement('li')
        li.classList.toggle('key', r.time === COOK_MORE_DEADLINE)
        const time = document.createElement('span')
        time.textContent = clock(r.time)
        const est = document.createElement('b')
        est.textContent = `~${r.estimate}`
        const err = document.createElement('span')
        err.textContent = r.error === 0 ? t('forecast.review.exact')
          : r.share === null ? `${r.error > 0 ? '+' : '−'}${Math.abs(r.error)}`
          : t(r.error > 0 ? 'forecast.review.over' : 'forecast.review.under', { n: Math.abs(r.error), pct: r.share })
        li.append(time, est, err)
        return li
      })
      el('.fc-rows').replaceChildren(...items)
      el('.fc-foot').textContent = `${t('forecast.review.deadline', { time: clock(COOK_MORE_DEADLINE) })} ${t('forecast.review.recomputed')}`
    }
  }

  /** R4: the advice band, its icon and its words; colour is never the only signal (R4.7). */
  #renderAdvice(/** @type {import('../domain/forecast.js').Advice | null} */ a) {
    const band = $('.fc-advice', this)
    band.hidden = !a
    if (!a) return
    band.className = `fc-advice ${a.status}`
    $('.fc-advice-title', this).textContent = a.allOrdered ? t('forecast.allOrdered')
      : t(a.status === 'short' ? 'forecast.title.short' : a.status === 'spare' ? 'forecast.title.spare' : 'forecast.title.onTrack')
    $('.fc-advice-text', this).textContent = t(a.key, { n: a.n })
  }

  /** R7: today's line and the forecast, or the past day and the 9:30 forecast; the prepared line and the deadline. */
  #renderChart(/** @type {import('../store.js').ForecastState} */ s, /** @type {boolean} */ ready) {
    const today = s.mode === 'today'
    const chart = today ? s.chart : s.review?.chart ?? null
    const box = $('.fc-chart', this)
    box.hidden = !ready || !chart
    if (!chart || box.hidden) { this.#lines = null; return }
    this.#lines = chart
    const svg = /** @type {Element} */ (this.querySelector('.fc-svg'))
    const q = (/** @type {string} */ sel) => /** @type {SVGElement} */ (svg.querySelector(sel))
    const attr = (/** @type {string} */ sel, /** @type {Record<string, string | number>} */ a) => {
      for (const [k, v] of Object.entries(a)) q(sel).setAttribute(k, String(v))
    }
    const text = (/** @type {string} */ sel, /** @type {string} */ v) => { q(sel).textContent = v }
    const all = [...chart.actual, ...chart.forecast].map((p) => p[1])
    const end = today ? /** @type {number} */ (s.estimate) : /** @type {NonNullable<typeof s.review>} */ (s.review).finalTotal
    const yMax = niceMax(Math.max(1, ...all, s.prepared ?? 0, end))
    const x = (/** @type {number} */ m) => +(X0 + ((m - CHART_WINDOW.from) / (CHART_WINDOW.to - CHART_WINDOW.from)) * (X1 - X0)).toFixed(1)
    const y = (/** @type {number} */ v) => +(Y0 - (v / yMax) * (Y0 - Y1)).toFixed(1)
    const path = (/** @type {Point[]} */ pts) => pts.map((p, i) => `${i ? 'L' : 'M'}${x(p[0])} ${y(p[1])}`).join(' ')
    this.#scale = { x, yMax }

    attr('.fc-grid', { d: [0, yMax / 2, yMax].map((v) => `M${X0} ${y(v)}H${X1}`).join('') })
    ;[0, yMax / 2, yMax].forEach((v, i) => { attr(`.t${i}`, { y: y(v) + 4 }); text(`.t${i}`, String(v)) })
    X_TICKS.forEach((m, i) => { attr(`.x${i}`, { x: x(m) }); text(`.x${i}`, clock(m)) })
    attr('.fc-deadline', { d: `M${x(COOK_MORE_DEADLINE)} 18V${Y0}` }) // R7.5
    attr('.fc-deadline-label', { x: x(COOK_MORE_DEADLINE) })
    text('.fc-deadline-label', clock(COOK_MORE_DEADLINE))

    attr('.fc-actual', { d: chart.actual.length ? path(chart.actual) : '' })
    const last = chart.actual.at(-1)
    attr('.fc-area', { d: last ? `${path(chart.actual)}L${x(last[0])} ${Y0}L${X0} ${Y0}Z` : '' })
    attr('.fc-forecast', { d: chart.forecast.length ? path(chart.forecast) : '' })

    const prep = s.prepared
    attr('.fc-prep', { d: prep === null ? '' : `M${X0} ${y(prep)}H${X1}` }) // R7.4
    q('.fc-prep-label').style.display = prep === null ? 'none' : ''
    attr('.fc-prep-label', { y: prep === null ? 0 : y(prep) - 6 })
    text('.fc-prep-label', prep === null ? '' : t('forecast.prepared', { n: prep }))

    const dot = today ? last : chart.forecast[0]
    q('.fc-now').style.display = dot ? '' : 'none'
    q('.fc-now-label').style.display = today && dot ? '' : 'none'
    if (dot) {
      attr('.fc-now', { cx: x(dot[0]), cy: y(dot[1]) })
      attr('.fc-now-label', { x: Math.min(X1 - 20, Math.max(X0 + 20, x(dot[0]))), y: y(dot[1]) + 18 })
      text('.fc-now-label', t('forecast.chart.now', { n: s.soFar }))
    }
    // End labels: the forecast's end above, the day's real end below when both show (review).
    const fcEnd = chart.forecast.at(-1)
    text('.fc-end-label', fcEnd ? `~${Math.round(fcEnd[1])}` : '')
    attr('.fc-end-label', { y: fcEnd ? y(fcEnd[1]) - 8 : 0 })
    text('.fc-end-label2', today ? '' : String(end))
    attr('.fc-end-label2', { y: y(end) + 16 })

    // Legend and text alternative (R7.7)
    $('.lg-actual .lg-text', this).textContent = t(today ? 'forecast.legend.today' : 'forecast.legend.day')
    $('.lg-forecast .lg-text', this).textContent = today ? t('forecast.legend.forecast')
      : t('forecast.legend.forecastAt', { time: clock(COOK_MORE_DEADLINE) })
    $('.lg-prep', this).hidden = prep === null
    svg.setAttribute('aria-label', today
      ? t('forecast.chart.label', { soFar: s.soFar, estimate: end }) + (prep === null ? '' : t('forecast.chart.labelPrepared', { n: prep }))
      : t('forecast.chart.reviewLabel', { total: end, time: clock(COOK_MORE_DEADLINE), estimate: Math.round(fcEnd?.[1] ?? 0) }))
    this.#readout(svg, null)
  }

  /** @type {{ x: (m: number) => number, yMax: number } | null} */
  #scale = null

  /** R7.8: the time under the finger and each line's portions there. @param {Element} svg @param {PointerEvent | null} e */
  #readout(svg, e) {
    const out = $('.fc-readout', this)
    const cursor = /** @type {SVGElement} */ (svg.querySelector('.fc-cursor'))
    if (!e || !this.#lines || !this.#scale) { out.textContent = ''; cursor.setAttribute('d', ''); return }
    const r = svg.getBoundingClientRect()
    const vx = ((e.clientX - r.left) / r.width) * 330
    const span = CHART_WINDOW.to - CHART_WINDOW.from
    const minute = Math.round(Math.min(CHART_WINDOW.to, Math.max(CHART_WINDOW.from, CHART_WINDOW.from + ((vx - X0) / (X1 - X0)) * span)))
    const a = valueAt(this.#lines.actual, minute)
    const f = valueAt(this.#lines.forecast, minute)
    const parts = [clock(minute)]
    if (a !== null) parts.push(t('forecast.readout.ordered', { n: Math.round(a) }))
    if (f !== null) parts.push(t('forecast.readout.forecast', { n: Math.round(f) }))
    out.textContent = parts.join(' · ')
    cursor.setAttribute('d', `M${this.#scale.x(minute)} 18V${Y0}`)
  }
}
customElements.define('bpb-forecast', BpbForecast)
