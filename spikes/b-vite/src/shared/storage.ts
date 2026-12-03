// Best-effort localStorage. Keys are namespaced by the page path, so the two spikes and coco
// (same origin: vungdv.github.io) never read each other's cached orders.

const ns = typeof location === 'undefined' ? 'bpb:' : `bpb:${location.pathname}:`

export function readJSON(key: string): unknown {
  try {
    const raw = localStorage.getItem(ns + key)
    return raw ? JSON.parse(raw) : null
  } catch { return null }
}

export function writeJSON(key: string, value: unknown): void {
  try { localStorage.setItem(ns + key, JSON.stringify(value)) } catch { /* full or blocked: caching is optional */ }
}

/** Shared across apps on purpose: a phone keeps its language. */
export function readGlobal(key: string): string | null {
  try { return localStorage.getItem(key) } catch { return null }
}
export function writeGlobal(key: string, value: string): void {
  try { localStorage.setItem(key, value) } catch { /* ignore */ }
}

/** The storage key for a namespaced entry, e.g. to match `storage` events from other tabs. */
export const storageKey = (key: string) => ns + key
