// Supabase implementation of the backend facade. The data model and RPCs are coco's, unchanged.
// Every HTTP request goes through tracedFetch: 10 s timeout, traceparent header, telemetry.
import { createClient } from '@supabase/supabase-js'
import { tracedFetch } from '../http.js'

/** Load_Limit (docs/specs/orders design): far above the busiest day, so it never hides a real order. */
export const ORDERS_LIMIT = 500

/** The forecast's history contract (docs/specs/forecast design): portions and times only, never names (Q-SEC-6). */
export const DAY_LINES_COLUMNS = 'delivery_date,order_lines(quantity,placed_at)'

/** The voice commands contract (docs/specs/voice-commands design): what the web reads back. */
export const VOICE_COLUMNS = 'id,transcript,delivery_date,status,result'

/** The orders contract: one customer order per row with its immutable lines (spec v2). */
export const ORDER_COLUMNS =
  'id,customer_name,delivery_date,delivered,delivered_at,created_at,order_lines(id,op,quantity,requested_quantity,message,placed_at,source)'

/**
 * Only the role is part of the contract; the rest of Supabase's user stays here.
 * @param {import('@supabase/supabase-js').User | null | undefined} u
 * @returns {import('./index.js').User | null}
 */
const toUser = (u) =>
  u ? { app_metadata: { role: typeof u.app_metadata.role === 'string' ? u.app_metadata.role : undefined } } : null

/**
 * @param {{ supabaseUrl: string, supabaseAnonKey: string }} config
 * @returns {import('./index.js').Backend}
 */
export function createSupabaseBackend({ supabaseUrl, supabaseAnonKey }) {
  const sb = createClient(supabaseUrl, supabaseAnonKey, { global: { fetch: tracedFetch } })

  /**
   * A Realtime channel that joins only once a session exists. Joined earlier, it carries the anon key and
   * row level security silently drops every event (found in coco spec v3 results). `onJoined` catches up.
   * @param {string} name
   * @param {(ch: import('@supabase/supabase-js').RealtimeChannel) => import('@supabase/supabase-js').RealtimeChannel} setup
   * @param {() => void} [onJoined]
   */
  function liveChannel(name, setup, onJoined) {
    /** @type {import('@supabase/supabase-js').RealtimeChannel | null} */
    let channel = null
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
    async listOrders(date) {
      const { data, error } = await sb.from('orders').select(ORDER_COLUMNS)
        .eq('delivery_date', date).is('deleted_at', null).order('created_at').limit(ORDERS_LIMIT)
      if (error) throw error
      return data
    },
    async listDayLines(date) {
      const { data, error } = await sb.from('orders').select(DAY_LINES_COLUMNS)
        .eq('delivery_date', date).is('deleted_at', null).limit(ORDERS_LIMIT)
      if (error) throw error
      return { date, lines: data.flatMap((o) => o.order_lines) }
    },
    async rpc(name, params) {
      const { data, error } = await sb.rpc(name, params)
      if (error) throw error
      return data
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
    voiceCommands: {
      async send(transcript, delivery_date) {
        const { data, error } = await sb.from('voice_commands').insert({ transcript, delivery_date }).select(VOICE_COLUMNS).single()
        if (error) throw error
        return data
      },
      async get(ids) {
        const { data, error } = await sb.from('voice_commands').select(VOICE_COLUMNS).in('id', ids)
        if (error) throw error
        return data
      },
      async dismiss(id) { // RLS lets the sender drop only a command that is still queued
        const { data, error } = await sb.from('voice_commands').update({ status: 'dismissed' }).eq('id', id).select('id')
        if (error) throw error
        return data.length > 0
      },
      subscribe(onChange) {
        return liveChannel('voice_commands', (ch) => ch.on('postgres_changes',
          { event: 'UPDATE', schema: 'public', table: 'voice_commands' },
          (e) => onChange(/** @type {import('./index.js').VoiceCommand} */ (e.new))))
      },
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
