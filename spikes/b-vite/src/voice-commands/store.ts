// Voice commands store (specs/voice-commands): sends commands, follows them, and decides talk bar vs typed field.
// The date on screen comes from the app shell (getDate / showDate), so this context never imports orders.
import type { Backend } from '../shared/backend/index.ts'
import { emit, EVENTS } from '../shared/events.ts'
import type { RecognitionCtor, SpeechError } from '../shared/speech.ts'
import { createCommandTracker } from './command-tracker.ts'
import { isPending, POLL_MS, TICK_MS, visibleCommands, type Tracked } from './domain/voice.ts'

export interface ScreenDate { getDate: () => string; showDate: (date: string) => void }

export class VoiceStore extends EventTarget {
  /** R2.1: the browser refused the microphone, so the typed field replaces the talk bar. */
  micDenied = false
  now = Date.now()
  readonly tracker: ReturnType<typeof createCommandTracker>
  readonly speech: RecognitionCtor
  private readonly screen: ScreenDate
  private lastCheck = 0
  private timer: ReturnType<typeof setInterval> | undefined
  private readonly onVisible = () => { if (!document.hidden) this.check() }

  constructor(backend: Backend, speech: RecognitionCtor, screen: ScreenDate) {
    super()
    this.speech = speech
    this.screen = screen
    this.tracker = createCommandTracker(backend.voiceCommands, () => this.changed())
  }

  get results() { return visibleCommands(this.tracker.list, this.now) }
  get date() { return this.screen.getDate() }

  private changed() { this.now = Date.now(); this.dispatchEvent(new Event('change')) }

  /** R3.7: a Status_Check while anything is pending. */
  private check() {
    this.lastCheck = Date.now()
    if (this.tracker.list.some(isPending)) this.tracker.refresh()
  }

  start() {
    this.timer = setInterval(() => {
      if (!this.tracker.list.length) return
      this.tracker.prune()
      this.changed() // a queued command turns unclaimed, a success fades
      if (Date.now() - this.lastCheck >= POLL_MS) this.check()
    }, TICK_MS)
    document.addEventListener('visibilitychange', this.onVisible)
  }

  stop() {
    clearInterval(this.timer)
    document.removeEventListener('visibilitychange', this.onVisible)
    this.tracker.stop()
  }

  send(transcript: string, date: string) {
    if (!this.tracker.list.some(isPending)) this.lastCheck = Date.now()
    return this.tracker.send(transcript, date)
  }

  dismiss(id: string) { return this.tracker.dismiss(id) }

  /** R3.6: tapping a ✓ entry shows its date and the order that changed. */
  show(c: Tracked) {
    if (c.date !== this.date) this.screen.showDate(c.date)
    if (c.result?.order_id) emit(EVENTS.orderChanged, { orderId: c.result.order_id })
  }

  /** R1.5 */
  hint() { emit(EVENTS.toast, { key: 'voice.hintHold' }) }

  /** R2.1, R2.3. */
  speechError(e: SpeechError) {
    if (e === 'denied') { this.micDenied = true; this.changed() }
    else emit(EVENTS.toast, { key: 'voice.speechFailed' })
  }

  /** Walk-in R1.1: the words heard, handed to walk-in on a right swipe. */
  nameWalkIn(heard: string, date: string) { emit(EVENTS.walkInName, { heard, date }) }
}
