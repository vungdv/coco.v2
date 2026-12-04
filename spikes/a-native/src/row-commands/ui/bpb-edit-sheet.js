// Sửa sheet (docs/specs/row-commands R2): a native <dialog> with a stepper. Escape and the backdrop close it.
import { $, $btn, template } from '../../shared/dom.js'
import { applyI18n, locale, t } from '../../shared/i18n/index.js'
import { canSave, clampQuantity, MAX_QUANTITY } from '../domain/row-commands.js'

const view = template(`
  <dialog class="sheet-dialog" aria-labelledby="edit-title">
    <section class="sheet" tabindex="-1">
      <h2 id="edit-title" class="sheet-title"><span class="name"></span> <small></small></h2>
      <div class="stepper">
        <button type="button" class="step less" data-i18n-label="row.less">−</button>
        <input class="qty-input" type="number" inputmode="numeric" min="0" max="${MAX_QUANTITY}" data-i18n-label="row.quantity">
        <button type="button" class="step more" data-i18n-label="row.more">+</button>
      </div>
      <p class="preview" aria-live="polite"></p>
      <div class="sheet-actions">
        <button type="button" class="btn ghost close" data-i18n="row.close"></button>
        <button type="button" class="btn primary save" data-i18n="row.save"></button>
      </div>
    </section>
  </dialog>`)

export class BpbEditSheet extends HTMLElement {
  /** @type {{ id: string, customer_name: string, quantity: number } | null} */
  order = null
  n = 0
  #disabled = false
  /** Called with the new number when the chef saves. */
  onSave = (/** @type {number} */ _n) => {}
  #render = () => this.render()

  set disabled(v) { if (v !== this.#disabled) { this.#disabled = v; this.render() } }
  get disabled() { return this.#disabled }

  connectedCallback() {
    this.replaceChildren(view())
    const dialog = this.#dialog
    const input = this.#input
    this.querySelector('.less')?.addEventListener('click', () => this.#set(this.n - 1))
    this.querySelector('.more')?.addEventListener('click', () => this.#set(this.n + 1))
    this.querySelector('.close')?.addEventListener('click', () => this.close())
    this.querySelector('.save')?.addEventListener('click', () => this.#save())
    input.addEventListener('input', () => this.#set(Number(input.value), false))
    input.addEventListener('focus', () => input.select())
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') this.#save() })
    dialog.addEventListener('click', (e) => { if (e.target === dialog) this.close() }) // the backdrop
    dialog.addEventListener('close', () => { this.order = null })
    locale.addEventListener('change', this.#render)
  }
  disconnectedCallback() { locale.removeEventListener('change', this.#render) }

  get #dialog() { return /** @type {HTMLDialogElement} */ (this.querySelector('dialog')) }
  get #input() { return /** @type {HTMLInputElement} */ (this.querySelector('input')) }

  /** @param {{ id: string, customer_name: string, quantity: number }} order */
  open(order) {
    this.order = order
    this.n = order.quantity
    this.render()
    this.#dialog.showModal()
    $('.sheet', this).focus()
  }

  close() { if (this.#dialog.open) this.#dialog.close() }

  #set(/** @type {number} */ n, writeInput = true) {
    this.n = clampQuantity(n)
    if (writeInput) this.#input.value = String(this.n)
    this.render(false)
  }

  #save() {
    if (!this.order || this.#disabled || !canSave(this.n, this.order.quantity)) return
    this.onSave(clampQuantity(this.n))
  }

  render(writeInput = true) {
    if (!this.order) return
    applyI18n(this)
    const total = this.order.quantity
    $('.name', this).textContent = this.order.customer_name
    $('.sheet-title small', this).textContent = `· ${t('row.current', { quantity: total })}`
    if (writeInput) this.#input.value = String(this.n)
    $btn('.less', this).disabled = this.n <= 0
    $btn('.more', this).disabled = this.n >= MAX_QUANTITY
    $('.preview', this).textContent = this.n === total ? ' '
      : this.n === 0 ? t('row.previewZero') : t('row.preview', { quantity: this.n, before: total })
    $btn('.save', this).disabled = this.#disabled || !canSave(this.n, total)
  }
}
customElements.define('bpb-edit-sheet', BpbEditSheet)
