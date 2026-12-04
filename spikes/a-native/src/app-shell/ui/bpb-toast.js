// Toast (docs/specs/app-shell R5): any feature sends bpb:toast { key }; shown for TOAST_MS, a new one replaces it.
import { EVENTS, on } from '../../shared/events.js'
import { t } from '../../shared/i18n/index.js'

export const TOAST_MS = 3_500 // Toast_Time (docs/specs/app-shell design)

export class BpbToast extends HTMLElement {
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  #timer
  /** @type {(() => void) | null} */
  #off = null

  connectedCallback() {
    const box = document.createElement('div')
    box.className = 'toast'
    box.setAttribute('role', 'status')
    box.hidden = true
    this.replaceChildren(box)
    this.#off = on(EVENTS.toast, (/** @type {{ key: import('../../shared/i18n/index.js').MessageKey }} */ d) => {
      box.textContent = t(d.key)
      box.hidden = false
      clearTimeout(this.#timer)
      this.#timer = setTimeout(() => { box.hidden = true }, TOAST_MS)
    })
  }
  disconnectedCallback() { this.#off?.(); clearTimeout(this.#timer) }
}
customElements.define('bpb-toast', BpbToast)
