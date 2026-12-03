// Test setup for Node's built-in runner: an in-memory localStorage (Node has none without a flag).
const data = new Map()
globalThis.localStorage = /** @type {Storage} */ ({
  getItem: (k) => (data.has(k) ? data.get(k) : null),
  setItem: (k, v) => { data.set(k, String(v)) },
  removeItem: (k) => { data.delete(k) },
  clear: () => data.clear(),
  key: (i) => [...data.keys()][i] ?? null,
  get length() { return data.size },
})
