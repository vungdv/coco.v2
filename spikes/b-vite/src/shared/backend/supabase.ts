// Supabase implementation of the backend facade. The data model and RPCs are coco's, unchanged.
// Every HTTP request goes through tracedFetch: 10 s timeout, traceparent header, telemetry.
import { createClient, type RealtimeChannel, type User as SupabaseUser } from '@supabase/supabase-js'
import { tracedFetch } from '../http.ts'
import type { Backend, User } from './index.ts'

/** The orders contract: one customer order per row with its immutable lines (spec v2). */
/** Only the role is part of the contract; the rest of Supabase's user stays here. */
const toUser = (u?: SupabaseUser | null): User | null =>
  u ? { app_metadata: { role: typeof u.app_metadata.role === 'string' ? u.app_metadata.role : undefined } } : null

/** Load_Limit (specs/orders design): far above the busiest day, so it never hides a real order. */
export const ORDERS_LIMIT = 500

export const ORDER_COLUMNS =
  'id,customer_name,delivery_date,delivered,delivered_at,created_at,order_lines(id,op,quantity,requested_quantity,message,placed_at,source)'

export function createSupabaseBackend({ supabaseUrl, supabaseAnonKey }: { supabaseUrl: string; supabaseAnonKey: string }): Backend {
  const sb = createClient(supabaseUrl, supabaseAnonKey, { global: { fetch: tracedFetch } })

  /**
   * A Realtime channel that joins only once a session exists. Joined earlier, it carries the anon key and
   * row level security silently drops every event (found in coco spec v3 results). `onJoined` catches up.
   */
  function liveChannel(name: string, setup: (ch: RealtimeChannel) => RealtimeChannel, onJoined?: () => void) {
    let channel: RealtimeChannel | null = null
    let closed = false
    const { data } = sb.auth.onAuthStateChange((_event, session) => {
      if (!session) return
      setTimeout(async () => { // outside the auth callback: supabase-js deadlocks on calls made inside it
        if (closed || channel) return
        channel = setup(sb.channel(name))
        await sb.realtime.setAuth(session.access_token)
        if (!closed) channel.subscribe((status) => { if (status === 'SUBSCRIBED') onJoined?.() })
      })
    })
    return () => {
      closed = true
      data.subscription.unsubscribe()
      if (channel) sb.removeChannel(channel)
    }
  }

  return {
    mode: 'supabase',
    async listOrders(date) {
      const { data, error } = await sb.from('orders').select(ORDER_COLUMNS)
        .eq('delivery_date', date).is('deleted_at', null).order('created_at').limit(ORDERS_LIMIT)
      if (error) throw error
      return data
    },
    async rpc<T>(name: string, params: Record<string, unknown>) {
      const { data, error } = await sb.rpc(name, params)
      if (error) throw error
      return data as T
    },
    onOrdersChange(date, onChange) {
      return liveChannel(`orders:${date}`, (ch) => ch.on('postgres_changes',
        { event: '*', schema: 'public', table: 'orders', filter: `delivery_date=eq.${date}` }, onChange), onChange)
    },
    async ping() {
      try {
        const { error } = await sb.from('orders').select('id').limit(1)
        return !error
      } catch { return false }
    },
    auth: {
      async getUser() {
        const { data } = await sb.auth.getSession()
        return toUser(data.session?.user)
      },
      onChange(cb) {
        const { data } = sb.auth.onAuthStateChange((_event, session) => cb(toUser(session?.user)))
        return () => data.subscription.unsubscribe()
      },
      async signIn(email, password) {
        const { error } = await sb.auth.signInWithPassword({ email, password })
        return error ? { error: error.message } : {}
      },
      async setPassword(password) {
        const { error } = await sb.auth.updateUser({ password })
        return error ? { error: error.message } : {}
      },
      async signOut() { await sb.auth.signOut() },
    },
  }
}
