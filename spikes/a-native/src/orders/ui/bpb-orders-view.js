// The orders screen (specs/orders): offline banner, date bar, stats, then skeleton / error / empty / table.
import { todayVN } from '../../shared/date.js'
import { template } from '../../shared/dom.js'
import { applyI18n, locale, t } from '../../shared/i18n/index.js'
import { setDate } from '../store.js'
import './bpb-date-bar.js'
import './bpb-order-table.js'

const view = template(`
  <section class="orders">
    <div class="banner" hidden data-i18n="app.offline"></div>
    <bpb-date-bar></bpb-date-bar>
    <button class="link back-today" hidden data-i18n="app.backToday"></button>
    <div data-slot="results"></div>
    <dl class="stats">
      <div><dt data-i18n="stats.orders"></dt><dd><span class="ol"></span><small class="ot"></small></dd></div>
      <div><dt data-i18n="stats.portions"></dt><dd><span class="pl"></span><small class="pt"></small></dd></div>
    </dl>
    <p class="demo" hidden data-i18n="app.demoData"></p>
    <div class="card skeleton" aria-busy="true" hidden>
      <div class="row skel"><span class="bar"></span><span class="bar"></span><span class="bar"></span></div>
      <div class="row skel"><span class="bar"></span><span class="bar"></span><span class="bar"></span></div>
      <div class="row skel"><span class="bar"></span><span class="bar"></span><span class="bar"></span></div>
      <div class="row skel"><span class="bar"></span><span class="bar"></span><span class="bar"></span></div>
      <div class="row skel"><span class="bar"></span><span class="bar"></span><span class="bar"></span></div>
    </div>
    <div class="state error" hidden><p class="text"></p><button class="btn retry" data-i18n="app.retry"></button></div>
    <div class="state empty" hidden><span class="empty-icon" aria-hidden="true">🍲</span><p data-i18n="app.empty"></p></div>
    <bpb-order-table hidden></bpb-order-table>
  </section>`)

export class BpbOrdersView extends HTMLElement {
  /** @type {import('../store.js').OrdersStore} */
  store
  #render = () => this.render()

  connectedCallback() {
    this.replaceChildren(view())
    this.querySelector('.back-today')?.addEventListener('click', () => setDate(todayVN()))
    this.querySelector('.retry')?.addEventListener('click', () => this.store.load())
    const table = /** @type {import('./bpb-order-table.js').BpbOrderTable} */ (this.querySelector('bpb-order-table'))
    table.onToggle = (id) => this.store.toggle(id)
    this.store.addEventListener('change', this.#render)
    locale.addEventListener('change', this.#render)
    this.render()
  }

  disconnectedCallback() {
    this.store.removeEventListener('change', this.#render)
    locale.removeEventListener('change', this.#render)
  }

  render() {
    const s = this.store
    applyI18n(this)
    /** @param {string} sel */
    const el = (sel) => /** @type {HTMLElement} */ (this.querySelector(sel))
    el('.banner').hidden = s.online
    const dateBar = /** @type {import('./bpb-date-bar.js').BpbDateBar} */ (el('bpb-date-bar'))
    dateBar.date = s.date
    el('.back-today').hidden = s.date === todayVN()

    const sum = s.summary
    el('.ol').textContent = String(sum.ordersLeft)
    el('.ot').textContent = `/${sum.orders}`
    el('.pl').textContent = String(sum.portionsLeft)
    el('.pt').textContent = `/${sum.portions}`
    el('.demo').hidden = s.backend.mode !== 'demo'

    const orders = s.orders
    const mode = s.loading ? 'skeleton' : s.error ? 'error' : orders.length ? 'table' : 'empty'
    el('.skeleton').hidden = mode !== 'skeleton'
    el('.error').hidden = mode !== 'error'
    el('.empty').hidden = mode !== 'empty'
    if (s.error) el('.error .text').textContent = t(s.error)
    const table = /** @type {import('./bpb-order-table.js').BpbOrderTable} */ (el('bpb-order-table'))
    table.hidden = mode !== 'table'
    table.data = { orders, disabled: !s.online }
  }
}
customElements.define('bpb-orders-view', BpbOrdersView)
