// specs/voice-commands: the hold decision, command tracking, wording, speech and the demo Assistant
// (ported from coco voice.test.ts). Boundaries use the Tuning Values constants.
import './helpers.js'
import assert from 'node:assert/strict'
import { describe, it, mock } from 'node:test'
import { applyDemo, parseDemo } from '../src/shared/backend/demo-assistant.js'
import { translate } from '../src/shared/i18n/index.js'
import { listen, speechCtor, STOP_TIMEOUT_MS } from '../src/shared/speech.js'
import { createCommandTracker } from '../src/voice-commands/command-tracker.js'
import {
  DONE_VISIBLE_MS, MAX_RESULTS, MAX_TRANSCRIPT, MIN_HOLD_MS, releaseOutcome, resultText, slidToCancel, swipedToName,
  UNCLAIMED_MS, viewOf, visibleCommands, SWIPE_PX,
} from '../src/voice-commands/domain/voice.js'

/** @typedef {import('../src/voice-commands/domain/voice.js').VoiceCommand} VoiceCommand */
/** @typedef {import('../src/voice-commands/domain/voice.js').Tracked} Tracked */

/** @param {Partial<VoiceCommand>} [p] @returns {VoiceCommand} */
const row = (p = {}) => ({ id: 'c1', transcript: 'Lê Hương, 4 suất', delivery_date: '2026-11-28', status: 'queued', result: null, ...p })

/** @param {Partial<import('../src/voice-commands/domain/voice.js').VoiceRepo>} [over] */
function fakeRepo(over = {}) {
  /** @type {(c: VoiceCommand) => void} */
  let push = () => {}
  const repo = {
    send: mock.fn(async (/** @type {string} */ _t, /** @type {string} */ _d) => row()),
    get: mock.fn(async (/** @type {string[]} */ _ids) => /** @type {VoiceCommand[]} */ ([])),
    dismiss: mock.fn(async (/** @type {string} */ _id) => true),
    subscribe: (/** @type {(c: VoiceCommand) => void} */ f) => { push = f; return () => {} },
    ...over,
  }
  return { repo, push: (/** @type {VoiceCommand} */ c) => push(c) }
}

/** A tracker on a clock the test moves. @param {import('../src/voice-commands/domain/voice.js').VoiceRepo} repo */
function track(repo) {
  let time = 0
  /** @type {Tracked[]} */
  let list = []
  const tracker = createCommandTracker(repo, (l) => { list = l }, () => time)
  return {
    tracker, list: () => list, view: () => list[0] && viewOf(list[0], time),
    advance: (/** @type {number} */ ms) => { time += ms },
  }
}

describe('hold to talk (R1.4–R1.6)', () => {
  it('Given a long enough hold with words, When released, Then it sends (R1.4)', () => {
    assert.equal(releaseOutcome(MIN_HOLD_MS, false, 'Lê Hương 4 suất'), 'send')
  })
  it('Given a hold just under the Min_Hold, or no words, Then nothing is sent and the hint shows (R1.5)', () => {
    assert.deepEqual([releaseOutcome(MIN_HOLD_MS - 1, false, 'x'), releaseOutcome(MIN_HOLD_MS, false, '  ')], ['hint', 'hint'])
  })
  it('Given a slide left just past the Swipe_Threshold, Then it cancels; at the threshold it does not (R1.6)', () => {
    assert.deepEqual([slidToCancel(300, 300 - SWIPE_PX - 1), slidToCancel(300, 300 - SWIPE_PX)], [true, false])
    assert.equal(releaseOutcome(MIN_HOLD_MS, true, 'Lê Hương 4 suất'), 'cancelled')
  })
})

describe('swipe right to walk-in (walk-in R1.1, R1.2)', () => {
  it('Given a move that crosses the Swipe_Threshold to the right, Then it fires', () => {
    assert.equal(swipedToName(100, 100 + SWIPE_PX - 30, 100 + SWIPE_PX + 1), true)
  })
  it('Given a move that reaches the Swipe_Threshold without passing it, or goes left, Then it does not fire', () => {
    assert.equal(swipedToName(100, 150, 100 + SWIPE_PX), false)
    assert.equal(swipedToName(100, 50, 0), false)
  })
  it('Given the finger already past the threshold, Then it does not fire again', () => {
    assert.equal(swipedToName(100, 100 + SWIPE_PX + 10, 100 + SWIPE_PX + 20), false)
  })
})

describe('command tracking (R3)', () => {
  it('Given a sent command, Then sending → processing → done, and done stays until the Success_Time ends (R3.1, R3.4)', async () => {
    const f = fakeRepo(), t = track(f.repo)
    const sent = t.tracker.send('  Lê Hương, 4 suất ', '2026-11-28')
    assert.equal(t.view(), 'sending')
    await sent
    assert.deepEqual([t.view(), t.list()[0].transcript], ['processing', 'Lê Hương, 4 suất'])
    f.push(row({ status: 'done', result: { op: 'set', customer_name: 'Lê Hương', quantity: 4, delta: -3 } }))
    assert.equal(t.view(), 'done')
    t.advance(DONE_VISIBLE_MS - 1)
    t.tracker.prune()
    assert.equal(t.view(), 'done')
    t.advance(1)
    t.tracker.prune()
    assert.deepEqual(t.list(), [])
  })
  it('Given the Assistant is off, Then at the Pickup_Timeout it shows unclaimed, and Drop removes it (R3.2, R3.3)', async () => {
    const f = fakeRepo(), t = track(f.repo)
    await t.tracker.send('x', '2026-11-28')
    t.advance(UNCLAIMED_MS - 1)
    assert.equal(t.view(), 'processing')
    t.advance(1)
    assert.equal(t.view(), 'unclaimed')
    await t.tracker.dismiss(t.list()[0].id)
    assert.deepEqual(f.repo.dismiss.mock.calls.map((c) => c.arguments[0]), ['c1'])
    assert.deepEqual(t.list(), [])
  })
  it('Given the Assistant claimed it first, When Drop is tapped, Then it stays and shows the real state', async () => {
    const f = fakeRepo({ dismiss: async () => false, get: async () => [row({ status: 'processing' })] })
    const t = track(f.repo)
    await t.tracker.send('x', '2026-11-28')
    await t.tracker.dismiss(t.list()[0].id)
    assert.equal(t.list()[0].status, 'processing')
  })
  it('Given the result arrives before the insert response, Then it is not lost', async () => {
    /** @type {(c: VoiceCommand) => void} */
    let push = () => {}
    const t = track(fakeRepo({
      subscribe: (f) => { push = f; return () => {} },
      send: async () => { push(row({ status: 'done', result: {} })); return row() },
    }).repo)
    await t.tracker.send('x', '2026-11-28')
    assert.equal(t.list()[0].status, 'done')
  })
  it('Given a late processing event after failed, Then it never moves backwards (R3.8)', async () => {
    const f = fakeRepo(), t = track(f.repo)
    await t.tracker.send('x', '2026-11-28')
    f.push(row({ status: 'failed', result: { error: 'not_found' } }))
    f.push(row({ status: 'processing' }))
    assert.equal(t.view(), 'failed')
  })
  it('Given the insert fails, Then it says so and is not resent by itself, so no command is stored twice', async () => {
    const send = mock.fn(async () => { throw new Error('offline') })
    const t = track(fakeRepo({ send }).repo)
    await t.tracker.send('x', '2026-11-28')
    assert.deepEqual([t.view(), send.mock.callCount()], ['send_failed', 1])
  })
  it('Given a pending command, When the Status_Check runs, Then it reads that command back (R3.7)', async () => {
    const f = fakeRepo({ get: mock.fn(async () => [row({ status: 'done', result: {} })]) })
    const t = track(f.repo)
    await t.tracker.send('x', '2026-11-28')
    await t.tracker.refresh()
    assert.deepEqual(/** @type {any} */ (f.repo.get).mock.calls.map((c) => c.arguments[0]), [['c1']])
    assert.equal(t.view(), 'done')
  })
  it('Given a transcript longer than the data model allows, Then only the allowed length is sent', async () => {
    const f = fakeRepo(), t = track(f.repo)
    await t.tracker.send('ơ'.repeat(MAX_TRANSCRIPT + 1), '2026-11-28')
    assert.equal(f.repo.send.mock.calls[0].arguments[0].length, MAX_TRANSCRIPT)
  })
  it('Given more commands than the results limit, Then only the newest show', async () => {
    const f = fakeRepo(), t = track(f.repo)
    for (let i = 0; i <= MAX_RESULTS; i++) await t.tracker.send(`c${i}`, '2026-11-28')
    assert.deepEqual(visibleCommands(t.list(), 0).map((c) => c.transcript),
      Array.from({ length: MAX_RESULTS }, (_, i) => `c${MAX_RESULTS - i}`))
  })
})

describe('result wording (R3.1–R3.5)', () => {
  const say = (/** @type {any} */ k, /** @type {any} */ p) => translate('vi', k, p)
  /** @param {Tracked['result']} result @returns {Tracked} */
  const c = (result) => ({ id: 'l', commandId: 'c', transcript: 'Hương huỷ đơn', date: 'd', sentAt: 0, status: 'done',
    result, finishedAt: 0, shownAt: '' })
  it('Given a set from 7 to 4, Then it says the new total and where it came from (R3.4)', () => {
    const r = resultText(c({ op: 'set', customer_name: 'Lê Hương', quantity: 4, delta: -3 }), 'done', say)
    assert.deepEqual([r.title, r.detail.startsWith('từ 7')], ['Lê Hương = 4 suất', true])
  })
  it('Given an ambiguous name, Then the matching customers are listed (R3.5)', () => {
    const r = resultText(c({ error: 'ambiguous', detail: 'Hương', candidates: ['Lê Hương', 'Hương Giang'] }), 'failed', say)
    assert.deepEqual([r.title, r.detail], ['“Hương” có 2 người', 'Lê Hương · Hương Giang — nói đủ tên'])
  })
  it('Given not found, cancelled, deleted and not understood, Then each names what happened (R3.4, R3.5)', () => {
    assert.equal(resultText(c({ error: 'not_found', detail: 'Minh' }), 'failed', say).title, 'Không tìm thấy “Minh”')
    assert.equal(resultText(c({ error: 'not_understood' }), 'failed', say).title, 'Chưa hiểu lệnh')
    assert.equal(resultText(c({ op: 'cancel', customer_name: 'Chị Mai', quantity: 0 }), 'done', say).title, 'Đã huỷ đơn Chị Mai')
    assert.equal(resultText(c({ op: 'delete', customer_name: 'Chị Mai', quantity: 0 }), 'done', say).title, 'Đã xoá đơn Chị Mai')
  })
})

describe('speech (R1.2, R2.1, R2.3)', () => {
  /** @implements {import('../src/shared/speech.js').Recognition} */
  class Fake {
    /** @type {Fake} */ static last
    lang = ''; continuous = false; interimResults = false; starts = 0; stopped = false
    /** @type {any} */ onresult = null
    /** @type {any} */ onerror = null
    /** @type {any} */ onend = null
    constructor() { Fake.last = this }
    start() { this.starts++ }
    stop() { this.stopped = true; queueMicrotask(() => this.onend?.()) }
    abort() {}
    /** @param {[string, boolean][]} parts */
    say(...parts) { this.onresult({ results: parts.map(([transcript, isFinal]) => ({ isFinal, 0: { transcript } })) }) }
  }
  const events = () => ({ onText: mock.fn(), onError: mock.fn() })

  it('Given no speech recognition in the browser, Then there is none to use, so no talk bar (R1.1)', () => {
    assert.equal(speechCtor({}), null)
    assert.equal(speechCtor({ webkitSpeechRecognition: Fake }), Fake)
  })
  it('Given final and interim words, When stopped, Then both are kept, in Vietnamese (R1.2)', async () => {
    const s = listen(Fake, events())
    Fake.last.say(['Lê Hương', true], ['4 suất', false])
    assert.deepEqual([Fake.last.lang, await s.stop()], ['vi-VN', 'Lê Hương 4 suất'])
  })
  it('Given the browser ends on a pause while still held, Then it listens again and keeps the words', async () => {
    const s = listen(Fake, events())
    Fake.last.say(['Lê Hương', true])
    Fake.last.onend()
    Fake.last.say(['4 suất', true])
    assert.deepEqual([Fake.last.starts, await s.stop()], [2, 'Lê Hương 4 suất'])
  })
  it('Given microphone permission is denied, Then it reports denied and does not restart (R2.1)', () => {
    const e = events()
    listen(Fake, e)
    Fake.last.onerror({ error: 'not-allowed' })
    Fake.last.onend()
    assert.deepEqual([e.onError.mock.calls.map((c) => c.arguments), Fake.last.starts], [[['denied']], 1])
  })
  it('Given another recognition error, Then it reports failed (R2.3)', () => {
    const e = events()
    listen(Fake, e)
    Fake.last.onerror({ error: 'network' })
    assert.deepEqual(e.onError.mock.calls.map((c) => c.arguments), [['failed']])
  })
  it('Given a browser that never ends a stopped recognition, Then stop gives up at the stop timeout', async () => {
    mock.timers.enable({ apis: ['setTimeout'] })
    try {
      const s = listen(Fake, events())
      Fake.last.stop = () => {} // never fires onend
      Fake.last.say(['Lê Hương', true])
      let done = /** @type {string | null} */ (null)
      s.stop().then((t) => { done = t })
      mock.timers.tick(STOP_TIMEOUT_MS - 1)
      await Promise.resolve()
      assert.equal(done, null)
      mock.timers.tick(1)
      await Promise.resolve()
      assert.equal(done, 'Lê Hương')
    } finally { mock.timers.reset() }
  })
})

describe('demo Assistant (R3.4, R3.5 in demo mode)', () => {
  /** @param {string} name @param {number} qty @returns {import('../src/shared/backend/demo.js').Row} */
  const order = (name, qty, id = name) => ({ id, customer_name: name, delivery_date: '2026-11-28', delivered: false,
    delivered_at: null, created_at: 'c', deleted_at: null,
    order_lines: [{ id: `${id}1`, op: 'add', quantity: qty, requested_quantity: qty, message: '', placed_at: '1' }] })
  const run = (/** @type {string} */ transcript, orders = [order('Lê Hương', 7), order('Hương Giang', 2)]) =>
    applyDemo(orders, row({ transcript }), '2')
  const total = (/** @type {import('../src/shared/backend/demo.js').Row} */ o) => o.order_lines.reduce((n, l) => n + l.quantity, 0)

  it('Given the command forms, Then each is read', () => {
    assert.deepEqual(['Lê Hương, 4 suất', 'Lê Hương thêm 2', 'Lê Hương bớt 1', 'Lê Hương, huỷ đơn', 'Lê Hương, xoá đơn']
      .map((s) => parseDemo(s)?.op), ['set', 'add', 'reduce', 'cancel', 'delete'])
  })
  it('Given an open order of 7, When set to 4, Then a voice line of −3 lands on the same order', () => {
    const r = run('lê hương, 4 suất')
    const o = /** @type {import('../src/shared/backend/demo.js').Row} */ (r.orders.find((x) => x.id === 'Lê Hương'))
    assert.deepEqual([total(o), r.result.delta, o.order_lines.at(-1)?.source], [4, -3, 'voice'])
  })
  it('Given delete, Then the order is marked deleted; an ambiguous, unknown or unclear command changes nothing', () => {
    assert.ok(run('Lê Hương, xoá đơn').orders.find((o) => o.id === 'Lê Hương')?.deleted_at)
    assert.equal(run('Hương, huỷ đơn').result.error, 'ambiguous')
    assert.equal(run('Minh bớt 1').result.error, 'not_found')
    assert.equal(run('ừ để anh xem').result.error, 'not_understood')
  })
  it('Given an order for "Anh Minh", When "Minh Anh, 2 suất" is said, Then it is another customer', () => {
    const r = run('Minh Anh, 2 suất', [order('Anh Minh', 8)])
    assert.deepEqual(r.orders.map((o) => [o.customer_name, total(o)]), [['Anh Minh', 8], ['Minh Anh', 2]])
    assert.equal(run('Minh thêm 1', [order('Anh Minh', 8)]).result.quantity, 9)
  })
})
