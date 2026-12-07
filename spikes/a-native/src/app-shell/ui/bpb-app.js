// The page (docs/specs/app-shell): one screen per session state, the footer, the health line.
// The shell is the only place that knows every feature: it creates their stores and places their elements.
import { $, template } from '../../shared/dom.js'
import { applyI18n, locale, t } from '../../shared/i18n/index.js'
import { SessionStore } from '../../auth/session.js'
import { OrdersStore, setDate } from '../../orders/store.js'
import { RowCommandsStore } from '../../row-commands/store.js'
import { NotesStore } from '../../order-notes/store.js'
import { VoiceStore } from '../../voice-commands/store.js'
import { WalkInStore } from '../../walk-in/store.js'
import { ForecastStore } from '../../forecast/store.js'
import { speechCtor } from '../../shared/speech.js'
import '../../auth/ui/bpb-login-form.js'
import '../../auth/ui/bpb-set-password-form.js'
import '../../orders/ui/bpb-orders-view.js'
import '../../row-commands/ui/bpb-row-commands.js'
import '../../row-commands/ui/bpb-row-results.js'
import '../../order-notes/ui/bpb-note-sheet.js'
import '../../voice-commands/ui/bpb-talk-bar.js'
import '../../voice-commands/ui/bpb-typed-command.js'
import '../../voice-commands/ui/bpb-voice-results.js'
import '../../walk-in/ui/bpb-walk-in.js'
import '../../forecast/ui/bpb-forecast.js'
import './bpb-lang-switch.js'
import './bpb-toast.js'

const view = template(`
  <main class="page">
    <p class="health" hidden></p>
    <div class="screen"></div>
    <footer class="foot">
      <span class="status" hidden></span>
      <bpb-lang-switch></bpb-lang-switch>
      <button class="link signout" hidden data-i18n="app.signOut"></button>
    </footer>
    <bpb-toast></bpb-toast>
  </main>`)

const deniedView = template(`
  <div class="center"><p data-i18n="app.noAccess"></p><button class="btn" data-i18n="app.signOut"></button></div>`)

export class BpbApp extends HTMLElement {
  /** @type {import('../../shared/backend/index.js').Backend} */
  backend
  /** @type {SessionStore} */
  session
  /** @type {boolean | null} result of the one health read */
  health = null
  /** @type {string} the screen on show */
  #shown = ''
  /** Voice_Enabled (docs/specs/voice-commands R1.1), decided at start from the config and the browser. */
  voice = false
  /** @type {{ orders: OrdersStore, rows: RowCommandsStore, notes: NotesStore, walkIn: WalkInStore,
   *   forecast: ForecastStore, voice: VoiceStore | null } | null} */
  #stores = null
  #render = () => this.render()

  /**
   * @param {{ backend: import('../../shared/backend/index.js').Backend, fromEmailLink: boolean, voice: boolean }} deps
   */
  start({ backend, fromEmailLink, voice }) {
    this.backend = backend
    this.voice = voice
    this.session = new SessionStore(backend.auth, { fromEmailLink })
    this.replaceChildren(view())
    this.querySelector('.signout')?.addEventListener('click', () => this.session.signOut())
    this.session.addEventListener('change', this.#render)
    locale.addEventListener('change', this.#render)
    this.session.init()
    this.render()
    backend.ping().then((ok) => { this.health = ok; this.render() })
  }

  /** R1.2: no Supabase address or key, so there is nothing to connect to. */
  showNotConfigured() {
    const p = document.createElement('div')
    p.className = 'center'
    p.dataset.i18n = 'app.notConfigured'
    this.replaceChildren(p)
    applyI18n(this)
  }

  render() {
    applyI18n(this.querySelector('.foot') ?? this)
    const state = this.session.state
    if (state !== this.#shown) this.#showScreen(state)

    const signedIn = state === 'ok'
    const status = /** @type {HTMLElement} */ (this.querySelector('.status'))
    status.hidden = !(signedIn && this.health !== null)
    status.classList.toggle('bad', this.health === false)
    status.textContent = t(this.health ? 'app.connected' : 'app.unreachable')
    $('.signout', this).hidden = !signedIn

    const healthLine = /** @type {HTMLElement} */ (this.querySelector('.health'))
    healthLine.hidden = !location.hash.startsWith('#/health')
    healthLine.textContent = t(this.health ? 'health.ok' : 'health.bad')
    const screen = /** @type {HTMLElement} */ (this.querySelector('.screen'))
    if (state === 'loading' || state === 'denied') applyI18n(screen)
  }

  /** @param {import('../../auth/session.js').SessionState} state */
  #showScreen(state) {
    this.#shown = state
    const screen = /** @type {HTMLElement} */ (this.querySelector('.screen'))
    if (state !== 'ok' && this.#stores) { // signed out: stop listening to orders
      const { orders, rows, notes, walkIn, forecast, voice } = this.#stores
      orders.stop(); rows.stop(); notes.stop(); walkIn.stop(); forecast.stop(); voice?.stop()
      this.#stores = null
    }
    this.querySelector('.page')?.classList.toggle('voice', state === 'ok' && this.voice)
    if (state === 'loading') {
      const p = document.createElement('div')
      p.className = 'center'
      p.dataset.i18n = 'app.loading'
      screen.replaceChildren(p)
    } else if (state === 'signedout' || state === 'setpassword') {
      const form = /** @type {any} */ (document.createElement(state === 'signedout' ? 'bpb-login-form' : 'bpb-set-password-form'))
      form.session = this.session
      screen.replaceChildren(form)
    } else if (state === 'denied') {
      const box = deniedView()
      box.querySelector('button')?.addEventListener('click', () => this.session.signOut())
      screen.replaceChildren(box)
    } else {
      this.#showOrders(screen)
    }
  }

  /** @param {HTMLElement} screen */
  #showOrders(screen) {
    const speech = speechCtor()
    const orders = new OrdersStore(this.backend)
    const rows = new RowCommandsStore(this.backend)
    const notes = new NotesStore(this.backend, speech)
    const screenDate = { getDate: () => orders.date, showDate: setDate }
    const walkIn = new WalkInStore(this.backend, screenDate)
    const voice = this.voice && speech ? new VoiceStore(this.backend, speech, screenDate) : null
    // docs/specs/forecast: the DayPort. Ordered_So_Far is the stats' own number, so the two never disagree.
    const forecast = new ForecastStore(this.backend, {
      date: () => orders.date,
      portions: () => orders.summary.portions,
      lines: () => orders.list.flatMap((o) => o.lines),
      loading: () => orders.loading,
      onChange: (cb) => { orders.addEventListener('change', cb); return () => orders.removeEventListener('change', cb) },
    })
    this.#stores = { orders, rows, notes, walkIn, forecast, voice }

    const view = /** @type {import('../../orders/ui/bpb-orders-view.js').BpbOrdersView} */ (document.createElement('bpb-orders-view'))
    view.store = orders
    const commands = /** @type {import('../../row-commands/ui/bpb-row-commands.js').BpbRowCommands} */ (document.createElement('bpb-row-commands'))
    commands.store = rows
    // order-notes R1.1: 🎤 Note in front of the tray's own buttons, off when the microphone can't be used (R1.2)
    commands.actions = [{ op: 'note', labelKey: 'row.note', enabled: () => !notes.off, onTap: (o) => notes.sheet.open(o) }]
    notes.addEventListener('change', () => commands.sync())
    const noteSheet = /** @type {import('../../order-notes/ui/bpb-note-sheet.js').BpbNoteSheet} */ (document.createElement('bpb-note-sheet'))
    noteSheet.store = notes
    const walkInDialog = /** @type {import('../../walk-in/ui/bpb-walk-in.js').BpbWalkIn} */ (document.createElement('bpb-walk-in'))
    walkInDialog.store = walkIn
    screen.replaceChildren(view, commands, noteSheet, walkInDialog)

    const slot = view.querySelector('[data-slot=results]')
    const results = /** @type {import('../../row-commands/ui/bpb-row-results.js').BpbRowResults} */ (document.createElement('bpb-row-results'))
    results.store = rows
    slot?.append(results)
    if (voice) this.#showVoice(screen, voice, slot)
    const panel = /** @type {import('../../forecast/ui/bpb-forecast.js').BpbForecast} */ (document.createElement('bpb-forecast'))
    panel.store = forecast
    view.querySelector('[data-slot=forecast]')?.append(panel)

    rows.start()
    orders.start()
    notes.start()
    walkIn.start()
    forecast.start() // after orders: the list never waits for the forecast (Q-PERF-1)
    voice?.start()
  }

  /** voice-commands R1.1, R2.1: the talk bar, or the typed field once the microphone is refused. */
  #showVoice(/** @type {HTMLElement} */ screen, /** @type {VoiceStore} */ voice, /** @type {Element | null} */ slot) {
    const results = /** @type {import('../../voice-commands/ui/bpb-voice-results.js').BpbVoiceResults} */ (document.createElement('bpb-voice-results'))
    results.store = voice
    slot?.append(results)
    const talk = /** @type {import('../../voice-commands/ui/bpb-talk-bar.js').BpbTalkBar} */ (document.createElement('bpb-talk-bar'))
    talk.store = voice
    const typed = /** @type {import('../../voice-commands/ui/bpb-typed-command.js').BpbTypedCommand} */ (document.createElement('bpb-typed-command'))
    typed.store = voice
    const swap = () => { talk.hidden = voice.micDenied; typed.hidden = !voice.micDenied }
    voice.addEventListener('change', swap)
    swap()
    screen.append(talk, typed)
  }
}
customElements.define('bpb-app', BpbApp)
