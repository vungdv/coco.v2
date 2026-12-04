// Order notes store (docs/specs/order-notes): the note sheet flow, wired to the backend, speech and the event contracts.
// `off` is R1.2: no speech recognition, or the microphone is blocked (by permission, or a refusal heard while recording).
import { emit, EVENTS, on } from '../shared/events.js'
import { listen, micPermission } from '../shared/speech.js'
import { createNoteSheet } from './domain/note-sheet.js'

/** @typedef {import('./domain/note-sheet.js').NoteState} NoteState */
/** @typedef {import('./domain/note-sheet.js').NoteOrder} NoteOrder */

export class NotesStore extends EventTarget {
  /** @type {NoteState | null} */
  state = null
  off = true
  /** @type {PermissionStatus | null} */
  #permission = null
  /** @type {(() => void)[]} */
  #cleanup = []
  #readPermission = () => { this.off = !this.speech || this.#permission?.state === 'denied'; this.#changed() }

  /**
   * @param {import('../shared/backend/index.js').Backend} backend
   * @param {import('../shared/speech.js').RecognitionCtor | null} speech
   */
  constructor(backend, speech) {
    super()
    this.speech = speech
    this.off = !speech
    this.sheet = createNoteSheet(
      { apply: (c) => backend.rpc('apply_order_command',
        { p_order_id: c.orderId, p_op: c.op, p_quantity: c.quantity, p_command_id: c.commandId, p_note: c.note }) },
      (events) => listen(/** @type {import('../shared/speech.js').RecognitionCtor} */ (this.speech), events),
      (s) => { this.state = s; this.#changed() },
      (result) => {
        emit(EVENTS.rowResult, { result }) // R3.4, R3.6: shown by the row result bar
        if (result.state === 'done') emit(EVENTS.orderChanged, { orderId: result.orderId })
      },
      { onMicBlocked: () => { this.off = true; this.#changed() } },
    )
  }

  #changed() { this.dispatchEvent(new Event('change')) }

  async start() {
    this.#cleanup.push(on(EVENTS.dateChanged, () => this.sheet.close())) // R3.8
    this.#permission = await micPermission()
    if (!this.#permission) return // no Permissions API for the microphone: a refusal while recording turns it off
    this.#permission.addEventListener('change', this.#readPermission)
    this.#cleanup.push(() => this.#permission?.removeEventListener('change', this.#readPermission))
    this.#readPermission()
  }

  stop() {
    this.#cleanup.forEach((f) => f())
    this.#cleanup = []
    this.sheet.close()
  }
}
