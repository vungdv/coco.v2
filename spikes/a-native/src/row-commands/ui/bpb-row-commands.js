// Slide a row to reveal its commands (docs/specs/row-commands R1–R4).
// It attaches to the orders table without importing it: pointer events are delegated from the document,
// and the order is read from the published row contract (.slide[data-slide] > .row[data-id][data-name]
// [data-quantity][data-delivered]). A MutationObserver keeps the trays in step when rows change.
import { EVENTS, on } from '../../shared/events.js'
import { locale, t } from '../../shared/i18n/index.js'
import { actionsFor, BUTTON_PX, createConfirm, createSwipe } from '../domain/row-commands.js'
import './bpb-edit-sheet.js'

/** @typedef {import('../domain/row-commands.js').RowOp} RowOp */
/** @typedef {{ id: string, customer_name: string, quantity: number, delivered: boolean }} RowOrder */
/**
 * A button another feature adds in front of the tray's own (order-notes adds 🎤 Note). The app shell sets these,
 * so row-commands never imports that feature.
 * @typedef {{ op: RowOp, labelKey: import('../../shared/i18n/index.js').MessageKey, enabled: () => boolean,
 *   onTap: (order: RowOrder) => void }} TrayAction
 */

/** @type {Record<RowOp, import('../../shared/i18n/index.js').MessageKey>} */
const LABEL = { note: 'row.note', set: 'row.edit', cancel: 'row.cancel', delete: 'row.delete' }
/** @type {Record<RowOp, import('../../shared/i18n/index.js').MessageKey>} */
const ARMED = { note: 'row.note', set: 'row.edit', cancel: 'row.confirmCancel', delete: 'row.confirmDelete' }

/** @param {HTMLElement} row @returns {RowOrder} */
const orderOf = (row) => ({
  id: row.dataset.id ?? '',
  customer_name: row.dataset.name ?? '',
  quantity: Number(row.dataset.quantity),
  delivered: row.dataset.delivered === 'true',
})
/** @param {EventTarget | null} t */
const rowOf = (t) => /** @type {HTMLElement | null} */ (t instanceof Element ? t.closest('.slide > .row') : null)
/** @param {RowOrder} o @param {RowOp[]} extra */
const trayWidth = (o, extra) => actionsFor(o, extra).length * BUTTON_PX

/** Text and attributes are only written when they change, so our own writes don't wake the observer forever. */
function setText(/** @type {Element} */ el, /** @type {string} */ text) { if (el.textContent !== text) el.textContent = text }
function setAttr(/** @type {Element} */ el, /** @type {string} */ name, /** @type {string} */ value) {
  if (el.getAttribute(name) !== value) el.setAttribute(name, value)
}

export class BpbRowCommands extends HTMLElement {
  /** @type {import('../store.js').RowCommandsStore} */
  store
  /** @type {TrayAction[]} */
  actions = []
  /** @type {string | null} the order whose tray is open; one at a time */
  #open = null
  /** @type {{ id: string, offset: number } | null} */
  #drag = null
  /** @type {ReturnType<typeof createSwipe> | null} */
  #swipe = null
  /** @type {HTMLElement | null} */
  #swipeRow = null
  #swiped = false // a drag ends with a click: it must not expand the row
  /** @type {string | null} */
  #armed = null
  #confirm = createConfirm((k) => { this.#armed = k; this.sync() })
  /** @type {MutationObserver | null} */
  #observer = null
  /** @type {(() => void)[]} */
  #cleanup = []

  connectedCallback() {
    const sheet = /** @type {import('./bpb-edit-sheet.js').BpbEditSheet} */ (document.createElement('bpb-edit-sheet'))
    sheet.onSave = (n) => {
      const order = sheet.order
      sheet.close()
      if (order) this.store.apply(order, 'set', n)
    }
    this.replaceChildren(sheet)

    /** @param {EventTarget} target @param {string} type @param {EventListener} fn @param {AddEventListenerOptions | boolean} [opts] */
    const listen = (target, type, fn, opts) => {
      target.addEventListener(type, fn, opts)
      this.#cleanup.push(() => target.removeEventListener(type, fn, opts))
    }
    listen(document, 'pointerdown', (e) => this.#onDocDown(/** @type {PointerEvent} */ (e)), true)
    listen(document, 'pointerdown', (e) => this.#onDown(/** @type {PointerEvent} */ (e)))
    listen(document, 'pointermove', (e) => this.#onMove(/** @type {PointerEvent} */ (e)))
    listen(document, 'pointerup', () => this.#onUp())
    listen(document, 'pointercancel', () => this.#onCancelDrag())
    listen(document, 'click', (e) => this.#onClick(/** @type {MouseEvent} */ (e)), true)
    listen(window, 'scroll', () => { if (this.#open && !this.#drag) this.#closeTray() }, { passive: true })
    listen(window, 'online', () => this.sync())
    listen(window, 'offline', () => this.sync())
    listen(locale, 'change', () => this.sync())
    listen(this.store, 'change', () => this.sync())
    this.#cleanup.push(on(EVENTS.dateChanged, () => this.#closeTray()))

    this.#observer = new MutationObserver(() => this.sync())
    this.#observer.observe(document.body, {
      childList: true, subtree: true, attributes: true, attributeFilter: ['data-delivered', 'data-quantity', 'data-name'],
    })
    this.sync()
  }

  disconnectedCallback() {
    this.#observer?.disconnect()
    this.#cleanup.forEach((f) => f())
    this.#cleanup = []
    this.#confirm.reset()
  }

  get #extra() { return this.actions.map((a) => a.op) }

  get #disabledFor() {
    const offline = !navigator.onLine
    return (/** @type {string} */ id) => offline || this.store.busy.has(id)
  }

  /** Bring every row's tray, command button and offset in line with the state. */
  sync() {
    const disabled = this.#disabledFor
    for (const slide of /** @type {NodeListOf<HTMLElement>} */ (document.querySelectorAll('.slide[data-slide]'))) {
      this.#syncSlide(slide, disabled)
    }
    const sheet = /** @type {import('./bpb-edit-sheet.js').BpbEditSheet | null} */ (this.querySelector('bpb-edit-sheet'))
    if (sheet?.order) sheet.disabled = disabled(sheet.order.id)
    this.#observer?.takeRecords() // our own writes are not row changes
  }

  /** @param {HTMLElement} slide @param {(id: string) => boolean} disabled */
  #syncSlide(slide, disabled) {
    const row = /** @type {HTMLElement | null} */ (slide.querySelector(':scope > .row'))
    if (!row?.dataset.id) return
    const o = orderOf(row)
    const ops = actionsFor(o, this.#extra)
    if (!ops.length && this.#open === o.id) this.#open = null // delivered elsewhere: the tray closes (R1.6)
    this.#syncButton(row, o, ops.length > 0)
    this.#syncTray(slide, o, ops, disabled(o.id))
    const offset = this.#drag?.id === o.id ? this.#drag.offset : this.#open === o.id ? -trayWidth(o, this.#extra) : 0
    row.style.transform = offset ? `translateX(${offset}px)` : ''
    row.classList.toggle('sliding', this.#drag?.id === o.id)
    row.classList.toggle('busy', this.store.busy.has(o.id))
  }

  /** The keyboard way in: "Commands for {name}", visible on focus (R1.8). */
  #syncButton(/** @type {HTMLElement} */ row, /** @type {RowOrder} */ o, /** @type {boolean} */ show) {
    let button = /** @type {HTMLButtonElement | null} */ (row.querySelector('.cmd-open'))
    if (!show) { button?.remove(); return }
    if (!button) {
      button = document.createElement('button')
      button.type = 'button'
      button.className = 'cmd-open'
      row.querySelector('.who')?.append(button)
    }
    setText(button, t('row.commands', { name: o.customer_name }))
    setAttr(button, 'aria-expanded', String(this.#open === o.id))
  }

  #syncTray(/** @type {HTMLElement} */ slide, /** @type {RowOrder} */ o, /** @type {RowOp[]} */ ops, /** @type {boolean} */ disabled) {
    let tray = /** @type {HTMLElement | null} */ (slide.querySelector(':scope > .tray'))
    if (!ops.length) { tray?.remove(); return }
    if (!tray || tray.dataset.ops !== ops.join()) {
      tray?.remove()
      tray = document.createElement('div')
      tray.className = 'tray'
      tray.style.setProperty('--tray-btn', `${BUTTON_PX}px`) // one source for the button width
      tray.dataset.ops = ops.join()
      for (const op of ops) {
        const b = document.createElement('button')
        b.type = 'button'
        b.className = `tray-btn ${op}`
        b.dataset.op = op
        tray.append(b)
      }
      tray.addEventListener('click', (e) => {
        const b = /** @type {HTMLElement} */ (e.target).closest('.tray-btn')
        const row = /** @type {HTMLElement} */ (slide.querySelector(':scope > .row'))
        if (b instanceof HTMLElement) this.#onAction(orderOf(row), /** @type {RowOp} */ (b.dataset.op))
      })
      slide.prepend(tray)
    }
    const open = this.#open === o.id
    const offset = this.#drag?.id === o.id ? this.#drag.offset : open ? -trayWidth(o, this.#extra) : 0
    tray.style.width = `${trayWidth(o, this.#extra)}px`
    tray.classList.toggle('shown', offset < 0)
    setAttr(tray, 'aria-hidden', String(!open))
    for (const b of /** @type {NodeListOf<HTMLButtonElement>} */ (tray.querySelectorAll('.tray-btn'))) {
      const op = /** @type {RowOp} */ (b.dataset.op)
      const armed = this.#armed === `${o.id}:${op}`
      const action = this.actions.find((a) => a.op === op)
      b.classList.toggle('armed', armed)
      setText(b, t(action ? action.labelKey : armed ? ARMED[op] : LABEL[op]))
      b.disabled = disabled || (action ? !action.enabled() : false)
      b.tabIndex = open ? 0 : -1
    }
  }

  #closeTray() {
    if (!this.#open) return
    this.#open = null
    this.#confirm.reset()
    this.sync()
  }

  /** Huỷ and Xoá need a second tap (F6); Sửa opens the sheet. */
  #onAction(/** @type {RowOrder} */ o, /** @type {RowOp} */ op) {
    if (!navigator.onLine || this.store.busy.has(o.id)) return
    const action = this.actions.find((a) => a.op === op)
    if (action) {
      this.#closeTray()
      if (action.enabled()) action.onTap(o)
      return
    }
    if (op === 'set') {
      this.#closeTray()
      const sheet = /** @type {import('./bpb-edit-sheet.js').BpbEditSheet} */ (this.querySelector('bpb-edit-sheet'))
      sheet.open(o)
      return
    }
    if (this.#confirm.tap(`${o.id}:${op}`) === 'confirmed') {
      this.#closeTray()
      this.store.apply(o, op)
    }
  }

  /** Close on a touch outside the open row; disarm on a touch outside the tray. */
  #onDocDown(/** @type {PointerEvent} */ e) {
    if (!this.#open) return
    const target = /** @type {Element} */ (e.target)
    const slide = /** @type {HTMLElement | null} */ (target.closest?.('[data-slide]'))
    if (slide?.dataset.slide !== this.#open) this.#closeTray()
    else if (!target.closest('.tray')) this.#confirm.reset()
  }

  #onDown(/** @type {PointerEvent} */ e) {
    this.#swiped = false
    const row = rowOf(e.target)
    if (!row || e.button !== 0) return
    const o = orderOf(row)
    if (!actionsFor(o, this.#extra).length) return
    this.#swipe = createSwipe(trayWidth(o, this.#extra), this.#open === o.id)
    this.#swipe.start(e.clientX, e.clientY)
    this.#swipeRow = row
    this.#drag = null
  }

  #onMove(/** @type {PointerEvent} */ e) {
    if (!this.#swipe || !this.#swipeRow) return
    const { axis, offset } = this.#swipe.move(e.clientX, e.clientY)
    if (axis === 'y') { this.#swipe = null; return } // let the list scroll (R1.3)
    if (axis !== 'x') return
    if (!this.#drag) this.#swipeRow.setPointerCapture?.(e.pointerId)
    this.#drag = { id: /** @type {string} */ (this.#swipeRow.dataset.id), offset }
    this.#swiped = true
    const slide = this.#swipeRow.parentElement // only the dragged row moves
    if (slide) this.#syncSlide(slide, this.#disabledFor)
    this.#observer?.takeRecords()
  }

  #onUp() {
    if (!this.#swipe || !this.#swipeRow) return
    const keep = this.#swipe.axis === 'x' ? this.#swipe.end() : null
    const id = /** @type {string} */ (this.#swipeRow.dataset.id)
    this.#swipe = null
    this.#drag = null
    if (keep === true) {
      if (this.#open !== id) this.#confirm.reset()
      this.#open = id
    } else if (keep === false && this.#open === id) {
      this.#open = null
      this.#confirm.reset()
    }
    this.sync()
  }

  #onCancelDrag() { this.#swipe = null; this.#drag = null; this.sync() }

  /** Runs before the table's own click handler (capture), so it can swallow a click that ended a drag. */
  #onClick(/** @type {MouseEvent} */ e) {
    const target = /** @type {Element} */ (e.target)
    const row = rowOf(target)
    if (!row || target.closest('.c-check')) return
    if (target.closest('.cmd-open')) {
      e.stopPropagation()
      const id = /** @type {string} */ (row.dataset.id)
      if (this.#open === id) this.#closeTray()
      else { this.#confirm.reset(); this.#open = id; this.sync() }
      return
    }
    if (this.#swiped) { this.#swiped = false; e.stopPropagation(); return }
    if (this.#open) { e.stopPropagation(); this.#closeTray() }
  }
}
customElements.define('bpb-row-commands', BpbRowCommands)
