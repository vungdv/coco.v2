// Date bar (docs/specs/orders R1): ‹ day ›, weekday + Today, and the native date picker over the label.
import { addDays, formatLong, formatParts, todayVN } from '../../shared/date.js'
import { $, template } from '../../shared/dom.js'
import { applyI18n, locale, t, tag } from '../../shared/i18n/index.js'
import { setDate } from '../store.js'

const view = template(`
  <header class="datebar">
    <button class="nav prev" data-i18n-label="app.prevDay">‹</button>
    <label class="when">
      <span class="eyebrow"><span class="weekday"></span><span class="today" hidden> · <span data-i18n="app.today"></span></span></span>
      <span class="day"><span class="text"></span> <span class="caret" aria-hidden="true">▾</span></span>
      <input type="date">
    </label>
    <button class="nav next" data-i18n-label="app.nextDay">›</button>
  </header>`)

export class BpbDateBar extends HTMLElement {
  #date = todayVN()
  #render = () => this.render()

  get date() { return this.#date }
  set date(d) { this.#date = d; if (this.isConnected) this.render() }

  connectedCallback() {
    this.replaceChildren(view())
    this.querySelector('.prev')?.addEventListener('click', () => setDate(addDays(this.#date, -1)))
    this.querySelector('.next')?.addEventListener('click', () => setDate(addDays(this.#date, 1)))
    this.querySelector('input')?.addEventListener('change', (e) => setDate(/** @type {HTMLInputElement} */ (e.target).value))
    locale.addEventListener('change', this.#render)
    this.render()
  }
  disconnectedCallback() { locale.removeEventListener('change', this.#render) }

  render() {
    applyI18n(this)
    const parts = formatParts(this.#date, tag())
    $('.weekday', this).textContent = parts.weekday
    $('.day .text', this).textContent = parts.day
    $('.today', this).hidden = this.#date !== todayVN()
    const input = /** @type {HTMLInputElement} */ (this.querySelector('input'))
    input.value = this.#date
    input.setAttribute('aria-label', t('app.pickDate', { date: formatLong(this.#date, tag()) }))
  }
}
customElements.define('bpb-date-bar', BpbDateBar)
