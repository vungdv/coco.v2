// The orders screen (specs/orders): offline banner, date bar, stats, then skeleton / error / empty / table.
import { todayVN } from '../../shared/date.ts'
import { $, template } from '../../shared/dom.ts'
import { applyI18n, locale, t } from '../../shared/i18n/index.ts'
import { setDate, type OrdersStore } from '../store.ts'
import type { BpbDateBar } from './bpb-date-bar.ts'
import type { BpbOrderTable } from './bpb-order-table.ts'
import './bpb-date-bar.ts'
import './bpb-order-table.ts'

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
  store!: OrdersStore
  private readonly rerender = () => this.render()

  connectedCallback() {
    this.replaceChildren(view())
    $('.back-today', this).addEventListener('click', () => setDate(todayVN()))
    $('.retry', this).addEventListener('click', () => this.store.load())
    $<BpbOrderTable>('bpb-order-table', this).onToggle = (id) => this.store.toggle(id)
    this.store.addEventListener('change', this.rerender)
    locale.addEventListener('change', this.rerender)
    this.render()
  }

  disconnectedCallback() {
    this.store.removeEventListener('change', this.rerender)
    locale.removeEventListener('change', this.rerender)
  }

  render() {
    const s = this.store
    applyI18n(this)
    $('.banner', this).hidden = s.online
    $<BpbDateBar>('bpb-date-bar', this).date = s.date
    $('.back-today', this).hidden = s.date === todayVN()

    const sum = s.summary
    $('.ol', this).textContent = String(sum.ordersLeft)
    $('.ot', this).textContent = `/${sum.orders}`
    $('.pl', this).textContent = String(sum.portionsLeft)
    $('.pt', this).textContent = `/${sum.portions}`
    $('.demo', this).hidden = s.backend.mode !== 'demo'

    const orders = s.orders
    const mode = s.loading ? 'skeleton' : s.error ? 'error' : orders.length ? 'table' : 'empty'
    $('.skeleton', this).hidden = mode !== 'skeleton'
    $('.error', this).hidden = mode !== 'error'
    $('.empty', this).hidden = mode !== 'empty'
    if (s.error) $('.error .text', this).textContent = t(s.error)
    const table = $<BpbOrderTable>('bpb-order-table', this)
    table.hidden = mode !== 'table'
    table.data = { orders, disabled: !s.online }
  }
}
customElements.define('bpb-orders-view', BpbOrdersView)
