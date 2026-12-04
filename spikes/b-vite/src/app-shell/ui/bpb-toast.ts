// Toast (docs/specs/app-shell R5): any feature sends bpb:toast { key }; shown for TOAST_MS, a new one replaces it.
import { EVENTS, on } from '../../shared/events.ts'
import { t, type MessageKey } from '../../shared/i18n/index.ts'

export const TOAST_MS = 3_500 // Toast_Time (docs/specs/app-shell design)

export class BpbToast extends HTMLElement {
  private timer: ReturnType<typeof setTimeout> | undefined
  private off: (() => void) | null = null

  connectedCallback() {
    const box = document.createElement('div')
    box.className = 'toast'
    box.setAttribute('role', 'status')
    box.hidden = true
    this.replaceChildren(box)
    this.off = on<{ key: MessageKey }>(EVENTS.toast, (d) => {
      box.textContent = t(d.key)
      box.hidden = false
      clearTimeout(this.timer)
      this.timer = setTimeout(() => { box.hidden = true }, TOAST_MS)
    })
  }
  disconnectedCallback() { this.off?.(); clearTimeout(this.timer) }
}
customElements.define('bpb-toast', BpbToast)
