// The e2e suite's side door into Supabase Local (scripts/supabase-local.sh), with the service role key: seed one
// delivery date per test and delete it afterwards. Never pointed at a real project: the URL must be local.
import { randomInt } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'

/** URL, keys and the test password, from the environment or from .env.supabase-local. */
export function localEnv() {
  const file = new URL('../../.env.supabase-local', import.meta.url)
  const fromFile = existsSync(file) ? Object.fromEntries(readFileSync(file, 'utf8').split('\n')
    .map((l) => l.match(/^(\w+)="?([^"]*)"?$/)).filter(Boolean).map((m) => [m[1], m[2]])) : {}
  const env = { ...fromFile, ...pick(process.env) }
  for (const k of ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'TEST_PASSWORD']) {
    if (!env[k]) throw new Error(`${k} missing: run scripts/supabase-local.sh first`)
  }
  const host = new URL(env.SUPABASE_URL).hostname
  if (host !== '127.0.0.1' && host !== 'localhost') throw new Error(`refusing a non-local Supabase: ${env.SUPABASE_URL}`)
  return env
}
const pick = (e) => Object.fromEntries(['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'SUPABASE_SERVICE_ROLE_KEY', 'TEST_PASSWORD']
  .filter((k) => e[k]).map((k) => [k, e[k]]))

export const STAFF_EMAIL = 'chef@example.test'
export const GUEST_EMAIL = 'guest@example.test' // signed in, without the staff role

/** PostgREST as the service role. */
export async function admin(path, { method = 'GET', body } = {}) {
  const env = localEnv()
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/${path}`, {
    method,
    headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, authorization: `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`,
      'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`${method} ${path}: ${res.status} ${await res.text()}`)
  return res.status === 204 ? null : res.json()
}
export const rpc = (name, args) => admin(`rpc/${name}`, { method: 'POST', body: args })

/** A delivery date of its own for one test: far in the future, so it never meets real or other tests' orders. */
export function testDate() {
  const d = new Date(Date.UTC(2200, 0, 1) + randomInt(0, 2_000_000) * 86_400_000)
  return d.toISOString().slice(0, 10)
}

/**
 * coco's sample day on `date`, through place_order_line as an order source would: three open orders and one
 * cancelled, 15 portions. Lines are placed in this order, so the list sorts Honey, Chị Lan, Anh Minh, Cô Hạnh.
 */
export async function seedDay(date) {
  const lines = [
    ['Honey', 'add', 5, 'Em 5 suất nhé 🍲'],
    ['Chị Lan', 'add', 2, 'Ít cay, giao trước 11h'],
    ['Anh Minh', 'add', 10, 'Giao tới công ty, gọi khi tới tầng 3. Cảm ơn bếp!'],
    ['Anh Minh', 'reduce', 2, 'Bớt 2 suất nha bếp'],
    ['Cô Hạnh', 'add', 3, '3 suất'],
    ['Cô Hạnh', 'cancel', null, 'Hủy giúp cô nhé'],
  ]
  for (const [i, [name, op, quantity, message]] of lines.entries()) {
    await rpc('place_order_line', { p_delivery_date: date, p_customer_name: name, p_op: op, p_quantity: quantity,
      p_source: 'manual', p_external_id: `e2e:${date}:${i}`, p_message: message })
  }
}

/**
 * Delete everything the test left on `date`: its voice commands first, so the stand-in Assistant cannot claim one
 * and place an order on the date after its orders are gone; then its orders (their lines go with them).
 */
export async function clearDay(date) {
  await admin(`voice_commands?delivery_date=eq.${date}`, { method: 'DELETE' })
  await admin(`orders?delivery_date=eq.${date}`, { method: 'DELETE' })
}

/**
 * docs/specs/forecast: the forecast is about the real today (supabase-js checks the session against the clock, so the
 * clock can't be moved), so its data lives on today and the same weekday 1–4 weeks back. All four projects share it,
 * so it is seeded once per run (global setup) and the tests only read it. Times are relative to now, so the numbers
 * hold at any hour: each past day has `before` portions 2 hours before now's time of day and `late[k]` 90 minutes after.
 */
export const FORECAST = { soFar: 12, before: 10, late: [6, 8, 10, 12] } // Estimate = 12 + mean(6, 8, 10, 12) = 21

/** Today in Vietnam, then the same weekday 1–4 weeks back. */
export function forecastDates(now = new Date()) {
  const day = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date(ms))
  return [0, 1, 2, 3, 4].map((k) => day(now.getTime() - k * 7 * 86_400_000))
}

export async function seedForecast(now = new Date()) {
  const dates = forecastDates(now)
  for (const d of dates) await clearDay(d) // Supabase Local only (localEnv refuses any other URL)
  const min = 60_000
  const place = (date, name, quantity, ms) => rpc('place_order_line', { p_delivery_date: date, p_customer_name: name,
    p_op: 'add', p_quantity: quantity, p_source: 'manual', p_external_id: `e2e:forecast:${date}:${name}`,
    p_message: '', p_placed_at: new Date(ms).toISOString() })
  await place(dates[0], 'Forecast Lan', FORECAST.soFar, now.getTime() - 60 * min)
  for (let k = 1; k <= 4; k++) {
    const sameTime = now.getTime() - k * 7 * 86_400_000 // Vietnam has no daylight saving: same time of day
    await place(dates[k], 'Forecast Early', FORECAST.before, sameTime - 120 * min)
    await place(dates[k], 'Forecast Late', FORECAST.late[k - 1], sameTime + 90 * min)
  }
  return dates
}

export async function clearForecast(dates) {
  for (const d of dates) await clearDay(d)
}
