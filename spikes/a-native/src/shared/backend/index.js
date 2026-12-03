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
 *   voiceCommands: VoiceRepo,
 * }} Backend
 */

/**
 * Voice commands (specs/voice-commands design, Data Models): the web stores what was said; the Assistant applies it.
 * @typedef {'queued' | 'processing' | 'done' | 'failed' | 'dismissed'} CommandStatus
 * @typedef {{ op?: 'add' | 'reduce' | 'set' | 'cancel' | 'delete', order_id?: string, customer_name?: string,
 *   quantity?: number, delta?: number, error?: string, detail?: string, candidates?: string[] }} CommandResult
 *   `quantity` is the order total after the change; `error`, `detail` and `candidates` describe a failure.
 * @typedef {{ id: string, transcript: string, delivery_date: string, status: CommandStatus, result: CommandResult | null }} VoiceCommand
 * @typedef {{
 *   send(transcript: string, date: string): Promise<VoiceCommand>,
 *   get(ids: string[]): Promise<VoiceCommand[]>,
 *   dismiss(id: string): Promise<boolean>,
 *   subscribe(onChange: (c: VoiceCommand) => void): () => void,
 * }} VoiceRepo
 *   `dismiss` answers false when the command is no longer queued, so it could not be dropped.
 */

/** @param {import('../config.js').Config} config @returns {Promise<Backend>} */
export async function createBackend(config) {
  if (!hasBackend(config)) return createDemoBackend()
  const { createSupabaseBackend } = await import('./supabase.js')
  return createSupabaseBackend(/** @type {Required<typeof config>} */ (config))
}
