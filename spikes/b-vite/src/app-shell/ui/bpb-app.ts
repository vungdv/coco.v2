// The page (specs/app-shell): one screen per session state, the footer, the health line.
// The shell is the only place that knows every feature: it creates their stores and places their elements.
import { $, template } from '../../shared/dom.ts'
import { applyI18n, locale, t } from '../../shared/i18n/index.ts'
import type { Backend } from '../../shared/backend/index.ts'
import { SessionStore, type SessionState } from '../../auth/session.ts'
import { OrdersStore } from '../../orders/store.ts'
import { RowCommandsStore } from '../../row-commands/store.ts'
import type { BpbLoginForm } from '../../auth/ui/bpb-login-form.ts'
import type { BpbOrdersView } from '../../orders/ui/bpb-orders-view.ts'
import type { BpbRowCommands } from '../../row-commands/ui/bpb-row-commands.ts'
import type { BpbRowResults } from '../../row-commands/ui/bpb-row-results.ts'
import '../../auth/ui/bpb-login-form.ts'
import '../../auth/ui/bpb-set-password-form.ts'
import '../../orders/ui/bpb-orders-view.ts'
import '../../row-commands/ui/bpb-row-commands.ts'
import '../../row-commands/ui/bpb-row-results.ts'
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
  private stores: { orders: OrdersStore; rows: RowCommandsStore } | null = null
  private readonly rerender = () => this.render()

  start({ backend, fromEmailLink }: { backend: Backend; fromEmailLink: boolean }) {
    this.backend = backend
    this.session = new SessionStore(backend.auth, { demo: backend.mode === 'demo', fromEmailLink })
    this.replaceChildren(view())
    $('.signout', this).addEventListener('click', () => this.session.signOut())
    this.session.addEventListener('change', this.rerender)
    locale.addEventListener('change', this.rerender)
    this.session.init()
    this.render()
    if (backend.mode === 'supabase') backend.ping().then((ok) => { this.health = ok; this.render() })
  }

  render() {
    applyI18n($('.foot', this))
    const state = this.session.state
    if (state !== this.shown) this.showScreen(state)

    const signedIn = this.backend.mode === 'supabase' && state === 'ok'
    const status = $('.status', this)
    status.hidden = !(signedIn && this.health !== null)
    status.classList.toggle('bad', this.health === false)
    status.textContent = t(this.health ? 'app.connected' : 'app.unreachable')
    $('.signout', this).hidden = !signedIn

    const healthLine = $('.health', this)
    healthLine.hidden = !location.hash.startsWith('#/health')
    healthLine.textContent = t(this.backend.mode === 'demo' ? 'health.demo' : this.health ? 'health.ok' : 'health.bad')
    if (state === 'loading' || state === 'denied') applyI18n($('.screen', this))
  }

  private showScreen(state: SessionState) {
    this.shown = state
    const screen = $('.screen', this)
    if (state !== 'ok' && this.stores) { // signed out: stop listening to orders
      this.stores.orders.stop()
      this.stores.rows.stop()
      this.stores = null
    }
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
    const orders = new OrdersStore(this.backend)
    const rows = new RowCommandsStore(this.backend)
    this.stores = { orders, rows }
    const ordersView = document.createElement('bpb-orders-view') as BpbOrdersView
    ordersView.store = orders
    const commands = document.createElement('bpb-row-commands') as BpbRowCommands
    commands.store = rows
    screen.replaceChildren(ordersView, commands)
    const results = document.createElement('bpb-row-results') as BpbRowResults
    results.store = rows
    ordersView.querySelector('[data-slot=results]')?.append(results)
    rows.start()
    orders.start()
  }
}
customElements.define('bpb-app', BpbApp)
