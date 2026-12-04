// Walk-in dialog (docs/specs/walk-in R2–R4): one native <dialog> showing the question, the list, or a form.
// The content is rebuilt only when the step changes, so typed values survive a failed save (R4.3).
import { formatShortDay } from '../../shared/date.ts'
import { $, template } from '../../shared/dom.ts'
import { applyI18n, locale, t, tag, type MessageKey } from '../../shared/i18n/index.ts'
import { cleanName } from '../domain/name-match.ts'
import { clampQuantity, MAX_QUANTITY, type WalkInState } from '../domain/walk-in.ts'
import type { WalkInStore } from '../store.ts'

const dialogView = template<HTMLDialogElement>(`<dialog class="sheet-dialog" aria-labelledby="walkin-title"></dialog>`)
const STEPPER = `
  <div class="stepper">
    <button type="button" class="step less" data-i18n-label="row.less">−</button>
    <input class="qty-input" type="number" inputmode="numeric" max="${MAX_QUANTITY}" data-i18n-label="row.quantity">
    <button type="button" class="step more" data-i18n-label="row.more">+</button>
  </div>`
const ACTIONS = `
  <p class="sheet-error" role="alert" hidden></p>
  <div class="sheet-actions">
    <button type="button" class="btn ghost close" data-i18n="walkin.cancel"></button>
    <button type="button" class="btn primary save" data-i18n="row.save"></button>
  </div>`
const newView = template(`
  <section class="sheet" tabindex="-1">
    <h2 id="walkin-title" class="sheet-title"><span data-i18n="walkin.title"></span> <small class="date"></small></h2>
    <input class="name-input" type="text" maxlength="100" autocomplete="off" data-i18n-label="walkin.name">
    ${STEPPER}${ACTIONS}
  </section>`)
const editView = template(`
  <section class="sheet" tabindex="-1">
    <h2 id="walkin-title" class="sheet-title"><span class="name"></span> <small class="current"></small></h2>
    <p class="sheet-date date"></p>
    ${STEPPER}
    <p class="preview" aria-live="polite"></p>
    ${ACTIONS}
  </section>`)
const askView = template(`
  <section class="sheet" tabindex="-1">
    <h2 id="walkin-title" class="sheet-title"></h2>
    <p class="sheet-date date"></p>
    <div class="choices" hidden></div>
    <div class="sheet-actions">
      <button type="button" class="btn ghost again" data-i18n="walkin.again"></button>
      <button type="button" class="btn primary yes" data-i18n="walkin.yes"></button>
    </div>
  </section>`)

const ERRORS: Record<NonNullable<WalkInState['error']>, MessageKey> = {
  network: 'row.sendFailed', conflict: 'row.conflict', not_open: 'row.notOpen',
}

export class BpbWalkIn extends HTMLElement {
  store!: WalkInStore
  n = 1
  private shown = '' // the step on show
  private readonly rerender = () => this.render()

  connectedCallback() {
    this.replaceChildren(dialogView())
    const dialog = this.dialog
    dialog.addEventListener('click', (e) => { if (e.target === dialog) this.close() }) // the backdrop (R3.9)
    dialog.addEventListener('cancel', (e) => { e.preventDefault(); this.close() })   // Escape
    this.store.addEventListener('change', this.rerender)
    locale.addEventListener('change', this.rerender)
    window.addEventListener('online', this.rerender)
    window.addEventListener('offline', this.rerender)
  }

  disconnectedCallback() {
    this.store.removeEventListener('change', this.rerender)
    locale.removeEventListener('change', this.rerender)
    window.removeEventListener('online', this.rerender)
    window.removeEventListener('offline', this.rerender)
  }

  private get dialog() { return $<HTMLDialogElement>('dialog', this) }
  private get flow() { return this.store.flow }
  private get nameInput() { return this.querySelector<HTMLInputElement>('.name-input') }

  /** Closing can't undo a request already sent, so it waits for the answer. */
  private close() { if (!this.store.state?.saving) this.flow.close() }

  render() {
    const s = this.store.state
    const dialog = this.dialog
    if (!s) {
      this.shown = ''
      if (dialog.open) dialog.close()
      return
    }
    const step = s.step
    const key = step.kind === 'new' ? 'new' : step.kind === 'pick' ? `pick:${step.orders.map((o) => o.id)}` : `${step.kind}:${step.order.id}`
    if (key !== this.shown) {
      this.shown = key
      dialog.replaceChildren(this.build(s))
    }
    applyI18n(dialog)
    this.update(s)
    if (!dialog.open) {
      dialog.showModal()
      $('.sheet', dialog).focus()
    }
  }

  private build(s: WalkInState): HTMLElement {
    const step = s.step
    if (step.kind === 'confirm' || step.kind === 'pick') {
      const box = askView()
      $('.again', box).addEventListener('click', () => this.flow.close()) // R2.6
      if (step.kind === 'confirm') {
        $('.yes', box).addEventListener('click', () => this.flow.choose(step.order)) // R2.5
      } else {
        $('.yes', box).hidden = true
        const choices = $('.choices', box)
        choices.hidden = false
        for (const o of step.orders) { // R2.4
          const b = document.createElement('button')
          b.type = 'button'
          b.className = 'btn ghost choice'
          b.dataset.id = o.id
          b.addEventListener('click', () => this.flow.choose(o))
          choices.append(b)
        }
        choices.append($('.again', box))
      }
      return box
    }
    const box = step.kind === 'new' ? newView() : editView()
    const min = step.kind === 'new' ? 1 : 0 // R3.2, R3.3
    this.n = step.kind === 'new' ? 1 : clampQuantity(step.order.quantity, 0)
    const input = $<HTMLInputElement>('.qty-input', box)
    input.min = String(min)
    input.value = String(this.n)
    const setN = (n: number, write = true) => {
      this.n = clampQuantity(n, min)
      if (write) input.value = String(this.n)
      this.render()
    }
    $('.less', box).addEventListener('click', () => setN(this.n - 1))
    $('.more', box).addEventListener('click', () => setN(this.n + 1))
    input.addEventListener('input', () => setN(Number(input.value), false))
    input.addEventListener('focus', () => input.select())
    const save = () => {
      if ($<HTMLButtonElement>('.save', box).disabled) return
      if (this.store.state?.step.kind === 'new') this.flow.saveNew(this.nameInput?.value ?? '', this.n)
      else this.flow.saveEdit(this.n)
    }
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') save() })
    $('.save', box).addEventListener('click', save)
    $('.close', box).addEventListener('click', () => this.close())
    if (step.kind === 'new') {
      const name = $<HTMLInputElement>('.name-input', box)
      name.value = step.name
      name.addEventListener('input', this.rerender)
      name.addEventListener('keydown', (e) => { if (e.key === 'Enter') save() })
    }
    return box
  }

  private update(s: WalkInState) {
    const dialog = this.dialog
    const step = s.step
    const date = formatShortDay(s.date, tag())
    for (const el of dialog.querySelectorAll('.date')) el.textContent = step.kind === 'new' ? `· ${date}` : date

    if (step.kind === 'confirm' || step.kind === 'pick') {
      $('.sheet-title', dialog).textContent = step.kind === 'pick' ? t('walkin.many')
        : t(step.order.quantity > 0 ? 'walkin.exists' : 'walkin.existsCancelled', // R2.2, R2.3
          { name: step.order.customer_name, quantity: step.order.quantity })
      if (step.kind === 'pick') {
        for (const b of dialog.querySelectorAll<HTMLButtonElement>('.choice')) {
          const o = step.orders.find((x) => x.id === b.dataset.id)
          if (o) b.textContent = t('walkin.choice', { name: o.customer_name, quantity: o.quantity })
        }
      }
      return
    }

    const off = !navigator.onLine || s.saving
    const min = step.kind === 'new' ? 1 : 0
    $<HTMLButtonElement>('.less', dialog).disabled = off || this.n <= min
    $<HTMLButtonElement>('.more', dialog).disabled = off || this.n >= MAX_QUANTITY
    const error = $('.sheet-error', dialog)
    error.hidden = !s.error
    if (s.error) error.textContent = t(ERRORS[s.error]) // R4.3
    const save = $<HTMLButtonElement>('.save', dialog)
    save.textContent = t(s.saving ? 'row.sending' : 'row.save')
    if (step.kind === 'new') {
      save.disabled = off || !cleanName(this.nameInput?.value ?? '') // R3.4
      return
    }
    const total = step.order.quantity
    $('.name', dialog).textContent = step.order.customer_name // R3.3: the name is fixed
    $('.current', dialog).textContent = `· ${t('row.current', { quantity: total })}`
    $('.preview', dialog).textContent = this.n === total ? ' '
      : this.n === 0 ? t('row.previewZero') : t('row.preview', { quantity: this.n, before: total })
    save.disabled = off || this.n === total
  }
}
customElements.define('bpb-walk-in', BpbWalkIn)
