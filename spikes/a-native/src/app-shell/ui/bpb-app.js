// The page (specs/app-shell): one screen per session state, the footer, the health line.
// The shell is the only place that knows every feature: it creates their stores and places their elements.
import { $, template } from '../../shared/dom.js'
import { applyI18n, locale, t } from '../../shared/i18n/index.js'
import { SessionStore } from '../../auth/session.js'
import { OrdersStore } from '../../orders/store.js'
import { RowCommandsStore } from '../../row-commands/store.js'
import '../../auth/ui/bpb-login-form.js'
import '../../auth/ui/bpb-set-password-form.js'
import '../../orders/ui/bpb-orders-view.js'
import '../../row-commands/ui/bpb-row-commands.js'
import '../../row-commands/ui/bpb-row-results.js'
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
  /** @type {{ orders: OrdersStore, rows: RowCommandsStore } | null} */
  #stores = null
  #render = () => this.render()

  /**
   * @param {{ backend: import('../../shared/backend/index.js').Backend, fromEmailLink: boolean }} deps
   */
  start({ backend, fromEmailLink }) {
    this.backend = backend
    this.session = new SessionStore(backend.auth, { demo: backend.mode === 'demo', fromEmailLink })
    this.replaceChildren(view())
    this.querySelector('.signout')?.addEventListener('click', () => this.session.signOut())
    this.session.addEventListener('change', this.#render)
    locale.addEventListener('change', this.#render)
    this.session.init()
    this.render()
    if (backend.mode === 'supabase') backend.ping().then((ok) => { this.health = ok; this.render() })
  }

  render() {
    applyI18n(this.querySelector('.foot') ?? this)
    const state = this.session.state
    if (state !== this.#shown) this.#showScreen(state)

    const signedIn = this.backend.mode === 'supabase' && state === 'ok'
    const status = /** @type {HTMLElement} */ (this.querySelector('.status'))
    status.hidden = !(signedIn && this.health !== null)
    status.classList.toggle('bad', this.health === false)
    status.textContent = t(this.health ? 'app.connected' : 'app.unreachable')
    $('.signout', this).hidden = !signedIn

    const healthLine = /** @type {HTMLElement} */ (this.querySelector('.health'))
    healthLine.hidden = !location.hash.startsWith('#/health')
    healthLine.textContent = t(this.backend.mode === 'demo' ? 'health.demo' : this.health ? 'health.ok' : 'health.bad')
    const screen = /** @type {HTMLElement} */ (this.querySelector('.screen'))
    if (state === 'loading' || state === 'denied') applyI18n(screen)
  }

  /** @param {import('../../auth/session.js').SessionState} state */
  #showScreen(state) {
    this.#shown = state
    const screen = /** @type {HTMLElement} */ (this.querySelector('.screen'))
    if (state !== 'ok' && this.#stores) { // signed out: stop listening to orders
      this.#stores.orders.stop()
      this.#stores.rows.stop()
      this.#stores = null
    }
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
    const orders = new OrdersStore(this.backend)
    const rows = new RowCommandsStore(this.backend)
    this.#stores = { orders, rows }
    const view = /** @type {import('../../orders/ui/bpb-orders-view.js').BpbOrdersView} */ (document.createElement('bpb-orders-view'))
    view.store = orders
    const commands = /** @type {import('../../row-commands/ui/bpb-row-commands.js').BpbRowCommands} */ (document.createElement('bpb-row-commands'))
    commands.store = rows
    screen.replaceChildren(view, commands)
    const results = /** @type {import('../../row-commands/ui/bpb-row-results.js').BpbRowResults} */ (document.createElement('bpb-row-results'))
    results.store = rows
    view.querySelector('[data-slot=results]')?.append(results)
    rows.start()
    orders.start()
  }
}
customElements.define('bpb-app', BpbApp)
