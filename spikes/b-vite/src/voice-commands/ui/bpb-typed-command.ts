// Fallback when the microphone is not allowed (docs/specs/voice-commands R2.1, R2.2): type the command instead.
import { formatShortDay } from '../../shared/date.ts'
import { $, template } from '../../shared/dom.ts'
import { applyI18n, locale, t, tag } from '../../shared/i18n/index.ts'
import { MAX_TRANSCRIPT } from '../domain/voice.ts'
import type { VoiceStore } from '../store.ts'

const view = template(`
  <div class="talk">
    <form class="bubble" hidden>
      <span class="hint" data-i18n="voice.micDenied"></span>
      <label class="typed">
        <span class="eyebrow"><span data-i18n="voice.typeLabel"></span> · <span class="day"></span></span>
        <input name="command" maxlength="${MAX_TRANSCRIPT}" autocomplete="off">
      </label>
      <span class="actions">
        <button type="button" class="btn cancel" data-i18n="voice.cancel"></button>
        <button type="submit" class="btn primary send" data-i18n="voice.send"></button>
      </span>
    </form>
    <button type="button" class="talkbar" aria-expanded="false">
      <span class="mic"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4"/></svg></span><span data-i18n="voice.type"></span>
    </button>
  </div>`)

export class BpbTypedCommand extends HTMLElement {
  store!: VoiceStore
  open = false
  private readonly rerender = () => this.render()

  connectedCallback() {
    this.replaceChildren(view())
    const form = $<HTMLFormElement>('form', this)
    const input = this.input
    $('.talkbar', this).addEventListener('click', () => this.toggle(!this.open))
    $('.cancel', this).addEventListener('click', () => this.toggle(false))
    form.addEventListener('keydown', (e) => { if (e.key === 'Escape') this.toggle(false) })
    input.addEventListener('input', this.rerender)
    form.addEventListener('submit', (e) => {
      e.preventDefault()
      if (!input.value.trim() || !navigator.onLine) return
      this.store.send(input.value, this.store.date) // R2.2: the same way as a spoken command
      input.value = ''
      this.toggle(false)
    })
    locale.addEventListener('change', this.rerender)
    window.addEventListener('online', this.rerender)
    window.addEventListener('offline', this.rerender)
    this.render()
  }

  disconnectedCallback() {
    locale.removeEventListener('change', this.rerender)
    window.removeEventListener('online', this.rerender)
    window.removeEventListener('offline', this.rerender)
  }

  private get input() { return $<HTMLInputElement>('input', this) }

  private toggle(open: boolean) {
    this.open = open
    this.render()
    if (open) this.input.focus()
  }

  render() {
    applyI18n(this)
    const offline = !navigator.onLine
    $('form', this).hidden = !this.open
    $('.day', this).textContent = formatShortDay(this.store.date, tag())
    this.input.placeholder = t('voice.example')
    $<HTMLButtonElement>('.send', this).disabled = offline || !this.input.value.trim()
    const bar = $<HTMLButtonElement>('.talkbar', this)
    bar.disabled = offline
    bar.setAttribute('aria-expanded', String(this.open))
  }
}
customElements.define('bpb-typed-command', BpbTypedCommand)
