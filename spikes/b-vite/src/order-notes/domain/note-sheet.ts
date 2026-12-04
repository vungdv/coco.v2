// The note sheet flow (docs/specs/order-notes): record a note by voice, check it, save it on one order.
// Pure; moved from coco lib/noteSheet.ts without behaviour changes.
import { retry } from '../../shared/http.ts'
import type { Recording, SpeechError, SpeechEvents } from '../../shared/speech.ts'

// Tuning Values (docs/specs/order-notes design)
export const NOTE_MAX_MS = 60_000 // Recording_Limit: only stops a recording that was left on
export const NOTE_MAX_CHARS = 500 // business rule (requirements R3.2): the data model's note limit
export const CANCEL_SLIDE_PX = 80 // a slide left this far drops the recording (R2.4); same as the talk bar's

export interface NoteOrder { id: string; customer_name: string; quantity: number }
export type Listen = (events: SpeechEvents) => Recording

export interface NoteState {
  order: NoteOrder
  phase: 'idle' | 'listening' | 'finishing'
  note: string // the last note heard; kept when a later recording is cancelled or fails (R2.4, R2.5)
  live: string // the words of the recording in progress (R2.1)
  error: 'not_heard' | 'mic_blocked' | 'network' | 'conflict' | null
  saving: boolean
}
export interface ApplyAnswer { status: string; order: { id: string; quantity: number } | null }
export interface NoteCommand { orderId: string; op: 'note'; quantity: null; note: string; commandId: string }
/** The bpb:row-result contract (docs/specs/row-commands design). */
export interface NoteResult {
  id: string; orderId: string; name: string; op: 'note'; state: 'done' | 'failed'
  error?: 'not_open'; total?: number; delta?: number; at: string; doneAt?: number
}

/** Characters as the database counts them. */
export const tooLong = (note: string) => [...note].length > NOTE_MAX_CHARS
/** R3.1, R3.2. */
export const canSaveNote = (s: NoteState) => !!s.note && s.phase === 'idle' && !s.saving && !tooLong(s.note)

export function createNoteSheet(
  repo: { apply(command: NoteCommand): Promise<ApplyAnswer> },
  listen: Listen,
  onChange: (state: NoteState | null) => void,
  onResult: (result: NoteResult) => void,
  opts: { onMicBlocked?: () => void; now?: () => number; newId?: () => string; tries?: number; backoffMs?: number;
    sleep?: (ms: number) => Promise<unknown> } = {},
) {
  const now = opts.now ?? (() => Date.now())
  const newId = opts.newId ?? (() => crypto.randomUUID())
  let state: NoteState | null = null
  let recording: Recording | null = null
  let take = 0  // bumped when a recording is dropped, so its late words are ignored
  let sheet = 0 // a save that finishes after its sheet was closed must not touch the next one
  let cap: ReturnType<typeof setTimeout> | undefined
  let last: { note: string; id: string } | null = null

  const set = (next: NoteState | null) => { state = next; onChange(state) }
  const patch = (p: Partial<NoteState>) => { if (state) set({ ...state, ...p }) }

  /** Stops listening and forgets what that recording heard. */
  function drop() {
    take++
    clearTimeout(cap)
    recording?.abort()
    recording = null
  }

  /** R1.3. */
  function open(order: NoteOrder) {
    drop()
    sheet++
    last = null
    set({ order, phase: 'idle', note: '', live: '', error: null, saving: false })
  }

  /** R3.8. */
  function close() {
    drop()
    sheet++
    last = null
    set(null)
  }

  function failed(e: SpeechError) {
    drop()
    patch({ phase: 'idle', live: '', error: e === 'denied' ? 'mic_blocked' : 'not_heard' }) // R2.5
    if (e === 'denied') opts.onMicBlocked?.() // R1.2
  }

  /** R2.1, R2.3: a new recording. Ignored while one is running or a save is in flight. */
  function start() {
    if (!state || state.saving || state.phase !== 'idle') return
    drop()
    const mine = take
    patch({ phase: 'listening', live: '', error: null })
    cap = setTimeout(finish, NOTE_MAX_MS) // R2.6
    const r = listen({
      onText: (final, interim) => { if (mine === take) patch({ live: `${final} ${interim}`.trim() }) },
      onError: (e) => { if (mine === take) failed(e) },
    })
    if (mine === take) recording = r
    else r.abort() // it failed while starting
  }

  /** R2.2: the new note replaces the old one; hearing nothing keeps the old one (R2.5). */
  async function finish() {
    if (state?.phase !== 'listening' || !recording) return
    clearTimeout(cap)
    const mine = take
    patch({ phase: 'finishing' })
    const heard = (await recording.stop()).trim()
    if (mine !== take) return
    recording = null
    patch(heard ? { phase: 'idle', live: '', note: heard } : { phase: 'idle', live: '', error: 'not_heard' })
  }

  /** R2.4: slid left (or the touch was lost) while recording. */
  function cancel() {
    if (!state || state.phase === 'idle') return
    drop()
    patch({ phase: 'idle', live: '' })
  }

  /** R3.3–R3.7. */
  async function save() {
    if (!state || !canSaveNote(state)) return
    const { order, note } = state
    // R3.5: saving the same note again reuses its id, so it replays instead of adding a second line
    const { id } = last?.note === note ? last : (last = { note, id: newId() })
    const mine = sheet
    patch({ saving: true, error: null })
    const answer = await retry(() => repo.apply({ orderId: order.id, op: 'note', quantity: null, note, commandId: id }),
      opts.tries, opts.backoffMs, opts.sleep ? { sleep: opts.sleep } : {}).catch(() => null)
    const at = now()
    const entry = { id, orderId: order.id, name: order.customer_name, op: 'note' as const, at: new Date(at).toISOString() }
    // a save that landed, or an order that is gone, is reported even if its sheet was closed
    if (answer?.status === 'created' || answer?.status === 'replayed') {
      onResult({ ...entry, state: 'done', total: answer.order?.quantity ?? order.quantity, delta: 0, doneAt: at })
    } else if (answer?.status === 'not_open' || answer?.status === 'no_open_order') {
      onResult({ ...entry, state: 'failed', error: 'not_open' }) // R3.6
    } else {
      if (mine === sheet) patch({ saving: false, error: answer ? 'conflict' : 'network' }) // R3.7
      return
    }
    if (mine === sheet) close()
  }

  return { open, close, start, finish, cancel, save, get state() { return state } }
}
