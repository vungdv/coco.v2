// specs/order-notes: the note sheet flow (ported from coco noteSheet.test.ts) and the note op in the demo backend.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  canSaveNote, createNoteSheet, NOTE_MAX_CHARS, NOTE_MAX_MS, type ApplyAnswer, type NoteCommand, type NoteResult, type NoteState,
} from '../src/order-notes/domain/note-sheet.ts'
import { rowResultText } from '../src/row-commands/domain/row-commands.ts'
import { createDemoBackend } from '../src/shared/backend/demo.ts'
import { todayVN } from '../src/shared/date.ts'
import { translate, type MessageKey } from '../src/shared/i18n/index.ts'
import type { SpeechEvents } from '../src/shared/speech.ts'

const order = { id: 'o1', customer_name: 'Lê Hương', quantity: 7 }
const saved: ApplyAnswer = { status: 'created', order: { id: 'o1', quantity: 7 } }
const say = (k: MessageKey, p?: Record<string, string | number>) => translate('vi', k, p)

function setup(answers: (ApplyAnswer | Error)[] = [saved]) {
  const sent: NoteCommand[] = [], results: NoteResult[] = []
  const mics: { events: SpeechEvents; say: string; aborted: boolean }[] = []
  const onMicBlocked = vi.fn()
  let ids = 0
  const sheet = createNoteSheet(
    { apply: async (c) => {
      sent.push(c)
      const a = answers.length > 1 ? answers.shift()! : answers[0]
      if (a instanceof Error) throw a
      return a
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
  /** Holds the button, speaks, lets go. */
  async function record(words: string) {
    sheet.start()
    mics.at(-1)!.say = words
    mics.at(-1)!.events.onText(words, '')
    await sheet.finish()
  }
  sheet.open(order)
  return { sheet, sent, results, mics, record, onMicBlocked, state: () => sheet.state as NoteState }
}

describe('recording a note (R1.3, R2.1–R2.3)', () => {
  it('Given the sheet just opened, Then there is no note and Save is off (R3.1)', () => {
    const { state } = setup()
    expect(state().note).toBe('')
    expect(canSaveNote(state())).toBe(false)
  })
  it('Given the chef is holding the button, Then the words show as they come and Save is off (R2.1, R3.1)', () => {
    const { sheet, mics, state } = setup()
    sheet.start()
    mics[0].events.onText('ít', 'cơm')
    expect(state()).toMatchObject({ phase: 'listening', live: 'ít cơm' })
    expect(canSaveNote(state())).toBe(false)
    sheet.close() // ends the recording and its Recording_Limit timer
  })
  it('Given the chef lets go, Then the note shows for checking and nothing is sent yet (R2.2)', async () => {
    const { record, sent, state } = setup()
    await record('ít cơm không hành')
    expect(state()).toMatchObject({ phase: 'idle', note: 'ít cơm không hành', error: null })
    expect(canSaveNote(state())).toBe(true)
    expect(sent).toEqual([])
  })
  it('Given a misheard note, When recorded again, Then the new note replaces it (R2.3)', async () => {
    const { record, state } = setup()
    await record('ít cơm mạnh')
    await record('ít cơm không hành')
    expect(state().note).toBe('ít cơm không hành')
  })
})

describe('the Recording_Limit (R2.6)', () => {
  beforeEach(() => { vi.useFakeTimers() })
  afterEach(() => { vi.useRealTimers() })

  it('Given a recording held just under the Recording_Limit, Then it is still listening', () => {
    const { sheet, state } = setup()
    sheet.start()
    vi.advanceTimersByTime(NOTE_MAX_MS - 1)
    expect(state().phase).toBe('listening')
  })
  it('Given a recording left on until the Recording_Limit, Then it stops by itself and keeps what was heard', async () => {
    const { sheet, mics, state } = setup()
    sheet.start()
    mics[0].say = 'giao sau 12h'
    await vi.advanceTimersByTimeAsync(NOTE_MAX_MS)
    expect(state()).toMatchObject({ phase: 'idle', note: 'giao sau 12h' })
  })
})

describe('when recording goes wrong (R1.2, R2.4, R2.5, R3.2)', () => {
  it('Given a note, When the chef records and slides left, Then listening stops and the old note stays (R2.4)', async () => {
    const { record, sheet, mics, state } = setup()
    await record('ít cơm')
    sheet.start()
    mics[1].events.onText('giao sau', '')
    sheet.cancel()
    expect(mics[1].aborted).toBe(true)
    mics[1].events.onText('giao sau 12h', '') // late words are ignored
    expect(state()).toMatchObject({ phase: 'idle', note: 'ít cơm', live: '' })
  })
  it('Given nothing was heard, Then the old note stays and the chef is asked to record again (R2.5)', async () => {
    const { record, state } = setup()
    await record('ít cơm')
    await record('')
    expect(state()).toMatchObject({ note: 'ít cơm', error: 'not_heard' })
    expect(canSaveNote(state())).toBe(true)
  })
  it('Given a speech error, Then the old note stays with the same message (R2.5)', async () => {
    const { record, sheet, mics, state } = setup()
    await record('ít cơm')
    sheet.start()
    mics[1].events.onError('failed')
    expect(state()).toMatchObject({ phase: 'idle', note: 'ít cơm', error: 'not_heard' })
    expect(mics[1].aborted).toBe(true)
  })
  it('Given the microphone is refused, Then the app is told, so the Note button turns off (R1.2)', () => {
    const { sheet, mics, state, onMicBlocked } = setup()
    sheet.start()
    mics[0].events.onError('denied')
    expect(state().error).toBe('mic_blocked')
    expect(onMicBlocked).toHaveBeenCalledOnce()
  })
  it('Given a note one character over the limit, Then Save is off; a note at the limit can be saved (R3.2)', async () => {
    const { record, sheet, sent, state } = setup()
    await record('ơ'.repeat(NOTE_MAX_CHARS + 1))
    expect(canSaveNote(state())).toBe(false)
    await sheet.save()
    expect(sent).toEqual([])
    await record('ơ'.repeat(NOTE_MAX_CHARS))
    expect(canSaveNote(state())).toBe(true)
  })
})

describe('saving (R3.3–R3.8)', () => {
  it('Given a checked note, When saved, Then it is sent, the sheet closes and the result bar says so (R3.3, R3.4)', async () => {
    const { record, sheet, sent, results } = setup()
    await record('ít cơm không hành')
    await sheet.save()
    expect(sent).toEqual([{ orderId: 'o1', op: 'note', quantity: null, note: 'ít cơm không hành', commandId: 'id1' }])
    expect(sheet.state).toBeNull()
    expect(results).toMatchObject([{ op: 'note', state: 'done', total: 7 }])
    expect(rowResultText(results[0], say).title).toBe('Đã ghi chú cho Lê Hương')
  })
  it('Given Save is tapped twice, Then one save is sent (R3.5)', async () => {
    const { record, sheet, sent } = setup()
    await record('ít cơm')
    await Promise.all([sheet.save(), sheet.save()])
    expect(sent).toHaveLength(1)
  })
  it('Given a failed save, Then the sheet keeps the note, and saving again reuses the same id (R3.5, R3.7)', async () => {
    const { record, sheet, sent, state } = setup([new Error('network'), saved])
    await record('ít cơm')
    await sheet.save()
    expect(state()).toMatchObject({ note: 'ít cơm', error: 'network', saving: false })
    await sheet.save()
    expect(sent.map((c) => c.commandId)).toEqual(['id1', 'id1'])
  })
  it('Given a failed save, When a different note is recorded, Then it gets a new id', async () => {
    const { record, sheet, sent } = setup([new Error('network'), saved])
    await record('ít cơm')
    await sheet.save()
    await record('giao sau 12h')
    await sheet.save()
    expect(sent.map((c) => c.commandId)).toEqual(['id1', 'id2'])
  })
  it('Given the order was delivered or deleted meanwhile, Then the sheet closes with a warning (R3.6)', async () => {
    const { record, sheet, results } = setup([{ status: 'not_open', order: null }])
    await record('ít cơm')
    await sheet.save()
    expect(sheet.state).toBeNull()
    expect(results).toMatchObject([{ state: 'failed', error: 'not_open' }])
    expect(rowResultText(results[0], say).title).toBe('Đơn đã giao hoặc đã xoá')
  })
  it('Given Cancel while recording, Then listening stops and nothing is saved (R3.8)', () => {
    const { sheet, mics, sent } = setup()
    sheet.start()
    sheet.close()
    expect(mics[0].aborted).toBe(true)
    expect(sheet.state).toBeNull()
    expect(sent).toEqual([])
  })
})

describe('the note on the order, demo backend (R3.3, R3.5)', () => {
  beforeEach(() => localStorage.clear())
  const note = { p_order_id: 'demo-1', p_op: 'note', p_quantity: null, p_command_id: 'n1', p_note: 'ít cơm' }
  type Row = { id: string; order_lines: { op: string; quantity: number; message: string }[] }
  type Answer = { status: string; order: { quantity: number } }

  it('Given an order, When a note is added, Then its total is unchanged and the line is a note', async () => {
    const b = createDemoBackend()
    const before = (await b.listOrders(todayVN()) as Row[]).find((o) => o.id === 'demo-1')!
    const r = await b.rpc<Answer>('apply_order_command', note)
    const after = (await b.listOrders(todayVN()) as Row[]).find((o) => o.id === 'demo-1')!
    expect(r.status).toBe('created')
    expect(r.order.quantity).toBe(before.order_lines.reduce((n, l) => n + l.quantity, 0))
    expect(after.order_lines.at(-1)).toMatchObject({ op: 'note', quantity: 0, message: 'ít cơm' })
  })
  it('Given the same note command again, Then it is a replay; with other text, a conflict', async () => {
    const b = createDemoBackend()
    await b.rpc('apply_order_command', note)
    expect((await b.rpc<Answer>('apply_order_command', note)).status).toBe('replayed')
    expect((await b.rpc<Answer>('apply_order_command', { ...note, p_note: 'khác' })).status).toBe('conflict')
  })
})
