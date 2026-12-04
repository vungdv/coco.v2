// Sửa sheet (docs/specs/row-commands R2): a native <dialog> with a stepper. Escape and the backdrop close it.
import { $, template } from '../../shared/dom.ts'
import { applyI18n, locale, t } from '../../shared/i18n/index.ts'
import { canSave, clampQuantity, MAX_QUANTITY } from '../domain/row-commands.ts'

type SheetOrder = { id: string; customer_name: string; quantity: number }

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
  order: SheetOrder | null = null
  n = 0
  private off = false
  /** Called with the new number when the chef saves. */
  onSave: (n: number) => void = () => {}
  private readonly rerender = () => this.render()

  set disabled(v: boolean) { if (v !== this.off) { this.off = v; this.render() } }
  get disabled() { return this.off }

  private get dialog() { return $<HTMLDialogElement>('dialog', this) }
  private get input() { return $<HTMLInputElement>('input', this) }

  connectedCallback() {
    this.replaceChildren(view())
    const dialog = this.dialog
    const input = this.input
    $('.less', this).addEventListener('click', () => this.set(this.n - 1))
    $('.more', this).addEventListener('click', () => this.set(this.n + 1))
    $('.close', this).addEventListener('click', () => this.close())
    $('.save', this).addEventListener('click', () => this.save())
    input.addEventListener('input', () => this.set(Number(input.value), false))
    input.addEventListener('focus', () => input.select())
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') this.save() })
    dialog.addEventListener('click', (e) => { if (e.target === dialog) this.close() }) // the backdrop
    dialog.addEventListener('close', () => { this.order = null })
    locale.addEventListener('change', this.rerender)
  }
  disconnectedCallback() { locale.removeEventListener('change', this.rerender) }

  open(order: SheetOrder) {
    this.order = order
    this.n = order.quantity
    this.render()
    this.dialog.showModal()
    $('.sheet', this).focus()
  }

  close() { if (this.dialog.open) this.dialog.close() }

  private set(n: number, writeInput = true) {
    this.n = clampQuantity(n)
    if (writeInput) this.input.value = String(this.n)
    this.render(false)
  }

  private save() {
    if (!this.order || this.off || !canSave(this.n, this.order.quantity)) return
    this.onSave(clampQuantity(this.n))
  }

  render(writeInput = true) {
    if (!this.order) return
    applyI18n(this)
    const total = this.order.quantity
    $('.name', this).textContent = this.order.customer_name
    $('.sheet-title small', this).textContent = `· ${t('row.current', { quantity: total })}`
    if (writeInput) this.input.value = String(this.n)
    $<HTMLButtonElement>('.less', this).disabled = this.n <= 0
    $<HTMLButtonElement>('.more', this).disabled = this.n >= MAX_QUANTITY
    $('.preview', this).textContent = this.n === total ? ' '
      : this.n === 0 ? t('row.previewZero') : t('row.preview', { quantity: this.n, before: total })
    $<HTMLButtonElement>('.save', this).disabled = this.off || !canSave(this.n, total)
  }
}
customElements.define('bpb-edit-sheet', BpbEditSheet)
