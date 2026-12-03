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
}

export async function createBackend(config: Config): Promise<Backend> {
  if (!hasBackend(config)) return createDemoBackend()
  const { createSupabaseBackend } = await import('./supabase.ts')
  return createSupabaseBackend(config)
}
