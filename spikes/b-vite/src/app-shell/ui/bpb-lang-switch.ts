// EN / VI switch (docs/specs/app-shell R2).
import { locale, locales, setLocale, t } from '../../shared/i18n/index.ts'

export class BpbLangSwitch extends HTMLElement {
  private readonly rerender = () => this.render()

  connectedCallback() {
    const group = document.createElement('div')
    group.className = 'lang'
    group.setAttribute('role', 'group')
    for (const l of locales) {
      const b = document.createElement('button')
      b.type = 'button'
      b.lang = l
      b.textContent = l.toUpperCase()
      b.addEventListener('click', () => setLocale(l))
      group.append(b)
    }
    this.replaceChildren(group)
    locale.addEventListener('change', this.rerender)
    this.render()
  }
  disconnectedCallback() { locale.removeEventListener('change', this.rerender) }

  render() {
    this.querySelector('.lang')?.setAttribute('aria-label', t('app.language'))
    for (const b of this.querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.lang === locale.value))
  }
}
customElements.define('bpb-lang-switch', BpbLangSwitch)
