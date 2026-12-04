// Published DOM contracts between features (docs/specs/app-shell/2.design.md, "events").
// Features never import each other; they talk through these events on `window`.

export const EVENTS = Object.freeze({
  toast: 'bpb:toast',               // { key }
  orderChanged: 'bpb:order-changed', // { orderId }
  dateChanged: 'bpb:date-changed',   // { date }
  rowResult: 'bpb:row-result',       // { result } a command saved elsewhere, shown in the row result bar
  walkInName: 'bpb:walk-in-name',    // { heard, date } the talk bar hands the words heard to walk-in
})

/** @param {string} name @param {unknown} [detail] */
export function emit(name, detail) {
  window.dispatchEvent(new CustomEvent(name, { detail }))
}

/**
 * @template T
 * @param {string} name
 * @param {(detail: T) => void} handler
 * @returns {() => void} unsubscribe
 */
export function on(name, handler) {
  /** @param {Event} e */
  const listener = (e) => handler(/** @type {CustomEvent<T>} */ (e).detail)
  window.addEventListener(name, listener)
  return () => window.removeEventListener(name, listener)
}
