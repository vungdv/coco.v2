// Note sheet (docs/specs/order-notes R1.3–R3.8): a native <dialog>. Hold to record, let go to stop, slide left to drop.
// After "Record again" the recording runs hands-free until a tap. There is no text box.
import { $, template } from '../../shared/dom.ts'
import { applyI18n, locale, t, type MessageKey } from '../../shared/i18n/index.ts'
import { CANCEL_SLIDE_PX, canSaveNote, tooLong, type NoteState } from '../domain/note-sheet.ts'
import type { NotesStore } from '../store.ts'

const view = template(`
  <dialog class="sheet-dialog" aria-labelledby="note-title">
    <section class="sheet" tabindex="-1">
      <h2 id="note-title" class="sheet-title"></h2>
      <p class="note-text" aria-live="polite"></p>
      <button type="button" class="talkbar note-hold">
        <span class="mic"><svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4"/></svg></span>
        <span class="label"></span>
      </button>
      <p class="sheet-error" role="alert" hidden></p>
      <div class="sheet-actions note-actions">
        <button type="button" class="btn ghost close" data-i18n="walkin.cancel"></button>
        <button type="button" class="btn ghost again" data-i18n="walkin.again" hidden></button>
        <button type="button" class="btn primary save"></button>
      </div>
    </section>
  </dialog>`)

const ERRORS: Record<NonNullable<NoteState['error']>, MessageKey> = {
  not_heard: 'note.notHeard', mic_blocked: 'note.micBlocked', network: 'row.sendFailed', conflict: 'row.conflict',
}

export class BpbNoteSheet extends HTMLElement {
  store!: NotesStore
  private held = false
  private startX = 0
  private readonly rerender = () => this.render()

  connectedCallback() {
    this.replaceChildren(view())
    const dialog = this.dialog
    const hold = $<HTMLButtonElement>('.note-hold', this)
    const sheet = this.store.sheet
    hold.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return
      hold.setPointerCapture?.(e.pointerId)
      this.press(e.clientX)
    })
    hold.addEventListener('pointermove', (e) => { if (this.held && this.startX - e.clientX > CANCEL_SLIDE_PX) this.drop() })
    hold.addEventListener('pointerup', () => this.release())
    hold.addEventListener('pointercancel', () => this.drop())
    hold.addEventListener('blur', () => this.drop())
    hold.addEventListener('contextmenu', (e) => e.preventDefault())
    hold.addEventListener('keydown', (e) => {
      if (e.key !== ' ' && e.key !== 'Enter') return
      e.preventDefault()
      if (!e.repeat) this.press(0)
    })
    hold.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); this.release() } })
    $('.close', this).addEventListener('click', () => sheet.close())
    $('.again', this).addEventListener('click', () => sheet.start())
    $('.save', this).addEventListener('click', () => sheet.save())
    dialog.addEventListener('click', (e) => { if (e.target === dialog) sheet.close() }) // the backdrop
    dialog.addEventListener('cancel', (e) => { // Escape: stop a recording first, close on the next one
      e.preventDefault()
      this.held = false
      if (this.store.state && this.store.state.phase !== 'idle') sheet.cancel()
      else sheet.close()
    })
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

  private press(x: number) {
    this.held = true
    this.startX = x
    this.store.sheet.start() // ignored when a recording is already running
  }
  private release() {
    if (!this.held) return
    this.held = false
    this.store.sheet.finish()
  }
  private drop() {
    if (!this.held) return
    this.held = false
    this.store.sheet.cancel()
  }

  render() {
    const s = this.store.state
    const dialog = this.dialog
    if (!s) { if (dialog.open) dialog.close(); return }
    applyI18n(this)
    // the title follows the row on screen, so a change made elsewhere shows at once
    const row = document.querySelector<HTMLElement>(`.row[data-id="${CSS.escape(s.order.id)}"]`)
    const name = row?.dataset.name ?? s.order.customer_name
    const quantity = row ? Number(row.dataset.quantity) : s.order.quantity
    $('.sheet-title', this).textContent = t('note.title', { name, quantity })

    const listening = s.phase !== 'idle'
    const text = $('.note-text', this)
    const words = listening ? (s.live || t('voice.listening')) : s.note || t('note.example')
    if (text.textContent !== words) text.textContent = words
    text.classList.toggle('interim', listening || !s.note)

    const offline = !navigator.onLine
    const holdOff = offline || this.store.off || s.saving
    const hold = $<HTMLButtonElement>('.note-hold', this)
    hold.disabled = holdOff
    hold.classList.toggle('holding', listening)
    hold.setAttribute('aria-pressed', String(listening))
    $('.label', hold).textContent = t(!listening ? 'voice.hold' : this.held ? 'note.release' : 'note.tapDone')

    const long = tooLong(s.note)
    const message: MessageKey | null = s.error ? ERRORS[s.error] : long && !listening ? 'note.tooLong' : null
    const error = $('.sheet-error', this)
    error.hidden = !message
    if (message) error.textContent = t(message)

    const again = $<HTMLButtonElement>('.again', this)
    again.hidden = !s.note
    again.disabled = holdOff || listening
    const save = $<HTMLButtonElement>('.save', this)
    save.textContent = t(s.saving ? 'row.sending' : 'row.save')
    save.disabled = offline || !canSaveNote(s)

    if (!dialog.open) {
      dialog.showModal()
      $('.sheet', this).focus()
    }
  }
}
customElements.define('bpb-note-sheet', BpbNoteSheet)
