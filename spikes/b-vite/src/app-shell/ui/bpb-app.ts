// The page (docs/specs/app-shell): one screen per session state, the footer, the health line.
// The shell is the only place that knows every feature: it creates their stores and places their elements.
import { $, template } from '../../shared/dom.ts'
import { applyI18n, locale, t } from '../../shared/i18n/index.ts'
import type { Backend } from '../../shared/backend/index.ts'
import { SessionStore, type SessionState } from '../../auth/session.ts'
import { OrdersStore, setDate } from '../../orders/store.ts'
import { RowCommandsStore } from '../../row-commands/store.ts'
import { NotesStore } from '../../order-notes/store.ts'
import { VoiceStore } from '../../voice-commands/store.ts'
import { WalkInStore } from '../../walk-in/store.ts'
import { ForecastStore } from '../../forecast/store.ts'
import { speechCtor } from '../../shared/speech.ts'
import type { BpbLoginForm } from '../../auth/ui/bpb-login-form.ts'
import type { BpbOrdersView } from '../../orders/ui/bpb-orders-view.ts'
import type { BpbRowCommands } from '../../row-commands/ui/bpb-row-commands.ts'
import type { BpbRowResults } from '../../row-commands/ui/bpb-row-results.ts'
import type { BpbNoteSheet } from '../../order-notes/ui/bpb-note-sheet.ts'
import type { BpbTalkBar } from '../../voice-commands/ui/bpb-talk-bar.ts'
import type { BpbTypedCommand } from '../../voice-commands/ui/bpb-typed-command.ts'
import type { BpbVoiceResults } from '../../voice-commands/ui/bpb-voice-results.ts'
import type { BpbWalkIn } from '../../walk-in/ui/bpb-walk-in.ts'
import type { BpbForecast } from '../../forecast/ui/bpb-forecast.ts'
import '../../auth/ui/bpb-login-form.ts'
import '../../auth/ui/bpb-set-password-form.ts'
import '../../orders/ui/bpb-orders-view.ts'
import '../../row-commands/ui/bpb-row-commands.ts'
import '../../row-commands/ui/bpb-row-results.ts'
import '../../order-notes/ui/bpb-note-sheet.ts'
import '../../voice-commands/ui/bpb-talk-bar.ts'
import '../../voice-commands/ui/bpb-typed-command.ts'
import '../../voice-commands/ui/bpb-voice-results.ts'
import '../../walk-in/ui/bpb-walk-in.ts'
import '../../forecast/ui/bpb-forecast.ts'
import './bpb-lang-switch.ts'
import './bpb-toast.ts'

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
  backend!: Backend
  session!: SessionStore
  health: boolean | null = null // result of the one health read
  private shown = '' // the screen on show
  voice = false // Voice_Enabled (docs/specs/voice-commands R1.1), decided at start from the config and the browser
  private stores: { orders: OrdersStore; rows: RowCommandsStore; notes: NotesStore; walkIn: WalkInStore; forecast: ForecastStore;
    voice: VoiceStore | null } | null = null
  private readonly rerender = () => this.render()

  start({ backend, fromEmailLink, voice }: { backend: Backend; fromEmailLink: boolean; voice: boolean }) {
    this.backend = backend
    this.voice = voice
    this.session = new SessionStore(backend.auth, { fromEmailLink })
    this.replaceChildren(view())
    $('.signout', this).addEventListener('click', () => this.session.signOut())
    this.session.addEventListener('change', this.rerender)
    locale.addEventListener('change', this.rerender)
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
    applyI18n($('.foot', this))
    const state = this.session.state
    if (state !== this.shown) this.showScreen(state)

    const signedIn = state === 'ok'
    const status = $('.status', this)
    status.hidden = !(signedIn && this.health !== null)
    status.classList.toggle('bad', this.health === false)
    status.textContent = t(this.health ? 'app.connected' : 'app.unreachable')
    $('.signout', this).hidden = !signedIn

    const healthLine = $('.health', this)
    healthLine.hidden = !location.hash.startsWith('#/health')
    healthLine.textContent = t(this.health ? 'health.ok' : 'health.bad')
    if (state === 'loading' || state === 'denied') applyI18n($('.screen', this))
  }

  private showScreen(state: SessionState) {
    this.shown = state
    const screen = $('.screen', this)
    if (state !== 'ok' && this.stores) { // signed out: stop listening to orders
      const { orders, rows, notes, walkIn, forecast, voice } = this.stores
      orders.stop(); rows.stop(); notes.stop(); walkIn.stop(); forecast.stop(); voice?.stop()
      this.stores = null
    }
    this.querySelector('.page')?.classList.toggle('voice', state === 'ok' && this.voice)
    if (state === 'loading') {
      const p = document.createElement('div')
      p.className = 'center'
      p.dataset.i18n = 'app.loading'
      screen.replaceChildren(p)
    } else if (state === 'signedout' || state === 'setpassword') {
      const form = document.createElement(state === 'signedout' ? 'bpb-login-form' : 'bpb-set-password-form') as BpbLoginForm
      form.session = this.session
      screen.replaceChildren(form)
    } else if (state === 'denied') {
      const box = deniedView()
      box.querySelector('button')?.addEventListener('click', () => this.session.signOut())
      screen.replaceChildren(box)
    } else {
      this.showOrders(screen)
    }
  }

  private showOrders(screen: HTMLElement) {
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
    this.stores = { orders, rows, notes, walkIn, forecast, voice }

    const ordersView = document.createElement('bpb-orders-view') as BpbOrdersView
    ordersView.store = orders
    const commands = document.createElement('bpb-row-commands') as BpbRowCommands
    commands.store = rows
    // order-notes R1.1: 🎤 Note in front of the tray's own buttons, off when the microphone can't be used (R1.2)
    commands.actions = [{ op: 'note', labelKey: 'row.note', enabled: () => !notes.off, onTap: (o) => notes.sheet.open(o) }]
    notes.addEventListener('change', () => commands.sync())
    const noteSheet = document.createElement('bpb-note-sheet') as BpbNoteSheet
    noteSheet.store = notes
    const walkInDialog = document.createElement('bpb-walk-in') as BpbWalkIn
    walkInDialog.store = walkIn
    screen.replaceChildren(ordersView, commands, noteSheet, walkInDialog)

    const slot = ordersView.querySelector('[data-slot=results]')
    const results = document.createElement('bpb-row-results') as BpbRowResults
    results.store = rows
    slot?.append(results)
    if (voice) this.showVoice(screen, voice, slot)
    const panel = document.createElement('bpb-forecast') as BpbForecast
    panel.store = forecast
    ordersView.querySelector('[data-slot=forecast]')?.append(panel)

    rows.start()
    orders.start()
    notes.start()
    walkIn.start()
    forecast.start() // after orders: the list never waits for the forecast (Q-PERF-1)
    voice?.start()
  }

  /** voice-commands R1.1, R2.1: the talk bar, or the typed field once the microphone is refused. */
  private showVoice(screen: HTMLElement, voice: VoiceStore, slot: Element | null) {
    const results = document.createElement('bpb-voice-results') as BpbVoiceResults
    results.store = voice
    slot?.append(results)
    const talk = document.createElement('bpb-talk-bar') as BpbTalkBar
    talk.store = voice
    const typed = document.createElement('bpb-typed-command') as BpbTypedCommand
    typed.store = voice
    const swap = () => { talk.hidden = voice.micDenied; typed.hidden = !voice.micDenied }
    voice.addEventListener('change', swap)
    swap()
    screen.append(talk, typed)
  }
}
customElements.define('bpb-app', BpbApp)
