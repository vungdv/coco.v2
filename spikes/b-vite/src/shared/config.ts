// Configuration as data (12-factor): VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are read from the
// environment at build time. Empty values → the app says it is not configured. VITE_VOICE=1 turns voice commands on.

export interface Config { supabaseUrl?: string; supabaseAnonKey?: string; voice?: string }

export function loadConfig(): Config {
  return { supabaseUrl: import.meta.env.VITE_SUPABASE_URL, supabaseAnonKey: import.meta.env.VITE_SUPABASE_ANON_KEY,
    voice: import.meta.env.VITE_VOICE }
}

export const hasBackend = (c: Config): c is Config & { supabaseUrl: string; supabaseAnonKey: string } =>
  !!(c.supabaseUrl && c.supabaseAnonKey)

/** Voice_Enabled (docs/specs/voice-commands R1.1): speech exists AND the deployment turns voice on. */
export const voiceOn = (c: Config, hasSpeech: boolean) => hasSpeech && c.voice === '1'
