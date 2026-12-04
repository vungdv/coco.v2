// Date bar (docs/specs/orders R1): ‹ day ›, weekday + Today, and the native date picker over the label.
import { addDays, formatLong, formatParts, todayVN } from '../../shared/date.ts'
import { $, template } from '../../shared/dom.ts'
import { applyI18n, locale, t, tag } from '../../shared/i18n/index.ts'
import { setDate } from '../store.ts'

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
  private current = todayVN()
  private readonly rerender = () => this.render()

  get date() { return this.current }
  set date(d: string) { this.current = d; if (this.isConnected) this.render() }

  connectedCallback() {
    this.replaceChildren(view())
    $('.prev', this).addEventListener('click', () => setDate(addDays(this.current, -1)))
    $('.next', this).addEventListener('click', () => setDate(addDays(this.current, 1)))
    $('input', this).addEventListener('change', (e) => setDate((e.target as HTMLInputElement).value))
    locale.addEventListener('change', this.rerender)
    this.render()
  }
  disconnectedCallback() { locale.removeEventListener('change', this.rerender) }

  render() {
    applyI18n(this)
    const parts = formatParts(this.current, tag())
    $('.weekday', this).textContent = parts.weekday
    $('.day .text', this).textContent = parts.day
    $('.today', this).hidden = this.current !== todayVN()
    const input = $<HTMLInputElement>('input', this)
    input.value = this.current
    input.setAttribute('aria-label', t('app.pickDate', { date: formatLong(this.current, tag()) }))
  }
}
customElements.define('bpb-date-bar', BpbDateBar)
