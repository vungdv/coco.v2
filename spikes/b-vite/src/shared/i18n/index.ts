// Language: saved choice, then the browser's languages, else English (docs/specs/app-shell R2).
// `locale` is an EventTarget: elements listen to 'change' and re-translate themselves.
import { readGlobal, writeGlobal } from '../storage.ts'
import { en, vi, type MessageKey, type Messages } from './messages.ts'

export type Locale = 'en' | 'vi'
export type { MessageKey }

const catalogs: Record<Locale, Messages> = { en, vi }
/** BCP 47 tags handed to Intl formatters. */
export const intlTag: Record<Locale, string> = { en: 'en-US', vi: 'vi-VN' }
export const locales: Locale[] = ['en', 'vi']
const STORAGE_KEY = 'bpb:locale' // shared with coco on purpose

export function detectLocale(saved: string | null, preferred: readonly string[]): Locale {
  if (saved === 'en' || saved === 'vi') return saved
  for (const tag of preferred) {
    const base = tag.toLowerCase().split('-')[0]
    if (base === 'en' || base === 'vi') return base
  }
  return 'en'
}

/** Translate `key` for `l`, filling `{param}` placeholders. */
export function translate(l: Locale, key: MessageKey, params?: Record<string, string | number>): string {
  const msg = catalogs[l][key] ?? en[key] ?? key
  return params ? msg.replace(/\{(\w+)\}/g, (m, p: string) => (p in params ? String(params[p]) : m)) : msg
}

class LocaleStore extends EventTarget {
  value: Locale
  constructor(value: Locale) { super(); this.value = value }
}

const preferred = typeof navigator === 'undefined' ? [] : navigator.languages ?? [navigator.language]
export const locale = new LocaleStore(detectLocale(readGlobal(STORAGE_KEY), preferred))

function applyDocumentLang() {
  if (typeof document !== 'undefined') document.documentElement.lang = locale.value
}
applyDocumentLang()

export function setLocale(l: Locale): void {
  locale.value = l
  applyDocumentLang()
  writeGlobal(STORAGE_KEY, l)
  locale.dispatchEvent(new Event('change'))
}

export const t = (key: MessageKey, params?: Record<string, string | number>) => translate(locale.value, key, params)

/** The active locale's Intl tag, e.g. 'vi-VN'. */
export const tag = () => intlTag[locale.value]

/** Fill static labels: `data-i18n="key"` sets the text, `data-i18n-label="key"` sets aria-label. */
export function applyI18n(root: ParentNode): void {
  for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = t(el.getAttribute('data-i18n') as MessageKey)
  for (const el of root.querySelectorAll('[data-i18n-label]')) el.setAttribute('aria-label', t(el.getAttribute('data-i18n-label') as MessageKey))
}
