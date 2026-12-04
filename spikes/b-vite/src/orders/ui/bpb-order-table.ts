// The order list (docs/specs/orders R2, R5, R8). One row per order, updated by key so a row keeps its element.
// Published row contract (used by row-commands without importing this file):
//   .slide[data-slide=id] > .row[data-id][data-name][data-quantity][data-delivered]
import { formatTime } from '../../shared/date.ts'
import { $, renderList, template } from '../../shared/dom.ts'
import { EVENTS, on } from '../../shared/events.ts'
import { applyI18n, locale, t } from '../../shared/i18n/index.ts'
import { isCancelled, lineLabel, showLines, type Order } from '../domain/orders.ts'

const tableView = template(`
  <div class="card" role="table">
    <div class="row head" role="row">
      <span class="c-check"></span><span data-i18n="orders.name"></span><span class="c-qty" data-i18n="orders.qty"></span><span data-i18n="orders.message"></span>
    </div>
    <div class="rows" role="rowgroup"></div>
  </div>`)

const rowView = template(`
  <div class="slide" role="presentation">
    <div class="row" role="row">
      <label class="c-check"><input type="checkbox"><span class="box"></span></label>
      <span class="who">
        <span class="name"><span class="n"></span><em class="tag" hidden> · <span data-i18n="orders.cancelled"></span></em><em class="pend" hidden> · <span data-i18n="orders.pending"></span></em></span>
        <time class="time"></time>
      </span>
      <span class="c-qty"></span>
      <span class="msg"></span>
    </div>
  </div>`)

const linesView = template(`<ul class="msg lines"></ul>`)
const lineView = template(`<li><b class="delta"></b> <span class="text"></span> <time class="time"></time></li>`)
const micView = template(`<span class="by-voice" role="img"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4"/></svg></span>`)

export const HIGHLIGHT_MS = 2_500 // Highlight_Time (docs/specs/orders design)

export class BpbOrderTable extends HTMLElement {
  private orders: Order[] = []
  private disabled = false
  private hl: string | null = null
  private hlScrolled = false
  private hlTimer: ReturnType<typeof setTimeout> | undefined
  private off: (() => void) | null = null
  private readonly rerender = () => this.render()

  set data({ orders, disabled }: { orders: Order[]; disabled: boolean }) {
    this.orders = orders
    this.disabled = disabled
    if (this.isConnected) this.render()
  }

  /** Called with the order id when its checkbox changes. */
  onToggle: (id: string) => void = () => {}

  connectedCallback() {
    this.replaceChildren(tableView())
    const rows = $('.rows', this)
    rows.addEventListener('change', (e) => {
      const row = (e.target as HTMLElement).closest<HTMLElement>('.row')
      if (row?.dataset.id) this.onToggle(row.dataset.id)
    })
    rows.addEventListener('click', (e) => { // a tap on the text expands it (row-commands may swallow it)
      const target = e.target as HTMLElement
      if (target.closest('.c-check, button')) return
      target.closest('.row')?.classList.toggle('open')
    })
    this.off = on<{ orderId: string }>(EVENTS.orderChanged, (d) => this.highlight(d.orderId))
    locale.addEventListener('change', this.rerender)
    this.render()
  }

  disconnectedCallback() {
    this.off?.()
    clearTimeout(this.hlTimer)
    locale.removeEventListener('change', this.rerender)
  }

  /** Highlight a row for 2.5 s and bring it into view, also when it arrives after the event (R8). */
  highlight(id: string) {
    this.hl = id
    this.hlScrolled = false
    clearTimeout(this.hlTimer)
    this.hlTimer = setTimeout(() => { this.hl = null; this.applyHighlight() }, HIGHLIGHT_MS)
    this.applyHighlight()
  }

  private applyHighlight() {
    for (const row of this.querySelectorAll<HTMLElement>('.rows .row')) {
      const lit = row.dataset.id === this.hl
      row.classList.toggle('hl', lit)
      if (lit && !this.hlScrolled) {
        this.hlScrolled = true
        row.scrollIntoView({ block: 'center', behavior: 'smooth' })
      }
    }
  }

  render() {
    applyI18n(this)
    $('[role=table]', this).setAttribute('aria-label', t('orders.label'))
    renderList($('.rows', this), this.orders, (o) => o.id, () => rowView(), (slide, o) => this.updateRow(slide, o))
    this.applyHighlight()
  }

  private updateRow(slide: HTMLElement, o: Order) {
    const row = $('.row', slide)
    const cancelled = isCancelled(o)
    slide.dataset.slide = o.id
    Object.assign(row.dataset, { id: o.id, name: o.customer_name, quantity: String(o.quantity), delivered: String(o.delivered) })
    row.classList.toggle('done', o.delivered)
    row.classList.toggle('cancelled', cancelled)
    applyI18n(row)

    const box = $<HTMLInputElement>('input', row)
    box.checked = o.delivered
    box.disabled = this.disabled || cancelled
    box.setAttribute('aria-label', t('orders.markDelivered', { name: o.customer_name }))

    $('.n', row).textContent = o.customer_name
    $('.tag', row).hidden = !cancelled
    $('.pend', row).hidden = !o.pending
    const time = $<HTMLTimeElement>('.who > .time', row)
    time.dateTime = o.placed_at
    time.textContent = formatTime(o.placed_at)
    $('.c-qty', row).textContent = String(o.quantity)

    // The message cell has no state of its own, so it is rebuilt.
    const old = $('.msg', row)
    if (showLines(o)) {
      const list = linesView()
      for (const l of o.lines) {
        const li = lineView()
        if (l.source === 'voice') {
          const mic = micView()
          mic.setAttribute('aria-label', t('orders.voice'))
          li.prepend(mic)
        }
        const delta = $('.delta', li)
        delta.textContent = lineLabel(l)
        delta.classList.add(l.op)
        $('.text', li).textContent = l.message
        const at = $<HTMLTimeElement>('.time', li)
        at.dateTime = l.placed_at
        at.textContent = formatTime(l.placed_at)
        list.append(li)
      }
      old.replaceWith(list)
    } else {
      const span = document.createElement('span')
      span.className = 'msg'
      span.textContent = o.lines[0]?.message ?? ''
      old.replaceWith(span)
    }
  }
}
customElements.define('bpb-order-table', BpbOrderTable)
