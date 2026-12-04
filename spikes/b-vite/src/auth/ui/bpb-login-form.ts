// Sign-in form (docs/specs/auth R2). A native <form>: the browser checks `required` and `type=email`.
import { $, template } from '../../shared/dom.ts'
import { applyI18n, locale, t, type MessageKey } from '../../shared/i18n/index.ts'
import type { SessionStore } from '../session.ts'

const view = template(`
  <form class="login">
    <h2 data-i18n="login.title"></h2>
    <label><span data-i18n="login.email"></span><input name="email" type="email" autocomplete="username" required></label>
    <label><span data-i18n="login.password"></span><input name="password" type="password" autocomplete="current-password" required></label>
    <p class="err" role="alert" hidden></p>
    <button class="btn primary"></button>
  </form>`)

export class BpbLoginForm extends HTMLElement {
  session!: SessionStore
  busy = false
  error: MessageKey | null = null
  private readonly rerender = () => this.render()

  connectedCallback() {
    this.replaceChildren(view())
    $('form', this).addEventListener('submit', (e) => this.submit(e as SubmitEvent))
    locale.addEventListener('change', this.rerender)
    this.render()
  }
  disconnectedCallback() { locale.removeEventListener('change', this.rerender) }

  private async submit(e: SubmitEvent) {
    e.preventDefault()
    const data = new FormData(e.currentTarget as HTMLFormElement)
    this.busy = true
    this.error = null
    this.render()
    this.error = await this.session.signIn(String(data.get('email')), String(data.get('password')))
    this.busy = false
    this.render()
  }

  render() {
    applyI18n(this)
    const err = $('.err', this)
    err.hidden = !this.error
    err.textContent = this.error ? t(this.error) : ''
    const button = $<HTMLButtonElement>('button', this)
    button.disabled = this.busy
    button.textContent = t(this.busy ? 'login.busy' : 'login.submit')
  }
}
customElements.define('bpb-login-form', BpbLoginForm)
