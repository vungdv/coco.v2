// Voice commands store (specs/voice-commands): sends commands, follows them, and decides talk bar vs typed field.
// The date on screen comes from the app shell (getDate / showDate), so this context never imports orders.
import { emit, EVENTS } from '../shared/events.js'
import { createCommandTracker } from './command-tracker.js'
import { isPending, POLL_MS, TICK_MS, visibleCommands } from './domain/voice.js'

/** @typedef {import('./domain/voice.js').Tracked} Tracked */
/** @typedef {import('./domain/voice.js').View} View */

export class VoiceStore extends EventTarget {
  /** R2.1: the browser refused the microphone, so the typed field replaces the talk bar. */
  micDenied = false
  now = Date.now()
  #lastCheck = 0
  /** @type {ReturnType<typeof setInterval> | undefined} */
  #timer
  #onVisible = () => { if (!document.hidden) this.#check() }

  /**
   * @param {import('../shared/backend/index.js').Backend} backend
   * @param {import('../shared/speech.js').RecognitionCtor} speech
   * @param {{ getDate: () => string, showDate: (date: string) => void }} screen
   */
  constructor(backend, speech, screen) {
    super()
    this.speech = speech
    this.screen = screen
    this.tracker = createCommandTracker(backend.voiceCommands, () => this.#changed())
  }

  get results() { return visibleCommands(this.tracker.list, this.now) }
  get date() { return this.screen.getDate() }

  #changed() { this.now = Date.now(); this.dispatchEvent(new Event('change')) }

  /** R3.7: a Status_Check while anything is pending. */
  #check() {
    this.#lastCheck = Date.now()
    if (this.tracker.list.some(isPending)) this.tracker.refresh()
  }

  start() {
    this.#timer = setInterval(() => {
      if (!this.tracker.list.length) return
      this.tracker.prune()
      this.#changed() // a queued command turns unclaimed, a success fades
      if (Date.now() - this.#lastCheck >= POLL_MS) this.#check()
    }, TICK_MS)
    document.addEventListener('visibilitychange', this.#onVisible)
  }

  stop() {
    clearInterval(this.#timer)
    document.removeEventListener('visibilitychange', this.#onVisible)
    this.tracker.stop()
  }

  /** @param {string} transcript @param {string} date */
  send(transcript, date) {
    if (!this.tracker.list.some(isPending)) this.#lastCheck = Date.now()
    return this.tracker.send(transcript, date)
  }

  /** @param {string} id */
  dismiss(id) { return this.tracker.dismiss(id) }

  /** R3.6: tapping a ✓ entry shows its date and the order that changed. @param {Tracked} c */
  show(c) {
    if (c.date !== this.date) this.screen.showDate(c.date)
    if (c.result?.order_id) emit(EVENTS.orderChanged, { orderId: c.result.order_id })
  }

  /** R1.5 */
  hint() { emit(EVENTS.toast, { key: 'voice.hintHold' }) }

  /** R2.1, R2.3. @param {import('../shared/speech.js').SpeechError} e */
  speechError(e) {
    if (e === 'denied') { this.micDenied = true; this.#changed() }
    else emit(EVENTS.toast, { key: 'voice.speechFailed' })
  }

  /** Walk-in R1.1: the words heard, handed to walk-in on a right swipe. @param {string} heard @param {string} date */
  nameWalkIn(heard, date) { emit(EVENTS.walkInName, { heard, date }) }
}
