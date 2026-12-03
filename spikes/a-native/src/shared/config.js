// Configuration as data (12-factor): CI writes config.json from repository variables at deploy.
// No file, empty values, or ?demo in the URL → demo mode.

/** @typedef {{ supabaseUrl?: string, supabaseAnonKey?: string }} Config */

/** @returns {Promise<Config>} */
export async function loadConfig() {
  if (new URLSearchParams(location.search).has('demo')) return {}
  try {
    const res = await fetch('config.json', { cache: 'no-cache' })
    return res.ok ? await res.json() : {}
  } catch { return {} }
}

/** @param {Config} c */
export const hasBackend = (c) => !!(c.supabaseUrl && c.supabaseAnonKey)
