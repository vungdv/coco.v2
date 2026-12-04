// Configuration as data (12-factor): CI writes config.json from repository variables at deploy.
// No file or empty values → the app says it is not configured. `voice: "1"` turns voice commands on.

/** @typedef {{ supabaseUrl?: string, supabaseAnonKey?: string, voice?: string }} Config */

/** @returns {Promise<Config>} */
export async function loadConfig() {
  try {
    const res = await fetch('config.json', { cache: 'no-cache' })
    return res.ok ? await res.json() : {}
  } catch { return {} }
}

/** @param {Config} c @returns {c is Config & { supabaseUrl: string, supabaseAnonKey: string }} */
export const hasBackend = (c) => !!(c.supabaseUrl && c.supabaseAnonKey)

/** Voice_Enabled (docs/specs/voice-commands R1.1): speech exists AND the deployment turns voice on. */
export const voiceOn = (/** @type {Config} */ c, /** @type {boolean} */ hasSpeech) => hasSpeech && c.voice === '1'
