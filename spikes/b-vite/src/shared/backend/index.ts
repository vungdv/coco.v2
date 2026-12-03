// The backend facade (specs/app-shell/design.md). Features only see this interface, so they can't
// tell Supabase from demo mode. Supabase's client is imported lazily: demo mode never downloads it.
import { hasBackend, type Config } from '../config.ts'
import { createDemoBackend } from './demo.ts'

export interface User { app_metadata?: { role?: string } }

export interface AuthPort {
  getUser(): Promise<User | null>
  onChange(cb: (user: User | null) => void): () => void
  signIn(email: string, password: string): Promise<{ error?: string }>
  setPassword(password: string): Promise<{ error?: string }>
  signOut(): Promise<void>
}

export interface Backend {
  mode: 'supabase' | 'demo'
  /** Rows of `orders` with their `order_lines`, for one delivery date. */
  listOrders(date: string): Promise<object[]>
  /** POST /rest/v1/rpc/{name}: set_delivered, apply_order_command, add_order. */
  rpc<T = unknown>(name: string, params: Record<string, unknown>): Promise<T>
  /** Realtime changes on `orders` for one delivery date. Returns the unsubscribe function. */
  onOrdersChange(date: string, onChange: () => void): () => void
  ping(): Promise<boolean>
  auth: AuthPort
  voiceCommands: VoiceRepo
}

// Voice commands (specs/voice-commands design, Data Models): the web stores what was said; the Assistant applies it.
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

export async function createBackend(config: Config): Promise<Backend> {
  if (!hasBackend(config)) return createDemoBackend()
  const { createSupabaseBackend } = await import('./supabase.ts')
  return createSupabaseBackend(config)
}
