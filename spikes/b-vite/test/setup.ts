// Test setup: an in-memory localStorage (Node has none without a flag).
const data = new Map<string, string>()
globalThis.localStorage = {
  getItem: (k) => data.get(k) ?? null,
  setItem: (k, v) => { data.set(k, String(v)) },
  removeItem: (k) => { data.delete(k) },
  clear: () => data.clear(),
  key: (i) => [...data.keys()][i] ?? null,
  get length() { return data.size },
}
