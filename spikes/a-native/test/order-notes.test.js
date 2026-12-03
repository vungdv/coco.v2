// specs/order-notes: the note sheet flow (ported from coco noteSheet.test.ts) and the note op in the demo backend.
import './helpers.js'
import assert from 'node:assert/strict'
import { afterEach, beforeEach, describe, it, mock } from 'node:test'
import { canSaveNote, createNoteSheet, NOTE_MAX_CHARS, NOTE_MAX_MS } from '../src/order-notes/domain/note-sheet.js'
import { rowResultText } from '../src/row-commands/domain/row-commands.js'
import { createDemoBackend } from '../src/shared/backend/demo.js'
import { todayVN } from '../src/shared/date.js'
import { translate } from '../src/shared/i18n/index.js'

const order = { id: 'o1', customer_name: 'Lê Hương', quantity: 7 }
const saved = { status: 'created', order: { id: 'o1', quantity: 7 }, line: { quantity: 0 } }
const say = (/** @type {any} */ k, /** @type {any} */ p) => translate('vi', k, p)

/** @param {(object | Error)[]} answers */
function setup(answers = [saved]) {
  /** @type {any[]} */ const sent = []
  /** @type {any[]} */ const results = []
  /** @type {{ events: import('../src/shared/speech.js').SpeechEvents, say: string, aborted: boolean }[]} */
  const mics = []
  const onMicBlocked = mock.fn()
  let ids = 0
  const sheet = createNoteSheet(
    { apply: async (c) => {
      sent.push(c)
      const a = answers.length > 1 ? answers.shift() : answers[0]
      if (a instanceof Error) throw a
      return /** @type {any} */ (a)
    } },
    (events) => {
      const mic = { events, say: '', aborted: false }
      mics.push(mic)
      return { stop: async () => mic.say, abort: () => { mic.aborted = true } }
    },
    () => {},
    (r) => results.push(r),
    { onMicBlocked, newId: () => `id${++ids}`, tries: 1, backoffMs: 0 },
  )
  /** Holds the button, speaks, lets go. @param {string} words */
  async function record(words) {
    sheet.start()
    const mic = /** @type {typeof mics[0]} */ (mics.at(-1))
    mic.say = words
    mic.events.onText(words, '')
    await sheet.finish()
  }
  sheet.open(order)
  return { sheet, sent, results, mics, record, onMicBlocked, state: () => /** @type {import('../src/order-notes/domain/note-sheet.js').NoteState} */ (sheet.state) }
}

describe('recording a note (R1.3, R2.1–R2.3)', () => {
  it('Given the sheet just opened, Then there is no note and Save is off (R3.1)', () => {
    const { state } = setup()
    assert.equal(state().note, '')
    assert.equal(canSaveNote(state()), false)
  })
  it('Given the chef is holding the button, Then the words show as they come and Save is off (R2.1, R3.1)', () => {
    const { sheet, mics, state } = setup()
    sheet.start()
    mics[0].events.onText('ít', 'cơm')
    assert.partialDeepStrictEqual(state(), { phase: 'listening', live: 'ít cơm' })
    assert.equal(canSaveNote(state()), false)
    sheet.close() // ends the recording and its Recording_Limit timer
  })
  it('Given the chef lets go, Then the note shows for checking and nothing is sent yet (R2.2)', async () => {
    const { record, sent, state } = setup()
    await record('ít cơm không hành')
    assert.partialDeepStrictEqual(state(), { phase: 'idle', note: 'ít cơm không hành', error: null })
    assert.equal(canSaveNote(state()), true)
    assert.deepEqual(sent, [])
  })
  it('Given a misheard note, When recorded again, Then the new note replaces it (R2.3)', async () => {
    const { record, state } = setup()
    await record('ít cơm mạnh')
    await record('ít cơm không hành')
    assert.equal(state().note, 'ít cơm không hành')
  })
})

describe('the Recording_Limit (R2.6)', () => {
  beforeEach(() => mock.timers.enable({ apis: ['setTimeout'] }))
  afterEach(() => mock.timers.reset())

  it('Given a recording held just under the Recording_Limit, Then it is still listening', () => {
    const { sheet, state } = setup()
    sheet.start()
    mock.timers.tick(NOTE_MAX_MS - 1)
    assert.equal(state().phase, 'listening')
  })
  it('Given a recording left on until the Recording_Limit, Then it stops by itself and keeps what was heard', async () => {
    const { sheet, mics, state } = setup()
    sheet.start()
    mics[0].say = 'giao sau 12h'
    mock.timers.tick(NOTE_MAX_MS)
    await new Promise((r) => setImmediate(r))
    assert.partialDeepStrictEqual(state(), { phase: 'idle', note: 'giao sau 12h' })
  })
})

describe('when recording goes wrong (R1.2, R2.4, R2.5, R3.2)', () => {
  it('Given a note, When the chef records and slides left, Then listening stops and the old note stays (R2.4)', async () => {
    const { record, sheet, mics, state } = setup()
    await record('ít cơm')
    sheet.start()
    mics[1].events.onText('giao sau', '')
    sheet.cancel()
    assert.equal(mics[1].aborted, true)
    mics[1].events.onText('giao sau 12h', '') // late words are ignored
    assert.partialDeepStrictEqual(state(), { phase: 'idle', note: 'ít cơm', live: '' })
  })
  it('Given nothing was heard, Then the old note stays and the chef is asked to record again (R2.5)', async () => {
    const { record, state } = setup()
    await record('ít cơm')
    await record('')
    assert.partialDeepStrictEqual(state(), { note: 'ít cơm', error: 'not_heard' })
    assert.equal(canSaveNote(state()), true)
  })
  it('Given a speech error, Then the old note stays with the same message (R2.5)', async () => {
    const { record, sheet, mics, state } = setup()
    await record('ít cơm')
    sheet.start()
    mics[1].events.onError('failed')
    assert.partialDeepStrictEqual(state(), { phase: 'idle', note: 'ít cơm', error: 'not_heard' })
    assert.equal(mics[1].aborted, true)
  })
  it('Given the microphone is refused, Then the app is told, so the Note button turns off (R1.2)', () => {
    const { sheet, mics, state, onMicBlocked } = setup()
    sheet.start()
    mics[0].events.onError('denied')
    assert.equal(state().error, 'mic_blocked')
    assert.equal(onMicBlocked.mock.callCount(), 1)
  })
  it('Given a note one character over the limit, Then Save is off; a note at the limit can be saved (R3.2)', async () => {
    const { record, sheet, sent, state } = setup()
    await record('ơ'.repeat(NOTE_MAX_CHARS + 1))
    assert.equal(canSaveNote(state()), false)
    await sheet.save()
    assert.deepEqual(sent, [])
    await record('ơ'.repeat(NOTE_MAX_CHARS))
    assert.equal(canSaveNote(state()), true)
  })
})

describe('saving (R3.3–R3.8)', () => {
  it('Given a checked note, When saved, Then it is sent, the sheet closes and the result bar says so (R3.3, R3.4)', async () => {
    const { record, sheet, sent, results } = setup()
    await record('ít cơm không hành')
    await sheet.save()
    assert.deepEqual(sent, [{ orderId: 'o1', op: 'note', quantity: null, note: 'ít cơm không hành', commandId: 'id1' }])
    assert.equal(sheet.state, null)
    assert.partialDeepStrictEqual(results, [{ op: 'note', state: 'done', total: 7 }])
    assert.equal(rowResultText(results[0], say).title, 'Đã ghi chú cho Lê Hương')
  })
  it('Given Save is tapped twice, Then one save is sent (R3.5)', async () => {
    const { record, sheet, sent } = setup()
    await record('ít cơm')
    await Promise.all([sheet.save(), sheet.save()])
    assert.equal(sent.length, 1)
  })
  it('Given a failed save, Then the sheet keeps the note, and saving again reuses the same id (R3.5, R3.7)', async () => {
    const { record, sheet, sent, state } = setup([new Error('network'), saved])
    await record('ít cơm')
    await sheet.save()
    assert.partialDeepStrictEqual(state(), { note: 'ít cơm', error: 'network', saving: false })
    await sheet.save()
    assert.deepEqual(sent.map((c) => c.commandId), ['id1', 'id1'])
  })
  it('Given a failed save, When a different note is recorded, Then it gets a new id', async () => {
    const { record, sheet, sent } = setup([new Error('network'), saved])
    await record('ít cơm')
    await sheet.save()
    await record('giao sau 12h')
    await sheet.save()
    assert.deepEqual(sent.map((c) => c.commandId), ['id1', 'id2'])
  })
  it('Given the order was delivered or deleted meanwhile, Then the sheet closes with a warning (R3.6)', async () => {
    const { record, sheet, results } = setup([{ status: 'not_open', order: null, line: null }])
    await record('ít cơm')
    await sheet.save()
    assert.equal(sheet.state, null)
    assert.partialDeepStrictEqual(results, [{ state: 'failed', error: 'not_open' }])
    assert.equal(rowResultText(results[0], say).title, 'Đơn đã giao hoặc đã xoá')
  })
  it('Given Cancel while recording, Then listening stops and nothing is saved (R3.8)', () => {
    const { sheet, mics, sent } = setup()
    sheet.start()
    sheet.close()
    assert.equal(mics[0].aborted, true)
    assert.equal(sheet.state, null)
    assert.deepEqual(sent, [])
  })
})

describe('the note on the order, demo backend (R3.3, R3.5)', () => {
  beforeEach(() => localStorage.clear())
  const note = { p_order_id: 'demo-1', p_op: 'note', p_quantity: null, p_command_id: 'n1', p_note: 'ít cơm' }

  it('Given an order, When a note is added, Then its total is unchanged and the line is a note', async () => {
    const b = createDemoBackend()
    const before = (await b.listOrders(todayVN())).find((o) => o.id === 'demo-1')
    const r = await b.rpc('apply_order_command', note)
    const after = (await b.listOrders(todayVN())).find((o) => o.id === 'demo-1')
    assert.equal(r.status, 'created')
    assert.equal(r.order.quantity, before.order_lines.reduce((n, l) => n + l.quantity, 0))
    assert.partialDeepStrictEqual(after.order_lines.at(-1), { op: 'note', quantity: 0, message: 'ít cơm' })
  })
  it('Given the same note command again, Then it is a replay; with other text, a conflict', async () => {
    const b = createDemoBackend()
    await b.rpc('apply_order_command', note)
    assert.equal((await b.rpc('apply_order_command', note)).status, 'replayed')
    assert.equal((await b.rpc('apply_order_command', { ...note, p_note: 'khác' })).status, 'conflict')
  })
})
