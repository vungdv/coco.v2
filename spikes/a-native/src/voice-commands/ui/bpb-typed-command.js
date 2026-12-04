// Fallback when the microphone is not allowed (docs/specs/voice-commands R2.1, R2.2): type the command instead.
import { formatShortDay } from '../../shared/date.js'
import { $, $btn, template } from '../../shared/dom.js'
import { applyI18n, locale, t, tag } from '../../shared/i18n/index.js'
import { MAX_TRANSCRIPT } from '../domain/voice.js'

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
  /** @type {import('../store.js').VoiceStore} */
  store
  open = false
  #render = () => this.render()

  connectedCallback() {
    this.replaceChildren(view())
    const form = /** @type {HTMLFormElement} */ (this.querySelector('form'))
    const input = this.#input
    $btn('.talkbar', this).addEventListener('click', () => this.#toggle(!this.open))
    $btn('.cancel', this).addEventListener('click', () => this.#toggle(false))
    form.addEventListener('keydown', (e) => { if (e.key === 'Escape') this.#toggle(false) })
    input.addEventListener('input', this.#render)
    form.addEventListener('submit', (e) => {
      e.preventDefault()
      if (!input.value.trim() || !navigator.onLine) return
      this.store.send(input.value, this.store.date) // R2.2: the same way as a spoken command
      input.value = ''
      this.#toggle(false)
    })
    locale.addEventListener('change', this.#render)
    window.addEventListener('online', this.#render)
    window.addEventListener('offline', this.#render)
    this.render()
  }

  disconnectedCallback() {
    locale.removeEventListener('change', this.#render)
    window.removeEventListener('online', this.#render)
    window.removeEventListener('offline', this.#render)
  }

  get #input() { return /** @type {HTMLInputElement} */ (this.querySelector('input')) }

  #toggle(/** @type {boolean} */ open) {
    this.open = open
    this.render()
    if (open) this.#input.focus()
  }

  render() {
    applyI18n(this)
    const offline = !navigator.onLine
    const form = /** @type {HTMLFormElement} */ (this.querySelector('form'))
    form.hidden = !this.open
    $('.day', this).textContent = formatShortDay(this.store.date, tag())
    this.#input.placeholder = t('voice.example')
    $btn('.send', this).disabled = offline || !this.#input.value.trim()
    const bar = $btn('.talkbar', this)
    bar.disabled = offline
    bar.setAttribute('aria-expanded', String(this.open))
  }
}
customElements.define('bpb-typed-command', BpbTypedCommand)
