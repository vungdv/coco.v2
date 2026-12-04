// Sign-in form (docs/specs/auth R2). A native <form>: the browser checks `required` and `type=email`.
import { template } from '../../shared/dom.js'
import { applyI18n, locale, t } from '../../shared/i18n/index.js'

const view = template(`
  <form class="login">
    <h2 data-i18n="login.title"></h2>
    <label><span data-i18n="login.email"></span><input name="email" type="email" autocomplete="username" required></label>
    <label><span data-i18n="login.password"></span><input name="password" type="password" autocomplete="current-password" required></label>
    <p class="err" role="alert" hidden></p>
    <button class="btn primary"></button>
  </form>`)

export class BpbLoginForm extends HTMLElement {
  /** @type {import('../session.js').SessionStore} */
  session
  busy = false
  /** @type {import('../../shared/i18n/index.js').MessageKey | null} */
  error = null
  #render = () => this.render()

  connectedCallback() {
    this.replaceChildren(view())
    this.querySelector('form')?.addEventListener('submit', (e) => this.#submit(e))
    locale.addEventListener('change', this.#render)
    this.render()
  }
  disconnectedCallback() { locale.removeEventListener('change', this.#render) }

  /** @param {SubmitEvent} e */
  async #submit(e) {
    e.preventDefault()
    const data = new FormData(/** @type {HTMLFormElement} */ (e.currentTarget))
    this.busy = true
    this.error = null
    this.render()
    this.error = await this.session.signIn(String(data.get('email')), String(data.get('password')))
    this.busy = false
    this.render()
  }

  render() {
    applyI18n(this)
    const err = /** @type {HTMLElement} */ (this.querySelector('.err'))
    err.hidden = !this.error
    err.textContent = this.error ? t(this.error) : ''
    const button = /** @type {HTMLButtonElement} */ (this.querySelector('button'))
    button.disabled = this.busy
    button.textContent = t(this.busy ? 'login.busy' : 'login.submit')
  }
}
customElements.define('bpb-login-form', BpbLoginForm)
