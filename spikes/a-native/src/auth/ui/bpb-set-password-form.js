// Set a password from an invite or recovery email (docs/specs/auth R3). The browser enforces minlength.
import { template } from '../../shared/dom.js'
import { applyI18n, locale, t } from '../../shared/i18n/index.js'

const view = template(`
  <form class="login">
    <h2 data-i18n="setpw.title"></h2>
    <label><span data-i18n="setpw.password"></span><input name="password" type="password" autocomplete="new-password" minlength="8" required></label>
    <p class="err" role="alert" hidden></p>
    <button class="btn primary"></button>
  </form>`)

export class BpbSetPasswordForm extends HTMLElement {
  /** @type {import('../session.js').SessionStore} */
  session
  busy = false
  error = ''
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
    this.error = ''
    this.render()
    this.error = (await this.session.setPassword(String(data.get('password')))) ?? ''
    this.busy = false
    this.render()
  }

  render() {
    applyI18n(this)
    const err = /** @type {HTMLElement} */ (this.querySelector('.err'))
    err.hidden = !this.error
    err.textContent = this.error
    const button = /** @type {HTMLButtonElement} */ (this.querySelector('button'))
    button.disabled = this.busy
    button.textContent = t(this.busy ? 'setpw.busy' : 'setpw.submit')
  }
}
customElements.define('bpb-set-password-form', BpbSetPasswordForm)
