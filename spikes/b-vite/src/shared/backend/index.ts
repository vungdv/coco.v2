// The backend facade (docs/specs/app-shell/2.design.md). Features only see this interface, never supabase-js.
// Supabase's client is imported lazily: a page with no config never downloads it.

export interface User { app_metadata?: { role?: string } }

export interface AuthPort {
  getUser(): Promise<User | null>
  onChange(cb: (user: User | null) => void): () => void
  signIn(email: string, password: string): Promise<{ error?: string }>
  setPassword(password: string): Promise<{ error?: string }>
  signOut(): Promise<void>
}

export interface Backend {
  /** Rows of `orders` with their `order_lines`, for one delivery date. */
  listOrders(date: string): Promise<object[]>
  /** One day's Lines, portions and times only (docs/specs/forecast design, Contracts). */
  listDayLines(date: string): Promise<{ date: string; lines: { quantity: number; placed_at: string }[] }>
  /** POST /rest/v1/rpc/{name}: set_delivered, apply_order_command, add_order. */
  rpc<T = unknown>(name: string, params: Record<string, unknown>): Promise<T>
  /** Realtime changes on `orders` for one delivery date. Returns the unsubscribe function. */
  onOrdersChange(date: string, onChange: () => void): () => void
  ping(): Promise<boolean>
  auth: AuthPort
  voiceCommands: VoiceRepo
}

// Voice commands (docs/specs/voice-commands design, Data Models): the web stores what was said; the Assistant applies it.
export type CommandStatus = 'queued' | 'processing' | 'done' | 'failed' | 'dismissed'
export interface CommandResult {
  op?: 'add' | 'reduce' | 'set' | 'cancel' | 'delete'
  order_id?: string
  customer_name?: string
  quantity?: number // the order total after the change
  delta?: number
  error?: string // a failure: its reason, the name heard and the customers it matched
  detail?: string
  candidates?: string[]
}
export interface VoiceCommand {
  id: string
  transcript: string
  delivery_date: string
  status: CommandStatus
  result: CommandResult | null
}
export interface VoiceRepo {
  send(transcript: string, date: string): Promise<VoiceCommand>
  get(ids: string[]): Promise<VoiceCommand[]>
  /** False when the command is no longer queued, so it could not be dropped. */
  dismiss(id: string): Promise<boolean>
  subscribe(onChange: (c: VoiceCommand) => void): () => void
}

export async function createBackend(config: { supabaseUrl: string; supabaseAnonKey: string }): Promise<Backend> {
  const { createSupabaseBackend } = await import('./supabase.ts')
  return createSupabaseBackend(config)
}
