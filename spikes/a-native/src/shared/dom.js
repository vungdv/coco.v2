// Small DOM helpers. Templates hold static markup only; data always goes in with textContent.

/**
 * A factory that clones the first element of a static HTML template.
 * @template {Element} [E=HTMLElement]
 * @param {string} markup static markup, never data
 * @returns {() => E}
 */
export function template(markup) {
  const tpl = document.createElement('template')
  tpl.innerHTML = markup.trim()
  // importNode (not cloneNode) creates the copy in this document, so custom elements in it upgrade at once.
  return () => /** @type {E} */ (document.importNode(/** @type {Element} */ (tpl.content.firstElementChild), true))
}

/**
 * Keyed list update: reuses and moves existing children instead of recreating them, so per-row
 * state (an open tray, focus, the expanded class) survives a refresh.
 * @template T
 * @param {Element} parent
 * @param {readonly T[]} items
 * @param {(item: T) => string} keyOf
 * @param {(item: T) => HTMLElement} create
 * @param {(el: HTMLElement, item: T) => void} update
 */
export function renderList(parent, items, keyOf, create, update) {
  /** @type {Map<string, HTMLElement>} */
  const old = new Map()
  for (const el of /** @type {HTMLCollectionOf<HTMLElement>} */ (parent.children)) {
    if (el.dataset.key) old.set(el.dataset.key, el)
  }
  items.forEach((item, i) => {
    const key = keyOf(item)
    let el = old.get(key)
    if (el) old.delete(key)
    else { el = create(item); el.dataset.key = key }
    update(el, item)
    if (parent.children[i] !== el) parent.insertBefore(el, parent.children[i] ?? null)
  })
  old.forEach((el) => el.remove())
}

/** The element for `sel` inside `root` (the markup comes from our own templates, so it exists). */
export const $ = (/** @type {string} */ sel, /** @type {ParentNode} */ root) => /** @type {HTMLElement} */ (root.querySelector(sel))
/** The button for `sel` inside `root`. */
export const $btn = (/** @type {string} */ sel, /** @type {ParentNode} */ root) => /** @type {HTMLButtonElement} */ (root.querySelector(sel))

/** Is the browser online? (A store for it would be overkill: features listen to 'online'/'offline'.) */
export const isOnline = () => navigator.onLine
