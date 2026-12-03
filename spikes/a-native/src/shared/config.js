// Configuration as data (12-factor): CI writes config.json from repository variables at deploy.
// No file, empty values, or ?demo in the URL → demo mode. `voice: "1"` turns voice commands on with Supabase.

/** @typedef {{ supabaseUrl?: string, supabaseAnonKey?: string, voice?: string }} Config */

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

/** Voice_Enabled (specs/voice-commands R1.1): speech exists AND (demo mode OR the deployment turns voice on). */
export const voiceOn = (/** @type {Config} */ c, /** @type {boolean} */ hasSpeech) => hasSpeech && (!hasBackend(c) || c.voice === '1')
