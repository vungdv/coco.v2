// Voice command results (docs/specs/voice-commands R3): Sending… → Assistant is working… → ✓ (fades) or ⚠ (stays until ✕).
// A command the Assistant hasn't picked up offers "Drop".
import { formatTime } from '../../shared/date.ts'
import { $, renderList, template } from '../../shared/dom.ts'
import { locale, t } from '../../shared/i18n/index.ts'
import { resultText, type Entry, type View } from '../domain/voice.ts'
import type { VoiceStore } from '../store.ts'

const listView = template(`<div class="results voice-results" role="status"></div>`)
const itemView = template(`
  <div class="res">
    <span class="icon" aria-hidden="true"></span><span class="spin" aria-hidden="true"></span>
    <span class="body"></span>
    <button type="button" class="act" hidden></button>
  </div>`)
const ICON: Record<View, string> = { sending: '', processing: '', unclaimed: '◷', done: '✓', failed: '⚠', send_failed: '⚠' }
const canShow = (r: Entry) => r.view === 'done' && r.result?.op !== 'delete' && !!r.result?.order_id

export class BpbVoiceResults extends HTMLElement {
  store!: VoiceStore
  private readonly rerender = () => this.render()

  connectedCallback() {
    this.replaceChildren(listView())
    this.addEventListener('click', (e) => {
      const target = e.target as HTMLElement
      const item = target.closest<HTMLElement>('.res')
      const entry = this.store.results.find((r) => r.id === item?.dataset.key)
      if (!entry) return
      if (target.closest('.act')) this.store.dismiss(entry.id) // R3.3, R3.5
      else if (target.closest('button.body')) this.store.show(entry) // R3.6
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
      el.className = `res ${r.view}`
      $('.icon', el).textContent = ICON[r.view]
      $('.icon', el).hidden = !ICON[r.view]
      $('.spin', el).hidden = !!ICON[r.view]
      const act = $<HTMLButtonElement>('.act', el)
      const drop = r.view === 'unclaimed'
      act.hidden = !drop && r.view !== 'failed' && r.view !== 'send_failed'
      act.textContent = drop ? t('voice.drop') : '✕'
      if (drop) act.removeAttribute('aria-label')
      else act.setAttribute('aria-label', t('voice.close'))
      const text = resultText(r, r.view, t)
      // The store ticks often; rebuild only on a real change, or a tap could hit a replaced button.
      const sig = JSON.stringify([text, r.shownAt, canShow(r)])
      if (el.dataset.sig === sig) return
      el.dataset.sig = sig
      const body = document.createElement(canShow(r) ? 'button' : 'span')
      body.className = 'body'
      if (body instanceof HTMLButtonElement) body.type = 'button'
      const title = document.createElement('span')
      title.className = 'title'
      title.textContent = text.title
      const small = document.createElement('small')
      small.textContent = `${text.detail} · ${formatTime(r.shownAt)}`
      body.append(title, small)
      $('.body', el).replaceWith(body)
    })
  }
}
customElements.define('bpb-voice-results', BpbVoiceResults)
