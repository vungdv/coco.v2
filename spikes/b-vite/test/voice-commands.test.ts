// specs/voice-commands: the hold decision, command tracking, wording, speech and the demo Assistant
// (ported from coco voice.test.ts). Boundaries use the Tuning Values constants.
import { describe, expect, it, vi } from 'vitest'
import { applyDemo, parseDemo } from '../src/shared/backend/demo-assistant.ts'
import type { Row } from '../src/shared/backend/demo.ts'
import { translate, type MessageKey } from '../src/shared/i18n/index.ts'
import { listen, speechCtor, STOP_TIMEOUT_MS, type Recognition } from '../src/shared/speech.ts'
import { createCommandTracker } from '../src/voice-commands/command-tracker.ts'
import {
  DONE_VISIBLE_MS, MAX_RESULTS, MAX_TRANSCRIPT, MIN_HOLD_MS, releaseOutcome, resultText, slidToCancel, SWIPE_PX, swipedToName,
  UNCLAIMED_MS, viewOf, visibleCommands, type Tracked, type VoiceCommand, type VoiceRepo,
} from '../src/voice-commands/domain/voice.ts'

const row = (p: Partial<VoiceCommand> = {}): VoiceCommand =>
  ({ id: 'c1', transcript: 'Lê Hương, 4 suất', delivery_date: '2026-11-28', status: 'queued', result: null, ...p })

function fakeRepo(over: Partial<VoiceRepo> = {}) {
  let push: (c: VoiceCommand) => void = () => {}
  const repo = {
    send: vi.fn(async (_t: string, _d: string) => row()),
    get: vi.fn(async (_ids: string[]): Promise<VoiceCommand[]> => []),
    dismiss: vi.fn(async (_id: string) => true),
    subscribe: (f: (c: VoiceCommand) => void) => { push = f; return () => {} },
    ...over,
  }
  return { repo, push: (c: VoiceCommand) => push(c) }
}

/** A tracker on a clock the test moves. */
function track(repo: VoiceRepo) {
  let time = 0
  let list: Tracked[] = []
  const tracker = createCommandTracker(repo, (l) => { list = l }, () => time)
  return {
    tracker, list: () => list, view: () => list[0] && viewOf(list[0], time),
    advance: (ms: number) => { time += ms },
  }
}

describe('hold to talk (R1.4–R1.6)', () => {
  it('Given a long enough hold with words, When released, Then it sends (R1.4)', () => {
    expect(releaseOutcome(MIN_HOLD_MS, false, 'Lê Hương 4 suất')).toBe('send')
  })
  it('Given a hold just under the Min_Hold, or no words, Then nothing is sent and the hint shows (R1.5)', () => {
    expect([releaseOutcome(MIN_HOLD_MS - 1, false, 'x'), releaseOutcome(MIN_HOLD_MS, false, '  ')]).toEqual(['hint', 'hint'])
  })
  it('Given a slide left just past the Swipe_Threshold, Then it cancels; at the threshold it does not (R1.6)', () => {
    expect([slidToCancel(300, 300 - SWIPE_PX - 1), slidToCancel(300, 300 - SWIPE_PX)]).toEqual([true, false])
    expect(releaseOutcome(MIN_HOLD_MS, true, 'Lê Hương 4 suất')).toBe('cancelled')
  })
})

describe('swipe right to walk-in (walk-in R1.1, R1.2)', () => {
  it('Given a move that crosses the Swipe_Threshold to the right, Then it fires', () => {
    expect(swipedToName(100, 100 + SWIPE_PX - 30, 100 + SWIPE_PX + 1)).toBe(true)
  })
  it('Given a move that reaches the Swipe_Threshold without passing it, or goes left, Then it does not fire', () => {
    expect(swipedToName(100, 150, 100 + SWIPE_PX)).toBe(false)
    expect(swipedToName(100, 50, 0)).toBe(false)
  })
  it('Given the finger already past the threshold, Then it does not fire again', () => {
    expect(swipedToName(100, 100 + SWIPE_PX + 10, 100 + SWIPE_PX + 20)).toBe(false)
  })
})

describe('command tracking (R3)', () => {
  it('Given a sent command, Then sending → processing → done, and done stays until the Success_Time ends (R3.1, R3.4)', async () => {
    const f = fakeRepo(), t = track(f.repo)
    const sent = t.tracker.send('  Lê Hương, 4 suất ', '2026-11-28')
    expect(t.view()).toBe('sending')
    await sent
    expect([t.view(), t.list()[0].transcript]).toEqual(['processing', 'Lê Hương, 4 suất'])
    f.push(row({ status: 'done', result: { op: 'set', customer_name: 'Lê Hương', quantity: 4, delta: -3 } }))
    expect(t.view()).toBe('done')
    t.advance(DONE_VISIBLE_MS - 1)
    t.tracker.prune()
    expect(t.view()).toBe('done')
    t.advance(1)
    t.tracker.prune()
    expect(t.list()).toEqual([])
  })
  it('Given the Assistant is off, Then at the Pickup_Timeout it shows unclaimed, and Drop removes it (R3.2, R3.3)', async () => {
    const f = fakeRepo(), t = track(f.repo)
    await t.tracker.send('x', '2026-11-28')
    t.advance(UNCLAIMED_MS - 1)
    expect(t.view()).toBe('processing')
    t.advance(1)
    expect(t.view()).toBe('unclaimed')
    await t.tracker.dismiss(t.list()[0].id)
    expect(f.repo.dismiss).toHaveBeenCalledWith('c1')
    expect(t.list()).toEqual([])
  })
  it('Given the Assistant claimed it first, When Drop is tapped, Then it stays and shows the real state', async () => {
    const f = fakeRepo({ dismiss: async () => false, get: async () => [row({ status: 'processing' })] })
    const t = track(f.repo)
    await t.tracker.send('x', '2026-11-28')
    await t.tracker.dismiss(t.list()[0].id)
    expect(t.list()[0].status).toBe('processing')
  })
  it('Given the result arrives before the insert response, Then it is not lost', async () => {
    let push: (c: VoiceCommand) => void = () => {}
    const t = track(fakeRepo({
      subscribe: (f) => { push = f; return () => {} },
      send: async () => { push(row({ status: 'done', result: {} })); return row() },
    }).repo)
    await t.tracker.send('x', '2026-11-28')
    expect(t.list()[0].status).toBe('done')
  })
  it('Given a late processing event after failed, Then it never moves backwards (R3.8)', async () => {
    const f = fakeRepo(), t = track(f.repo)
    await t.tracker.send('x', '2026-11-28')
    f.push(row({ status: 'failed', result: { error: 'not_found' } }))
    f.push(row({ status: 'processing' }))
    expect(t.view()).toBe('failed')
  })
  it('Given the insert fails, Then it says so and is not resent by itself, so no command is stored twice', async () => {
    const send = vi.fn(async () => { throw new Error('offline') })
    const t = track(fakeRepo({ send }).repo)
    await t.tracker.send('x', '2026-11-28')
    expect([t.view(), send.mock.calls.length]).toEqual(['send_failed', 1])
  })
  it('Given a pending command, When the Status_Check runs, Then it reads that command back (R3.7)', async () => {
    const get = vi.fn(async (_ids: string[]) => [row({ status: 'done', result: {} })])
    const t = track(fakeRepo({ get }).repo)
    await t.tracker.send('x', '2026-11-28')
    await t.tracker.refresh()
    expect(get).toHaveBeenCalledWith(['c1'])
    expect(t.view()).toBe('done')
  })
  it('Given a transcript longer than the data model allows, Then only the allowed length is sent', async () => {
    const send = vi.fn(async (_t: string, _d: string) => row())
    const t = track(fakeRepo({ send }).repo)
    await t.tracker.send('ơ'.repeat(MAX_TRANSCRIPT + 1), '2026-11-28')
    expect(send.mock.calls[0][0]).toHaveLength(MAX_TRANSCRIPT)
  })
  it('Given more commands than the results limit, Then only the newest show', async () => {
    const f = fakeRepo(), t = track(f.repo)
    for (let i = 0; i <= MAX_RESULTS; i++) await t.tracker.send(`c${i}`, '2026-11-28')
    expect(visibleCommands(t.list(), 0).map((c) => c.transcript))
      .toEqual(Array.from({ length: MAX_RESULTS }, (_, i) => `c${MAX_RESULTS - i}`))
  })
})

describe('result wording (R3.1–R3.5)', () => {
  const say = (k: MessageKey, p?: Record<string, string | number>) => translate('vi', k, p)
  const c = (result: Tracked['result']): Tracked => ({ id: 'l', commandId: 'c', transcript: 'Hương huỷ đơn', date: 'd',
    sentAt: 0, status: 'done', result, finishedAt: 0, shownAt: '' })
  it('Given a set from 7 to 4, Then it says the new total and where it came from (R3.4)', () => {
    const r = resultText(c({ op: 'set', customer_name: 'Lê Hương', quantity: 4, delta: -3 }), 'done', say)
    expect([r.title, r.detail.startsWith('từ 7')]).toEqual(['Lê Hương = 4 suất', true])
  })
  it('Given an ambiguous name, Then the matching customers are listed (R3.5)', () => {
    const r = resultText(c({ error: 'ambiguous', detail: 'Hương', candidates: ['Lê Hương', 'Hương Giang'] }), 'failed', say)
    expect([r.title, r.detail]).toEqual(['“Hương” có 2 người', 'Lê Hương · Hương Giang — nói đủ tên'])
  })
  it('Given not found, cancelled, deleted and not understood, Then each names what happened (R3.4, R3.5)', () => {
    expect(resultText(c({ error: 'not_found', detail: 'Minh' }), 'failed', say).title).toBe('Không tìm thấy “Minh”')
    expect(resultText(c({ error: 'not_understood' }), 'failed', say).title).toBe('Chưa hiểu lệnh')
    expect(resultText(c({ op: 'cancel', customer_name: 'Chị Mai', quantity: 0 }), 'done', say).title).toBe('Đã huỷ đơn Chị Mai')
    expect(resultText(c({ op: 'delete', customer_name: 'Chị Mai', quantity: 0 }), 'done', say).title).toBe('Đã xoá đơn Chị Mai')
  })
})

describe('speech (R1.2, R2.1, R2.3)', () => {
  class Fake implements Recognition {
    static last: Fake
    lang = ''; continuous = false; interimResults = false; starts = 0
    onresult: Recognition['onresult'] = null
    onerror: Recognition['onerror'] = null
    onend: Recognition['onend'] = null
    constructor() { Fake.last = this } // eslint-disable-line @typescript-eslint/no-this-alias
    start() { this.starts++ }
    stop() { queueMicrotask(() => this.onend?.()) }
    abort() {}
    say(...parts: [string, boolean][]) {
      this.onresult!({ results: parts.map(([transcript, isFinal]) => ({ isFinal, 0: { transcript } })) })
    }
  }
  const events = () => ({ onText: vi.fn(), onError: vi.fn() })

  it('Given no speech recognition in the browser, Then there is none to use, so no talk bar (R1.1)', () => {
    expect(speechCtor({})).toBeNull()
    expect(speechCtor({ webkitSpeechRecognition: Fake })).toBe(Fake)
  })
  it('Given final and interim words, When stopped, Then both are kept, in Vietnamese (R1.2)', async () => {
    const s = listen(Fake, events())
    Fake.last.say(['Lê Hương', true], ['4 suất', false])
    expect([Fake.last.lang, await s.stop()]).toEqual(['vi-VN', 'Lê Hương 4 suất'])
  })
  it('Given the browser ends on a pause while still held, Then it listens again and keeps the words', async () => {
    const s = listen(Fake, events())
    Fake.last.say(['Lê Hương', true])
    Fake.last.onend!()
    Fake.last.say(['4 suất', true])
    expect([Fake.last.starts, await s.stop()]).toEqual([2, 'Lê Hương 4 suất'])
  })
  it('Given microphone permission is denied, Then it reports denied and does not restart (R2.1)', () => {
    const e = events()
    listen(Fake, e)
    Fake.last.onerror!({ error: 'not-allowed' })
    Fake.last.onend!()
    expect([e.onError.mock.calls, Fake.last.starts]).toEqual([[['denied']], 1])
  })
  it('Given another recognition error, Then it reports failed (R2.3)', () => {
    const e = events()
    listen(Fake, e)
    Fake.last.onerror!({ error: 'network' })
    expect(e.onError.mock.calls).toEqual([['failed']])
  })
  it('Given a browser that never ends a stopped recognition, Then stop gives up at the stop timeout', async () => {
    vi.useFakeTimers()
    try {
      const s = listen(Fake, events())
      Fake.last.stop = () => {} // never fires onend
      Fake.last.say(['Lê Hương', true])
      let done: string | null = null
      s.stop().then((t) => { done = t })
      await vi.advanceTimersByTimeAsync(STOP_TIMEOUT_MS - 1)
      expect(done).toBeNull()
      await vi.advanceTimersByTimeAsync(1)
      expect(done).toBe('Lê Hương')
    } finally { vi.useRealTimers() }
  })
})

describe('demo Assistant (R3.4, R3.5 in demo mode)', () => {
  const order = (name: string, qty: number, id = name): Row => ({ id, customer_name: name, delivery_date: '2026-11-28',
    delivered: false, delivered_at: null, created_at: 'c', deleted_at: null,
    order_lines: [{ id: `${id}1`, op: 'add', quantity: qty, requested_quantity: qty, message: '', placed_at: '1' }] })
  const run = (transcript: string, orders = [order('Lê Hương', 7), order('Hương Giang', 2)]) =>
    applyDemo(orders, row({ transcript }), '2')
  const total = (o: Row) => o.order_lines.reduce((n, l) => n + l.quantity, 0)

  it('Given the command forms, Then each is read', () => {
    expect(['Lê Hương, 4 suất', 'Lê Hương thêm 2', 'Lê Hương bớt 1', 'Lê Hương, huỷ đơn', 'Lê Hương, xoá đơn']
      .map((s) => parseDemo(s)?.op)).toEqual(['set', 'add', 'reduce', 'cancel', 'delete'])
  })
  it('Given an open order of 7, When set to 4, Then a voice line of −3 lands on the same order', () => {
    const r = run('lê hương, 4 suất')
    const o = r.orders.find((x) => x.id === 'Lê Hương')!
    expect([total(o), r.result.delta, o.order_lines.at(-1)?.source]).toEqual([4, -3, 'voice'])
  })
  it('Given delete, Then the order is marked deleted; an ambiguous, unknown or unclear command changes nothing', () => {
    expect(run('Lê Hương, xoá đơn').orders.find((o) => o.id === 'Lê Hương')?.deleted_at).toBeTruthy()
    expect(run('Hương, huỷ đơn').result.error).toBe('ambiguous')
    expect(run('Minh bớt 1').result.error).toBe('not_found')
    expect(run('ừ để anh xem').result.error).toBe('not_understood')
  })
  it('Given an order for "Anh Minh", When "Minh Anh, 2 suất" is said, Then it is another customer', () => {
    const r = run('Minh Anh, 2 suất', [order('Anh Minh', 8)])
    expect(r.orders.map((o) => [o.customer_name, total(o)])).toEqual([['Anh Minh', 8], ['Minh Anh', 2]])
    expect(run('Minh thêm 1', [order('Anh Minh', 8)]).result.quantity).toBe(9)
  })
})
