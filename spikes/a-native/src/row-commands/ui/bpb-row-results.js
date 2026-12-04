// Result bar for row commands (docs/specs/row-commands R5): Sending… → ✓ (fades) or ⚠ (stays until ✕).
import { formatTime } from '../../shared/date.js'
import { $, renderList, template } from '../../shared/dom.js'
import { emit, EVENTS } from '../../shared/events.js'
import { locale, t } from '../../shared/i18n/index.js'
import { rowResultText } from '../domain/row-commands.js'

/** @typedef {import('../domain/row-commands.js').RowResult} RowResult */

const listView = template(`<div class="results" role="status"></div>`)
const itemView = template(`
  <div class="res">
    <span class="icon" aria-hidden="true"></span><span class="spin" aria-hidden="true"></span>
    <span class="body"></span>
    <button type="button" class="act" hidden>✕</button>
  </div>`)
const ICON = { sending: '', done: '✓', failed: '⚠' }
/** @param {RowResult} r */
const canShow = (r) => r.state === 'done' && r.op !== 'delete'

export class BpbRowResults extends HTMLElement {
  /** @type {import('../store.js').RowCommandsStore} */
  store
  #render = () => this.render()

  connectedCallback() {
    this.replaceChildren(listView())
    this.addEventListener('click', (e) => {
      const target = /** @type {HTMLElement} */ (e.target)
      const item = /** @type {HTMLElement | null} */ (target.closest('.res'))
      if (!item?.dataset.key) return
      if (target.closest('.act')) this.store.dismiss(item.dataset.key)
      else if (target.closest('button.body') && item.dataset.orderId) emit(EVENTS.orderChanged, { orderId: item.dataset.orderId })
    })
    this.store.addEventListener('change', this.#render)
    locale.addEventListener('change', this.#render)
    this.render()
  }
  disconnectedCallback() {
    this.store.removeEventListener('change', this.#render)
    locale.removeEventListener('change', this.#render)
  }

  render() {
    const box = /** @type {HTMLElement} */ (this.querySelector('.results'))
    const results = this.store.results
    box.hidden = !results.length
    renderList(box, results, (r) => r.id, () => itemView(), (el, r) => {
      el.className = `res ${r.state}`
      el.dataset.orderId = r.orderId
      $('.icon', el).textContent = ICON[r.state]
      $('.icon', el).hidden = !ICON[r.state]
      $('.spin', el).hidden = r.state !== 'sending'
      const close = /** @type {HTMLButtonElement} */ (el.querySelector('.act'))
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
