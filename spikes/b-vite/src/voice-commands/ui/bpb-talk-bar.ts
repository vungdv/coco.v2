// Hold to talk (specs/voice-commands R1): holding listens, releasing sends, sliding left cancels; swiping right hands
// the words to walk-in. At rest it is a small round mic at the bottom centre; held, it grows into the full bar.
import { formatShortDay } from '../../shared/date.ts'
import { $, template } from '../../shared/dom.ts'
import { locale, t, tag } from '../../shared/i18n/index.ts'
import { listen, type Recording } from '../../shared/speech.ts'
import { MAX_HOLD_MS, MIN_HOLD_MS, releaseOutcome, slidToCancel, swipedToName } from '../domain/voice.ts'
import type { VoiceStore } from '../store.ts'

const MIC = '<svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4"/></svg>'
const WAVE = Array.from({ length: 16 }, (_, n) => `<i style="animation-delay:${((n + 1) % 5) * -0.17}s"></i>`).join('')

const view = template(`
  <div class="talk-root">
    <div class="dim" aria-hidden="true" hidden></div>
    <div class="talk fab">
      <div class="bubble" role="status" hidden>
        <span class="eyebrow"><span class="lbl"></span> · <span class="day"></span></span>
        <span class="said"><span class="final"></span> <span class="interim"></span></span>
        <span class="hint"></span>
      </div>
      <button type="button" class="talkbar" aria-pressed="false">
        <span class="mic">${MIC}</span>
        <span class="wave" aria-hidden="true" hidden>${WAVE}</span>
        <span class="clock" hidden></span>
      </button>
    </div>
  </div>`)

export class BpbTalkBar extends HTMLElement {
  store!: VoiceStore
  holding = false
  cancelling = false
  finalText = ''
  interim = ''
  seconds = 0
  private session: Recording | null = null
  private startedAt = 0
  private startX = 0
  private lastX = 0
  private date = ''
  private cap: ReturnType<typeof setTimeout> | undefined
  private clock: ReturnType<typeof setInterval> | undefined
  private readonly rerender = () => this.render()
  private readonly onCancel = () => this.cancel()

  connectedCallback() {
    this.replaceChildren(view())
    const bar = $<HTMLButtonElement>('.talkbar', this)
    bar.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return
      bar.setPointerCapture?.(e.pointerId)
      this.start(e.clientX)
    })
    bar.addEventListener('pointermove', (e) => this.move(e.clientX))
    bar.addEventListener('pointerup', () => this.release())
    bar.addEventListener('pointercancel', this.onCancel)
    bar.addEventListener('blur', this.onCancel)
    bar.addEventListener('contextmenu', (e) => e.preventDefault())
    bar.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') this.cancel()
      else if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) { e.preventDefault(); this.start(0) }
    })
    bar.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); this.release() } })
    locale.addEventListener('change', this.rerender)
    window.addEventListener('online', this.rerender)
    window.addEventListener('offline', this.rerender)
    this.render()
  }

  disconnectedCallback() {
    this.cancel()
    locale.removeEventListener('change', this.rerender)
    window.removeEventListener('online', this.rerender)
    window.removeEventListener('offline', this.rerender)
  }

  /** R1.2 */
  private start(x: number) {
    if (this.holding || !navigator.onLine) return
    this.holding = true
    this.cancelling = false
    this.finalText = this.interim = ''
    this.seconds = 0
    this.startedAt = Date.now()
    this.startX = this.lastX = x
    this.date = this.store.date // the date on screen when the chef started talking (R1.4)
    this.session = listen(this.store.speech, {
      onText: (f, i) => { this.finalText = f; this.interim = i; this.render() },
      onError: (e) => { this.end(); this.store.speechError(e); this.render() },
    })
    this.cap = setTimeout(() => this.release(), MAX_HOLD_MS) // R1.7
    this.clock = setInterval(() => { this.seconds++; this.render() }, 1000)
    this.render()
  }

  /** Leaves the holding state and hands back the recording still to be stopped. */
  private end() {
    clearTimeout(this.cap)
    clearInterval(this.clock)
    this.holding = false
    const s = this.session
    this.session = null
    return s
  }

  /** R1.4–R1.7 */
  private async release() {
    if (!this.holding) return
    const held = Date.now() - this.startedAt
    const slid = this.cancelling
    const day = this.date
    const s = this.end()
    this.render()
    if (!s) return
    if (slid || held < MIN_HOLD_MS) {
      s.abort()
      if (!slid) this.store.hint()
      return
    }
    const text = await s.stop()
    if (releaseOutcome(held, slid, text) === 'send') this.store.send(text, day)
    else this.store.hint()
  }

  cancel() { this.end()?.abort(); this.render() }

  /** R1.6 and walk-in R1.1, R1.2 */
  private move(x: number) {
    if (!this.holding) return
    const cancelling = slidToCancel(this.startX, x)
    const swiped = swipedToName(this.startX, this.lastX, x)
    this.lastX = x
    if (cancelling !== this.cancelling) { this.cancelling = cancelling; this.render() }
    const heard = `${this.finalText} ${this.interim}`.trim() // what the bubble shows right now
    if (!swiped || !heard) return // no words yet: keep listening
    this.end()?.abort()
    this.render()
    this.store.nameWalkIn(heard, this.date)
  }

  render() {
    const bar = this.querySelector<HTMLButtonElement>('.talkbar')
    if (!bar) return
    bar.disabled = !navigator.onLine // R1.8
    bar.setAttribute('aria-label', t('voice.hold'))
    bar.setAttribute('aria-pressed', String(this.holding))
    bar.classList.toggle('holding', this.holding)
    bar.classList.toggle('cancelling', this.cancelling)
    $('.wave', this).hidden = !this.holding
    const clock = $('.clock', this)
    clock.hidden = !this.holding
    clock.textContent = `0:${String(this.seconds).padStart(2, '0')}`
    $('.dim', this).hidden = !this.holding

    const bubble = $('.bubble', this)
    bubble.hidden = !this.holding
    bubble.classList.toggle('cancelling', this.cancelling)
    if (!this.holding) return
    $('.lbl', bubble).textContent = t('voice.listening')
    $('.day', bubble).textContent = formatShortDay(this.date, tag())
    $('.final', bubble).textContent = this.finalText
    $('.interim', bubble).textContent = this.finalText || this.interim ? this.interim : t('voice.example')
    $('.hint', bubble).textContent = t(this.cancelling ? 'voice.releaseToCancel' : 'voice.releaseToSend') // R1.3
  }
}
customElements.define('bpb-talk-bar', BpbTalkBar)
