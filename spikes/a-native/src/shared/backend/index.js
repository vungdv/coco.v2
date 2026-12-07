// The backend facade (docs/specs/app-shell/2.design.md). Features only see this interface, never supabase-js.
// Supabase's client is imported lazily: a page with no config never downloads it.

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
 *   listOrders(date: string): Promise<object[]>,
 *   listDayLines(date: string): Promise<{ date: string, lines: { quantity: number, placed_at: string }[] }>,
 *   rpc(name: string, params: Record<string, unknown>): Promise<any>,
 *   onOrdersChange(date: string, onChange: () => void): () => void,
 *   ping(): Promise<boolean>,
 *   auth: AuthPort,
 *   voiceCommands: VoiceRepo,
 * }} Backend
 */

/**
 * Voice commands (docs/specs/voice-commands design, Data Models): the web stores what was said; the Assistant applies it.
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

/** @param {{ supabaseUrl: string, supabaseAnonKey: string }} config @returns {Promise<Backend>} */
export async function createBackend(config) {
  const { createSupabaseBackend } = await import('./supabase.js')
  return createSupabaseBackend(config)
}
