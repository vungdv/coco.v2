// Configuration as data (12-factor): VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are read from the
// environment at build time. Empty values, or ?demo in the URL → demo mode.

export interface Config { supabaseUrl?: string; supabaseAnonKey?: string }

export function loadConfig(): Config {
  if (new URLSearchParams(location.search).has('demo')) return {}
  return { supabaseUrl: import.meta.env.VITE_SUPABASE_URL, supabaseAnonKey: import.meta.env.VITE_SUPABASE_ANON_KEY }
}

export const hasBackend = (c: Config): c is Required<Config> => !!(c.supabaseUrl && c.supabaseAnonKey)
