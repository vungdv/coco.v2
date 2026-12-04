// Walk-in dialog (docs/specs/walk-in R2–R4): one native <dialog> showing the question, the list, or a form.
// The content is rebuilt only when the step changes, so typed values survive a failed save (R4.3).
import { formatShortDay } from '../../shared/date.js'
import { $, $btn, template } from '../../shared/dom.js'
import { applyI18n, locale, t, tag } from '../../shared/i18n/index.js'
import { cleanName } from '../domain/name-match.js'
import { clampQuantity, MAX_QUANTITY } from '../domain/walk-in.js'

/** @typedef {import('../domain/walk-in.js').WalkInState} WalkInState */
/** @typedef {import('../domain/walk-in.js').Existing} Existing */

const dialogView = template(`<dialog class="sheet-dialog" aria-labelledby="walkin-title"></dialog>`)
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

/** @type {Record<NonNullable<WalkInState['error']>, import('../../shared/i18n/index.js').MessageKey>} */
const ERRORS = { network: 'row.sendFailed', conflict: 'row.conflict', not_open: 'row.notOpen' }

export class BpbWalkIn extends HTMLElement {
  /** @type {import('../store.js').WalkInStore} */
  store
  n = 1
  #shown = '' // the step on show
  #render = () => this.render()

  connectedCallback() {
    this.replaceChildren(dialogView())
    const dialog = this.#dialog
    dialog.addEventListener('click', (e) => { if (e.target === dialog) this.#close() }) // the backdrop (R3.9)
    dialog.addEventListener('cancel', (e) => { e.preventDefault(); this.#close() })   // Escape
    this.store.addEventListener('change', this.#render)
    locale.addEventListener('change', this.#render)
    window.addEventListener('online', this.#render)
    window.addEventListener('offline', this.#render)
  }

  disconnectedCallback() {
    this.store.removeEventListener('change', this.#render)
    locale.removeEventListener('change', this.#render)
    window.removeEventListener('online', this.#render)
    window.removeEventListener('offline', this.#render)
  }

  get #dialog() { return /** @type {HTMLDialogElement} */ (this.querySelector('dialog')) }
  get #flow() { return this.store.flow }

  /** Closing can't undo a request already sent, so it waits for the answer. */
  #close() { if (!this.store.state?.saving) this.#flow.close() }

  render() {
    const s = this.store.state
    const dialog = this.#dialog
    if (!s) {
      this.#shown = ''
      if (dialog.open) dialog.close()
      return
    }
    const step = s.step
    const key = step.kind === 'new' ? 'new' : step.kind === 'pick' ? `pick:${step.orders.map((o) => o.id)}` : `${step.kind}:${step.order.id}`
    if (key !== this.#shown) {
      this.#shown = key
      dialog.replaceChildren(this.#build(s))
    }
    applyI18n(dialog)
    this.#update(s)
    if (!dialog.open) {
      dialog.showModal()
      $('.sheet', dialog).focus()
    }
  }

  /** @param {WalkInState} s */
  #build(s) {
    const step = s.step
    if (step.kind === 'confirm' || step.kind === 'pick') {
      const box = askView()
      $btn('.again', box).addEventListener('click', () => this.#flow.close()) // R2.6
      if (step.kind === 'confirm') {
        $btn('.yes', box).addEventListener('click', () => this.#flow.choose(step.order)) // R2.5
      } else {
        $btn('.yes', box).hidden = true
        const choices = $('.choices', box)
        choices.hidden = false
        for (const o of step.orders) { // R2.4
          const b = document.createElement('button')
          b.type = 'button'
          b.className = 'btn ghost choice'
          b.dataset.id = o.id
          b.addEventListener('click', () => this.#flow.choose(o))
          choices.append(b)
        }
        choices.append($btn('.again', box))
      }
      return box
    }
    const box = step.kind === 'new' ? newView() : editView()
    const min = step.kind === 'new' ? 1 : 0 // R3.2, R3.3
    this.n = step.kind === 'new' ? 1 : clampQuantity(step.order.quantity, 0)
    const input = /** @type {HTMLInputElement} */ ($('.qty-input', box))
    input.min = String(min)
    input.value = String(this.n)
    const setN = (/** @type {number} */ n, write = true) => {
      this.n = clampQuantity(n, min)
      if (write) input.value = String(this.n)
      this.render()
    }
    $btn('.less', box).addEventListener('click', () => setN(this.n - 1))
    $btn('.more', box).addEventListener('click', () => setN(this.n + 1))
    input.addEventListener('input', () => setN(Number(input.value), false))
    input.addEventListener('focus', () => input.select())
    const save = () => {
      if ($btn('.save', box).disabled) return
      const st = this.store.state
      if (st?.step.kind === 'new') this.#flow.saveNew(this.#nameInput?.value ?? '', this.n)
      else this.#flow.saveEdit(this.n)
    }
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') save() })
    $btn('.save', box).addEventListener('click', save)
    $btn('.close', box).addEventListener('click', () => this.#close())
    if (step.kind === 'new') {
      const name = /** @type {HTMLInputElement} */ ($('.name-input', box))
      name.value = step.name
      name.addEventListener('input', this.#render)
      name.addEventListener('keydown', (e) => { if (e.key === 'Enter') save() })
    }
    return box
  }

  get #nameInput() { return /** @type {HTMLInputElement | null} */ (this.querySelector('.name-input')) }

  /** @param {WalkInState} s */
  #update(s) {
    const dialog = this.#dialog
    const step = s.step
    const date = formatShortDay(s.date, tag())
    for (const el of dialog.querySelectorAll('.date')) el.textContent = step.kind === 'new' ? `· ${date}` : date

    if (step.kind === 'confirm' || step.kind === 'pick') {
      const title = $('.sheet-title', dialog)
      title.textContent = step.kind === 'pick' ? t('walkin.many')
        : t(step.order.quantity > 0 ? 'walkin.exists' : 'walkin.existsCancelled', // R2.2, R2.3
          { name: step.order.customer_name, quantity: step.order.quantity })
      if (step.kind === 'pick') {
        for (const b of /** @type {NodeListOf<HTMLButtonElement>} */ (dialog.querySelectorAll('.choice'))) {
          const o = /** @type {Existing} */ (step.orders.find((x) => x.id === b.dataset.id))
          b.textContent = t('walkin.choice', { name: o.customer_name, quantity: o.quantity })
        }
      }
      return
    }

    const off = !navigator.onLine || s.saving
    const min = step.kind === 'new' ? 1 : 0
    $btn('.less', dialog).disabled = off || this.n <= min
    $btn('.more', dialog).disabled = off || this.n >= MAX_QUANTITY
    const error = $('.sheet-error', dialog)
    error.hidden = !s.error
    if (s.error) error.textContent = t(ERRORS[s.error]) // R4.3
    const save = $btn('.save', dialog)
    save.textContent = t(s.saving ? 'row.sending' : 'row.save')
    if (step.kind === 'new') {
      save.disabled = off || !cleanName(this.#nameInput?.value ?? '') // R3.4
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
