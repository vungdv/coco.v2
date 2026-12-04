// Language: saved choice, then the browser's languages, else English (docs/specs/app-shell R2).
// `locale` is an EventTarget: elements listen to 'change' and re-translate themselves.
import { readGlobal, writeGlobal } from '../storage.js'
import { en, vi } from './messages.js'

/** @typedef {'en' | 'vi'} Locale */
/** @typedef {import('./messages.js').MessageKey} MessageKey */

const catalogs = { en, vi }
/** BCP 47 tags handed to Intl formatters. */
export const intlTag = /** @type {const} */ ({ en: 'en-US', vi: 'vi-VN' })
/** @type {Locale[]} */
export const locales = ['en', 'vi']
const STORAGE_KEY = 'bpb:locale' // shared with coco on purpose

/**
 * @param {string | null} saved
 * @param {readonly string[]} preferred
 * @returns {Locale}
 */
export function detectLocale(saved, preferred) {
  if (saved === 'en' || saved === 'vi') return saved
  for (const tag of preferred) {
    const base = tag.toLowerCase().split('-')[0]
    if (base === 'en' || base === 'vi') return base
  }
  return 'en'
}

/**
 * Translate `key` for `l`, filling `{param}` placeholders.
 * @param {Locale} l @param {MessageKey} key @param {Record<string, string | number>} [params]
 */
export function translate(l, key, params) {
  const msg = catalogs[l][key] ?? en[key] ?? key
  return params ? msg.replace(/\{(\w+)\}/g, (m, p) => (p in params ? String(params[p]) : m)) : msg
}

class LocaleStore extends EventTarget {
  /** @param {Locale} value */
  constructor(value) { super(); this.value = value }
}

const preferred = typeof navigator === 'undefined' ? [] : navigator.languages ?? [navigator.language]
export const locale = new LocaleStore(detectLocale(readGlobal(STORAGE_KEY), preferred))

function applyDocumentLang() {
  if (typeof document !== 'undefined') document.documentElement.lang = locale.value
}
applyDocumentLang()

/** @param {Locale} l */
export function setLocale(l) {
  locale.value = l
  applyDocumentLang()
  writeGlobal(STORAGE_KEY, l)
  locale.dispatchEvent(new Event('change'))
}

/** @param {MessageKey} key @param {Record<string, string | number>} [params] */
export const t = (key, params) => translate(locale.value, key, params)

/** The active locale's Intl tag, e.g. 'vi-VN'. */
export const tag = () => intlTag[locale.value]

/**
 * Fill static labels: `data-i18n="key"` sets the text, `data-i18n-label="key"` sets aria-label.
 * @param {ParentNode} root
 */
export function applyI18n(root) {
  for (const el of root.querySelectorAll('[data-i18n]')) el.textContent = t(/** @type {MessageKey} */ (el.getAttribute('data-i18n')))
  for (const el of root.querySelectorAll('[data-i18n-label]')) el.setAttribute('aria-label', t(/** @type {MessageKey} */ (el.getAttribute('data-i18n-label'))))
}
