// Voice commands domain (specs/voice-commands): the hold-to-talk decision and the command state shown to the chef.
// Pure; moved from coco lib/voice.ts and lib/resultText.ts without behaviour changes.

/**
 * @typedef {import('../../shared/backend/index.js').CommandStatus} CommandStatus
 * @typedef {import('../../shared/backend/index.js').CommandResult} CommandResult
 * @typedef {import('../../shared/backend/index.js').VoiceCommand} VoiceCommand
 * @typedef {import('../../shared/backend/index.js').VoiceRepo} VoiceRepo
 * @typedef {'send' | 'cancelled' | 'hint'} Release
 * @typedef {{ id: string, commandId: string | null, transcript: string, date: string, sentAt: number,
 *   status: 'sending' | 'send_failed' | CommandStatus, result: CommandResult | null, finishedAt: number | null,
 *   shownAt: string }} Tracked
 *   One command as the screen tracks it. `id` is local, so it exists before the server row does.
 * @typedef {'sending' | 'processing' | 'unclaimed' | 'done' | 'failed' | 'send_failed'} View
 */

// Tuning Values (specs/voice-commands design). Tests import these; retune here and in the design row.
export const MIN_HOLD_MS = 400       // Min_Hold: shorter is an accidental tap
export const MAX_HOLD_MS = 15_000    // Hold_Limit: frees the microphone after a forgotten hold
export const SWIPE_PX = 80           // Swipe_Threshold: slide left past it cancels, swipe right past it names a walk-in
export const UNCLAIMED_MS = 30_000   // Pickup_Timeout
export const DONE_VISIBLE_MS = 5_000 // Success_Time
export const POLL_MS = 5_000         // Status_Check interval while a command is pending
export const TICK_MS = 500           // how often the results recheck what has faded or gone unclaimed
export const MAX_RESULTS = 2         // Result_Limit, as in the row result bar
export const MAX_TRANSCRIPT = 500    // data model rule: the longest stored transcript

/** R1.6: slid left past the Swipe_Threshold. @param {number} startX @param {number} x */
export const slidToCancel = (startX, x) => startX - x > SWIPE_PX

/**
 * Walk-in R1.1: true only on the move that crosses the Swipe_Threshold to the right, so a finger resting
 * there doesn't fire later (walk-in R1.2).
 * @param {number} startX @param {number} fromX @param {number} x
 */
export const swipedToName = (startX, fromX, x) => fromX - startX <= SWIPE_PX && x - startX > SWIPE_PX

/**
 * What letting go of the bar does (R1.4–R1.6): only a long enough hold with words, not slid away, sends.
 * @param {number} heldMs @param {boolean} slid @param {string} transcript
 * @returns {Release}
 */
export function releaseOutcome(heldMs, slid, transcript) {
  if (slid) return 'cancelled'
  return heldMs < MIN_HOLD_MS || !transcript.trim() ? 'hint' : 'send'
}

/**
 * What to show for a command at time `now`, or null when it should leave the screen.
 * @param {Tracked} c @param {number} now
 * @returns {View | null}
 */
export function viewOf(c, now) {
  switch (c.status) {
    case 'sending': return 'sending'
    case 'send_failed': return 'send_failed'
    case 'queued': return now - c.sentAt >= UNCLAIMED_MS ? 'unclaimed' : 'processing' // R3.2
    case 'processing': return 'processing'
    case 'done': return now - (c.finishedAt ?? now) >= DONE_VISIBLE_MS ? null : 'done' // R3.4
    case 'failed': return 'failed'
    case 'dismissed': return null
  }
}

/** @param {Tracked} c */
export const isPending = (c) => c.status === 'queued' || c.status === 'processing'

/** @type {Record<CommandStatus, number>} */
const ORDER = { queued: 0, processing: 1, done: 2, failed: 2, dismissed: 2 }

/**
 * Apply a server row. Late or repeated events never move a command backwards (R3.8).
 * @param {Tracked} c @param {VoiceCommand} row @param {number} now
 * @returns {Tracked}
 */
export function applyUpdate(c, row, now) {
  if (c.commandId !== row.id) return c
  if (c.status !== 'sending' && c.status !== 'send_failed' && ORDER[row.status] <= ORDER[c.status]) return c
  const finished = row.status === 'done' || row.status === 'failed'
  return { ...c, status: row.status, result: row.result, finishedAt: finished ? now : null }
}

/** Visible entries, newest first, at most MAX_RESULTS. @param {Tracked[]} list @param {number} now */
export const visibleCommands = (list, now) => list
  .flatMap((c) => { const view = viewOf(c, now); return view ? [{ ...c, view }] : [] })
  .slice(0, MAX_RESULTS)

/** @typedef {import('../../shared/i18n/index.js').MessageKey} MessageKey */
/** @type {Record<string, MessageKey>} */
const ERRORS = {
  not_understood: 'voice.err.notUnderstood',
  not_found: 'voice.err.notFound',
  ambiguous: 'voice.err.ambiguous',
  no_open_order: 'voice.err.noOpenOrder',
  order_api_error: 'voice.err.failed',
  assistant_error: 'voice.err.failed',
}

/**
 * The words of one result entry (R3.1–R3.5), as message keys so they follow the language switch.
 * @param {Tracked} c @param {View} view
 * @param {(key: MessageKey, params?: Record<string, string | number>) => string} say
 * @returns {{ title: string, detail: string }}
 */
export function resultText(c, view, say) {
  const said = `“${c.transcript}”`
  const r = c.result ?? {}
  switch (view) {
    case 'sending': return { title: said, detail: say('voice.sending') }
    case 'processing': return { title: said, detail: say('voice.processing') }
    case 'unclaimed': return { title: say('voice.unclaimed'), detail: `${said} — ${say('voice.unclaimedDetail')}` }
    case 'send_failed': return { title: say('voice.sendFailed'), detail: said }
    case 'failed': {
      const name = r.detail ?? ''
      const key = ERRORS[r.error ?? ''] ?? 'voice.err.failed'
      const title = say(key, { name, count: r.candidates?.length ?? 0 })
      return { title, detail: r.error === 'ambiguous' ? `${(r.candidates ?? []).join(' · ')} — ${say('voice.fullName')}` : said }
    }
    case 'done': {
      const name = r.customer_name ?? ''
      const quantity = r.quantity ?? 0
      const title = r.op === 'delete' ? say('voice.deleted', { name })
        : r.op === 'cancel' ? say('voice.cancelled', { name })
        : say('voice.total', { name, quantity })
      const before = quantity - (r.delta ?? 0)
      const was = r.op !== 'delete' && r.op !== 'cancel' && before > 0 && r.delta ? `${say('voice.from', { before })} · ` : ''
      return { title, detail: `${was}${said}` }
    }
  }
}
