// Small DOM helpers. Templates hold static markup only; data always goes in with textContent.

/** A factory that clones the first element of a static HTML template (static markup, never data). */
export function template<E extends Element = HTMLElement>(markup: string): () => E {
  const tpl = document.createElement('template')
  tpl.innerHTML = markup.trim()
  // importNode (not cloneNode) creates the copy in this document, so custom elements in it upgrade at once.
  return () => document.importNode(tpl.content.firstElementChild as E, true)
}

/**
 * Keyed list update: reuses and moves existing children instead of recreating them, so per-row
 * state (an open tray, focus, the expanded class) survives a refresh.
 */
export function renderList<T>(
  parent: Element, items: readonly T[], keyOf: (item: T) => string,
  create: (item: T) => HTMLElement, update: (el: HTMLElement, item: T) => void,
): void {
  const old = new Map<string, HTMLElement>()
  for (const el of parent.children as HTMLCollectionOf<HTMLElement>) {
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
export const $ = <E extends Element = HTMLElement>(sel: string, root: ParentNode) => root.querySelector(sel) as E
