// Published DOM contracts between features (docs/specs/app-shell/2.design.md, "events").
// Features never import each other; they talk through these events on `window`.

export const EVENTS = Object.freeze({
  toast: 'bpb:toast',               // { key }
  orderChanged: 'bpb:order-changed', // { orderId }
  dateChanged: 'bpb:date-changed',   // { date }
  rowResult: 'bpb:row-result',       // { result } a command saved elsewhere, shown in the row result bar
  walkInName: 'bpb:walk-in-name',    // { heard, date } the talk bar hands the words heard to walk-in
})

export function emit(name: string, detail?: unknown): void {
  window.dispatchEvent(new CustomEvent(name, { detail }))
}

/** Returns the unsubscribe function. */
export function on<T>(name: string, handler: (detail: T) => void): () => void {
  const listener = (e: Event) => handler((e as CustomEvent<T>).detail)
  window.addEventListener(name, listener)
  return () => window.removeEventListener(name, listener)
}
