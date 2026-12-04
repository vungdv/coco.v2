// Slide a row to reveal its commands (docs/specs/row-commands R1–R4).
// It attaches to the orders table without importing it: pointer events are delegated from the document,
// and the order is read from the published row contract (.slide[data-slide] > .row[data-id][data-name]
// [data-quantity][data-delivered]). A MutationObserver keeps the trays in step when rows change.
import { EVENTS, on } from '../../shared/events.ts'
import { locale, t, type MessageKey } from '../../shared/i18n/index.ts'
import { actionsFor, BUTTON_PX, createConfirm, createSwipe, type RowOp } from '../domain/row-commands.ts'
import type { RowCommandsStore } from '../store.ts'
import type { BpbEditSheet } from './bpb-edit-sheet.ts'
import './bpb-edit-sheet.ts'

export interface RowOrder { id: string; customer_name: string; quantity: number; delivered: boolean }
/**
 * A button another feature adds in front of the tray's own (order-notes adds 🎤 Note). The app shell sets these,
 * so row-commands never imports that feature.
 */
export interface TrayAction { op: RowOp; labelKey: MessageKey; enabled: () => boolean; onTap: (order: RowOrder) => void }

const LABEL: Record<RowOp, MessageKey> = { note: 'row.note', set: 'row.edit', cancel: 'row.cancel', delete: 'row.delete' }
const ARMED: Record<RowOp, MessageKey> = { note: 'row.note', set: 'row.edit', cancel: 'row.confirmCancel', delete: 'row.confirmDelete' }

const orderOf = (row: HTMLElement): RowOrder => ({
  id: row.dataset.id ?? '',
  customer_name: row.dataset.name ?? '',
  quantity: Number(row.dataset.quantity),
  delivered: row.dataset.delivered === 'true',
})
const rowOf = (t: EventTarget | null) => (t instanceof Element ? t.closest<HTMLElement>('.slide > .row') : null)
const trayWidth = (o: RowOrder, extra: RowOp[]) => actionsFor(o, extra).length * BUTTON_PX

/** Text and attributes are only written when they change, so our own writes don't wake the observer forever. */
function setText(el: Element, text: string) { if (el.textContent !== text) el.textContent = text }
function setAttr(el: Element, name: string, value: string) { if (el.getAttribute(name) !== value) el.setAttribute(name, value) }

export class BpbRowCommands extends HTMLElement {
  store!: RowCommandsStore
  actions: TrayAction[] = []
  private open: string | null = null // the order whose tray is open; one at a time
  private drag: { id: string; offset: number } | null = null
  private swipe: ReturnType<typeof createSwipe> | null = null
  private swipeRow: HTMLElement | null = null
  private swiped = false // a drag ends with a click: it must not expand the row
  private armed: string | null = null
  private readonly confirm = createConfirm((k) => { this.armed = k; this.sync() })
  private observer: MutationObserver | null = null
  private cleanup: (() => void)[] = []

  connectedCallback() {
    const sheet = document.createElement('bpb-edit-sheet') as BpbEditSheet
    sheet.onSave = (n) => {
      const order = sheet.order
      sheet.close()
      if (order) this.store.apply(order, 'set', n)
    }
    this.replaceChildren(sheet)

    const listen = (target: EventTarget, type: string, fn: EventListener, opts?: AddEventListenerOptions | boolean) => {
      target.addEventListener(type, fn, opts)
      this.cleanup.push(() => target.removeEventListener(type, fn, opts))
    }
    listen(document, 'pointerdown', (e) => this.onDocDown(e as PointerEvent), true)
    listen(document, 'pointerdown', (e) => this.onDown(e as PointerEvent))
    listen(document, 'pointermove', (e) => this.onMove(e as PointerEvent))
    listen(document, 'pointerup', () => this.onUp())
    listen(document, 'pointercancel', () => this.onCancelDrag())
    listen(document, 'click', (e) => this.onClick(e as MouseEvent), true)
    listen(window, 'scroll', () => { if (this.open && !this.drag) this.closeTray() }, { passive: true })
    listen(window, 'online', () => this.sync())
    listen(window, 'offline', () => this.sync())
    listen(locale, 'change', () => this.sync())
    listen(this.store, 'change', () => this.sync())
    this.cleanup.push(on(EVENTS.dateChanged, () => this.closeTray()))

    this.observer = new MutationObserver(() => this.sync())
    this.observer.observe(document.body, {
      childList: true, subtree: true, attributes: true, attributeFilter: ['data-delivered', 'data-quantity', 'data-name'],
    })
    this.sync()
  }

  disconnectedCallback() {
    this.observer?.disconnect()
    this.cleanup.forEach((f) => f())
    this.cleanup = []
    this.confirm.reset()
  }

  private get extra() { return this.actions.map((a) => a.op) }

  private get disabledFor() {
    const offline = !navigator.onLine
    return (id: string) => offline || this.store.busy.has(id)
  }

  /** Bring every row's tray, command button and offset in line with the state. */
  sync() {
    const disabled = this.disabledFor
    for (const slide of document.querySelectorAll<HTMLElement>('.slide[data-slide]')) this.syncSlide(slide, disabled)
    const sheet = this.querySelector<BpbEditSheet>('bpb-edit-sheet')
    if (sheet?.order) sheet.disabled = disabled(sheet.order.id)
    this.observer?.takeRecords() // our own writes are not row changes
  }

  private syncSlide(slide: HTMLElement, disabled: (id: string) => boolean) {
    const row = slide.querySelector<HTMLElement>(':scope > .row')
    if (!row?.dataset.id) return
    const o = orderOf(row)
    const ops = actionsFor(o, this.extra)
    if (!ops.length && this.open === o.id) this.open = null // delivered elsewhere: the tray closes (R1.6)
    this.syncButton(row, o, ops.length > 0)
    this.syncTray(slide, o, ops, disabled(o.id))
    const offset = this.drag?.id === o.id ? this.drag.offset : this.open === o.id ? -trayWidth(o, this.extra) : 0
    row.style.transform = offset ? `translateX(${offset}px)` : ''
    row.classList.toggle('sliding', this.drag?.id === o.id)
    row.classList.toggle('busy', this.store.busy.has(o.id))
  }

  /** The keyboard way in: "Commands for {name}", visible on focus (R1.8). */
  private syncButton(row: HTMLElement, o: RowOrder, show: boolean) {
    let button = row.querySelector<HTMLButtonElement>('.cmd-open')
    if (!show) { button?.remove(); return }
    if (!button) {
      button = document.createElement('button')
      button.type = 'button'
      button.className = 'cmd-open'
      row.querySelector('.who')?.append(button)
    }
    setText(button, t('row.commands', { name: o.customer_name }))
    setAttr(button, 'aria-expanded', String(this.open === o.id))
  }

  private syncTray(slide: HTMLElement, o: RowOrder, ops: RowOp[], disabled: boolean) {
    let tray = slide.querySelector<HTMLElement>(':scope > .tray')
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
        const b = (e.target as HTMLElement).closest<HTMLElement>('.tray-btn')
        const row = slide.querySelector<HTMLElement>(':scope > .row')
        if (b && row) this.onAction(orderOf(row), b.dataset.op as RowOp)
      })
      slide.prepend(tray)
    }
    const open = this.open === o.id
    const offset = this.drag?.id === o.id ? this.drag.offset : open ? -trayWidth(o, this.extra) : 0
    tray.style.width = `${trayWidth(o, this.extra)}px`
    tray.classList.toggle('shown', offset < 0)
    setAttr(tray, 'aria-hidden', String(!open))
    for (const b of tray.querySelectorAll<HTMLButtonElement>('.tray-btn')) {
      const op = b.dataset.op as RowOp
      const armed = this.armed === `${o.id}:${op}`
      b.classList.toggle('armed', armed)
      const action = this.actions.find((a) => a.op === op)
      setText(b, t(action ? action.labelKey : armed ? ARMED[op] : LABEL[op]))
      b.disabled = disabled || (action ? !action.enabled() : false)
      b.tabIndex = open ? 0 : -1
    }
  }

  private closeTray() {
    if (!this.open) return
    this.open = null
    this.confirm.reset()
    this.sync()
  }

  /** Huỷ and Xoá need a second tap (F6); Sửa opens the sheet. */
  private onAction(o: RowOrder, op: RowOp) {
    if (!navigator.onLine || this.store.busy.has(o.id)) return
    const action = this.actions.find((a) => a.op === op)
    if (action) {
      this.closeTray()
      if (action.enabled()) action.onTap(o)
      return
    }
    if (op === 'set') {
      this.closeTray()
      this.querySelector<BpbEditSheet>('bpb-edit-sheet')?.open(o)
      return
    }
    if (this.confirm.tap(`${o.id}:${op}`) === 'confirmed') {
      this.closeTray()
      this.store.apply(o, op)
    }
  }

  /** Close on a touch outside the open row; disarm on a touch outside the tray. */
  private onDocDown(e: PointerEvent) {
    if (!this.open) return
    const target = e.target as Element
    const slide = target.closest?.<HTMLElement>('[data-slide]')
    if (slide?.dataset.slide !== this.open) this.closeTray()
    else if (!target.closest('.tray')) this.confirm.reset()
  }

  private onDown(e: PointerEvent) {
    this.swiped = false
    const row = rowOf(e.target)
    if (!row || e.button !== 0) return
    const o = orderOf(row)
    if (!actionsFor(o, this.extra).length) return
    this.swipe = createSwipe(trayWidth(o, this.extra), this.open === o.id)
    this.swipe.start(e.clientX, e.clientY)
    this.swipeRow = row
    this.drag = null
  }

  private onMove(e: PointerEvent) {
    if (!this.swipe || !this.swipeRow) return
    const { axis, offset } = this.swipe.move(e.clientX, e.clientY)
    if (axis === 'y') { this.swipe = null; return } // let the list scroll (R1.3)
    if (axis !== 'x') return
    if (!this.drag) this.swipeRow.setPointerCapture?.(e.pointerId)
    this.drag = { id: this.swipeRow.dataset.id ?? '', offset }
    this.swiped = true
    const slide = this.swipeRow.parentElement // only the dragged row moves
    if (slide) this.syncSlide(slide, this.disabledFor)
    this.observer?.takeRecords()
  }

  private onUp() {
    if (!this.swipe || !this.swipeRow) return
    const keep = this.swipe.axis === 'x' ? this.swipe.end() : null
    const id = this.swipeRow.dataset.id ?? ''
    this.swipe = null
    this.drag = null
    if (keep === true) {
      if (this.open !== id) this.confirm.reset()
      this.open = id
    } else if (keep === false && this.open === id) {
      this.open = null
      this.confirm.reset()
    }
    this.sync()
  }

  private onCancelDrag() { this.swipe = null; this.drag = null; this.sync() }

  /** Runs before the table's own click handler (capture), so it can swallow a click that ended a drag. */
  private onClick(e: MouseEvent) {
    const target = e.target as Element
    const row = rowOf(target)
    if (!row || target.closest('.c-check')) return
    if (target.closest('.cmd-open')) {
      e.stopPropagation()
      const id = row.dataset.id ?? ''
      if (this.open === id) this.closeTray()
      else { this.confirm.reset(); this.open = id; this.sync() }
      return
    }
    if (this.swiped) { this.swiped = false; e.stopPropagation(); return }
    if (this.open) { e.stopPropagation(); this.closeTray() }
  }
}
customElements.define('bpb-row-commands', BpbRowCommands)
