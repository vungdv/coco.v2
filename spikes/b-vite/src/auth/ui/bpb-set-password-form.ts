// Set a password from an invite or recovery email (docs/specs/auth R3). The browser enforces minlength.
import { $, template } from '../../shared/dom.ts'
import { applyI18n, locale, t } from '../../shared/i18n/index.ts'
import type { SessionStore } from '../session.ts'

const view = template(`
  <form class="login">
    <h2 data-i18n="setpw.title"></h2>
    <label><span data-i18n="setpw.password"></span><input name="password" type="password" autocomplete="new-password" minlength="8" required></label>
    <p class="err" role="alert" hidden></p>
    <button class="btn primary"></button>
  </form>`)

export class BpbSetPasswordForm extends HTMLElement {
  session!: SessionStore
  busy = false
  error = ''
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
    this.error = ''
    this.render()
    this.error = (await this.session.setPassword(String(data.get('password')))) ?? ''
    this.busy = false
    this.render()
  }

  render() {
    applyI18n(this)
    const err = $('.err', this)
    err.hidden = !this.error
    err.textContent = this.error
    const button = $<HTMLButtonElement>('button', this)
    button.disabled = this.busy
    button.textContent = t(this.busy ? 'setpw.busy' : 'setpw.submit')
  }
}
customElements.define('bpb-set-password-form', BpbSetPasswordForm)
