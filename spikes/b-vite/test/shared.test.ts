// docs/specs/app-shell R1, R2; Q-REL-1, Q-MNT-1. Date and i18n tests ported from coco; http and telemetry are new.
import { describe, expect, it } from 'vitest'
import { hasBackend, voiceOn } from '../src/shared/config.ts'
import { addDays, formatLong, formatParts, formatTime, isValidDate, todayVN } from '../src/shared/date.ts'
import { opName, retry, RETRY_BASE_MS, RETRY_TRIES } from '../src/shared/http.ts'
import { detectLocale, translate } from '../src/shared/i18n/index.ts'
import { en, vi, type MessageKey } from '../src/shared/i18n/messages.ts'
import { newTrace, record, snapshot } from '../src/shared/telemetry.ts'

describe('config (R1; voice-commands R1.1)', () => {
  const sb = { supabaseUrl: 'https://x.supabase.co', supabaseAnonKey: 'k' }
  it('Given a Supabase address and key, Then the app connects; missing either, Then it is not configured (R1.1, R1.2)', () => {
    expect(hasBackend(sb)).toBe(true)
    expect(hasBackend({ supabaseUrl: sb.supabaseUrl })).toBe(false)
    expect(hasBackend({ supabaseAnonKey: 'k', supabaseUrl: '' })).toBe(false)
  })
  it('Given the browser can listen, Then voice is on only when the deployment says voice "1"', () => {
    expect(voiceOn({ ...sb, voice: '1' }, true)).toBe(true)
    expect(voiceOn(sb, true)).toBe(false)
    expect(voiceOn({ ...sb, voice: '1' }, false)).toBe(false)
  })
})

describe('date (R2.6, R2.7)', () => {
  it('Given 17:30 UTC on 21 Nov, When computing today, Then Vietnam is already 22 Nov (S5)', () => {
    expect(todayVN(new Date('2026-11-21T17:30:00Z'))).toBe('2026-11-22')
  })
  it('Given 2026-11-21, Then long English and Vietnamese formats', () => {
    expect(formatLong('2026-11-21')).toBe('Saturday, November 21, 2026')
    expect(formatLong('2026-11-21', 'vi-VN')).toBe('Thứ Bảy, 21 tháng 11, 2026')
  })
  it('Given malformed values from the URL, Then they are rejected', () => {
    expect([isValidDate('2026-13-45'), isValidDate('abc'), isValidDate('2026-11-21')]).toEqual([false, false, true])
  })
  it('Given a date, When stepping days, Then it crosses month, year and leap-day boundaries', () => {
    expect([addDays('2026-11-30', 1), addDays('2027-01-01', -1), addDays('2028-02-28', 1)]).toEqual(['2026-12-01', '2026-12-31', '2028-02-29'])
  })
  it('Given 2026-11-23, Then the weekday and short day in both languages', () => {
    expect(formatParts('2026-11-23')).toEqual({ weekday: 'Monday', day: 'Nov 23, 2026' })
    expect(formatParts('2026-11-23', 'vi-VN')).toEqual({ weekday: 'Thứ Hai', day: '23 thg 11, 2026' })
  })
  it('Given UTC timestamps, Then times are HH:mm in Vietnam and midnight is 00:00', () => {
    expect([formatTime('2026-11-23T01:05:00Z'), formatTime('2026-11-23T17:00:00Z')]).toEqual(['08:05', '00:00'])
  })
})

describe('i18n (R2)', () => {
  it('Given a key with a {name} placeholder, Then both languages fill it in', () => {
    expect(translate('en', 'orders.markDelivered', { name: 'Chị Lan' })).toBe('Mark Chị Lan delivered')
    expect(translate('vi', 'orders.markDelivered', { name: 'Chị Lan' })).toBe('Đánh dấu đã giao cho Chị Lan')
  })
  it('Given a param is missing, Then the placeholder stays visible rather than "undefined"', () => {
    expect(translate('en', 'app.pickDate')).toBe('Pick date, currently {date}')
  })
  it('Given the English key set, Then Vietnamese translates every key, with the same placeholders', () => {
    // The type system already requires every key in vi; this guards empty strings and placeholder drift.
    expect(Object.keys(vi).sort()).toEqual(Object.keys(en).sort())
    const ph = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort()
    for (const k of Object.keys(en) as MessageKey[]) {
      expect(vi[k].trim()).not.toBe('')
      expect(ph(vi[k]), k).toEqual(ph(en[k]))
    }
  })
  it('Given a saved choice, browser languages or neither, Then the locale is chosen in that order (R2.1)', () => {
    expect(detectLocale('en', ['vi-VN'])).toBe('en')
    expect(detectLocale(null, ['vi-VN', 'en-US'])).toBe('vi')
    expect(detectLocale(null, ['fr-FR', 'en-GB', 'vi'])).toBe('en')
    expect(detectLocale('xx', ['ja-JP'])).toBe('en')
  })
})

describe('retry (Q-REL-1)', () => {
  it('Given failures until the last attempt, Then it returns the value after backoff that doubles from the base, with jitter', async () => {
    const delays: number[] = []
    let calls = 0
    const value = await retry(async () => { if (++calls < RETRY_TRIES) throw new Error('x'); return 'ok' }, undefined, undefined,
      { sleep: async (ms) => { delays.push(ms) }, random: () => 1 })
    expect(value).toBe('ok')
    // random() = 1 is the largest jitter: half the delay on top of base × 2ⁿ
    expect(delays).toEqual(Array.from({ length: RETRY_TRIES - 1 }, (_, i) => RETRY_BASE_MS * 2 ** i * 1.5))
  })
  it('Given every attempt fails, Then it gives back the last error after the default number of attempts', async () => {
    let calls = 0
    await expect(retry(async () => { throw new Error(`fail ${++calls}`) }, undefined, 0, { sleep: async () => {} }))
      .rejects.toThrow(new RegExp(`fail ${RETRY_TRIES}$`))
    expect(calls).toBe(RETRY_TRIES)
  })
  it('Given a number of attempts and a base delay chosen by the caller, Then retry uses them instead of the defaults', async () => {
    const tries = RETRY_TRIES + 1
    const baseMs = RETRY_BASE_MS * 2
    const delays: number[] = []
    let calls = 0
    await expect(retry(async () => { throw new Error(`fail ${++calls}`) }, tries, baseMs,
      { sleep: async (ms) => { delays.push(ms) }, random: () => 0 })).rejects.toThrow(new RegExp(`fail ${tries}$`))
    expect(calls).toBe(tries)
    expect(delays).toEqual(Array.from({ length: tries - 1 }, (_, i) => baseMs * 2 ** i))
  })
})

describe('telemetry (Q-MNT-1)', () => {
  it('Given a new trace, Then the traceparent header follows W3C Trace Context', () => {
    const t = newTrace()
    expect(t.traceparent).toMatch(/^00-[0-9a-f]{32}-[0-9a-f]{16}-01$/)
    expect(t.traceparent).toBe(`00-${t.traceId}-${t.spanId}-01`)
  })
  it('Given calls and errors for an operation, Then the counters add them up', () => {
    record('POST rpc/test', 10, true)
    record('POST rpc/test', 30, false)
    expect(snapshot()['POST rpc/test']).toEqual({ calls: 2, errors: 1, totalMs: 40, maxMs: 30 })
  })
  it('Given Supabase URLs, Then operations get short, stable names', () => {
    expect(opName('https://x.supabase.co/rest/v1/rpc/set_delivered', 'post')).toBe('POST rpc/set_delivered')
    expect(opName('https://x.supabase.co/rest/v1/orders?select=id', 'GET')).toBe('GET rest/orders')
    expect(opName('https://x.supabase.co/auth/v1/token?grant_type=password', 'POST')).toBe('POST auth/token')
  })
})
