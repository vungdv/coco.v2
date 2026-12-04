// Result bar for row commands (docs/specs/row-commands R5): Sending… → ✓ (fades) or ⚠ (stays until ✕).
import { formatTime } from '../../shared/date.ts'
import { $, renderList, template } from '../../shared/dom.ts'
import { emit, EVENTS } from '../../shared/events.ts'
import { locale, t } from '../../shared/i18n/index.ts'
import { rowResultText, type RowResult } from '../domain/row-commands.ts'
import type { RowCommandsStore } from '../store.ts'

const listView = template(`<div class="results" role="status"></div>`)
const itemView = template(`
  <div class="res">
    <span class="icon" aria-hidden="true"></span><span class="spin" aria-hidden="true"></span>
    <span class="body"></span>
    <button type="button" class="act" hidden>✕</button>
  </div>`)
const ICON = { sending: '', done: '✓', failed: '⚠' } as const
const canShow = (r: RowResult) => r.state === 'done' && r.op !== 'delete'

export class BpbRowResults extends HTMLElement {
  store!: RowCommandsStore
  private readonly rerender = () => this.render()

  connectedCallback() {
    this.replaceChildren(listView())
    this.addEventListener('click', (e) => {
      const target = e.target as HTMLElement
      const item = target.closest<HTMLElement>('.res')
      if (!item?.dataset.key) return
      if (target.closest('.act')) this.store.dismiss(item.dataset.key)
      else if (target.closest('button.body') && item.dataset.orderId) emit(EVENTS.orderChanged, { orderId: item.dataset.orderId })
    })
    this.store.addEventListener('change', this.rerender)
    locale.addEventListener('change', this.rerender)
    this.render()
  }
  disconnectedCallback() {
    this.store.removeEventListener('change', this.rerender)
    locale.removeEventListener('change', this.rerender)
  }

  render() {
    const box = $('.results', this)
    const results = this.store.results
    box.hidden = !results.length
    renderList(box, results, (r) => r.id, () => itemView(), (el, r) => {
      el.className = `res ${r.state}`
      el.dataset.orderId = r.orderId
      $('.icon', el).textContent = ICON[r.state]
      $('.icon', el).hidden = !ICON[r.state]
      $('.spin', el).hidden = r.state !== 'sending'
      const close = $<HTMLButtonElement>('.act', el)
      close.hidden = r.state !== 'failed'
      close.setAttribute('aria-label', t('voice.close'))
      const text = rowResultText(r, t)
      // The store ticks every 500 ms; rebuild only on a real change, or a tap could hit a replaced button.
      const sig = JSON.stringify([text, r.at, canShow(r)])
      if (el.dataset.sig === sig) return
      el.dataset.sig = sig
      const body = document.createElement(canShow(r) ? 'button' : 'span')
      body.className = 'body'
      if (body instanceof HTMLButtonElement) body.type = 'button'
      const title = document.createElement('span')
      title.className = 'title'
      title.textContent = text.title
      const small = document.createElement('small')
      small.textContent = [text.detail, formatTime(r.at)].filter(Boolean).join(' · ')
      body.append(title, small)
      $('.body', el).replaceWith(body)
    })
  }
}
customElements.define('bpb-row-results', BpbRowResults)
