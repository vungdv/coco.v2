// The backend facade (specs/app-shell/design.md). Features only see this interface, so they can't
// tell Supabase from demo mode. Supabase's client is imported lazily: demo mode never downloads it.
import { hasBackend } from '../config.js'
import { createDemoBackend } from './demo.js'

/**
 * @typedef {{ app_metadata?: { role?: string } }} User
 * @typedef {{
 *   getUser(): Promise<User | null>,
 *   onChange(cb: (user: User | null) => void): () => void,
 *   signIn(email: string, password: string): Promise<{ error?: string }>,
 *   setPassword(password: string): Promise<{ error?: string }>,
 *   signOut(): Promise<void>,
 * }} AuthPort
 * @typedef {{
 *   mode: 'supabase' | 'demo',
 *   listOrders(date: string): Promise<object[]>,
 *   rpc(name: string, params: Record<string, unknown>): Promise<any>,
 *   onOrdersChange(date: string, onChange: () => void): () => void,
 *   ping(): Promise<boolean>,
 *   auth: AuthPort,
 * }} Backend
 */

/** @param {import('../config.js').Config} config @returns {Promise<Backend>} */
export async function createBackend(config) {
  if (!hasBackend(config)) return createDemoBackend()
  const { createSupabaseBackend } = await import('./supabase.js')
  return createSupabaseBackend(/** @type {Required<typeof config>} */ (config))
}
