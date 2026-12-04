// The commands sent from this screen: send, follow, dismiss (docs/specs/voice-commands R3).
// Framework-free so it can be tested with a fake repo; moved from coco lib/commandTracker.ts.
import { applyUpdate, isPending, MAX_TRANSCRIPT, viewOf } from './domain/voice.js'

/**
 * @typedef {import('./domain/voice.js').Tracked} Tracked
 * @typedef {import('./domain/voice.js').VoiceCommand} VoiceCommand
 * @typedef {import('./domain/voice.js').VoiceRepo} VoiceRepo
 */

/**
 * @param {VoiceRepo} repo
 * @param {(list: Tracked[]) => void} onChange
 */
export function createCommandTracker(repo, onChange, now = () => Date.now()) {
  /** @type {Tracked[]} newest first */
  let list = []
  let seq = 0
  /** @type {Map<string, VoiceCommand>} events that beat the insert response */
  const early = new Map()

  const set = (/** @type {Tracked[]} */ next) => { list = next; onChange(list) }
  /** @param {string} id @param {Partial<Tracked>} p */
  const patch = (id, p) => set(list.map((c) => (c.id === id ? { ...c, ...p } : c)))

  /** @param {VoiceCommand} row */
  function receive(row) {
    if (!list.some((c) => c.commandId === row.id)) { early.set(row.id, row); return }
    set(list.map((c) => applyUpdate(c, row, now())))
  }
  const unsubscribe = repo.subscribe(receive)

  /** @param {Tracked} local */
  async function deliver(local) {
    try {
      const row = await repo.send(local.transcript, local.date)
      patch(local.id, { commandId: row.id, status: 'queued' })
      receive(row)
      const seen = early.get(row.id)
      if (seen) { early.delete(row.id); receive(seen) }
    } catch {
      patch(local.id, { status: 'send_failed' }) // not retried by itself: an insert is not idempotent
    }
  }

  /** R1.4, R2.2. @param {string} transcript @param {string} date */
  function send(transcript, date) {
    const t = now()
    /** @type {Tracked} */
    const local = {
      id: `local-${++seq}`, commandId: null, transcript: transcript.trim().slice(0, MAX_TRANSCRIPT), date,
      sentAt: t, status: 'sending', result: null, finishedAt: null, shownAt: new Date(t).toISOString(),
    }
    set([local, ...list])
    return deliver(local)
  }

  const remove = (/** @type {string} */ id) => set(list.filter((c) => c.id !== id))

  /** R3.3 "Drop" on an unclaimed command, or ✕ on a finished one. @param {string} id */
  async function dismiss(id) {
    const c = list.find((x) => x.id === id)
    if (!c) return
    if (!isPending(c) || !c.commandId) { remove(id); return }
    try {
      if (await repo.dismiss(c.commandId)) remove(id)
      else await refresh() // the Assistant got there first
    } catch { /* keep it on screen: it may still run */ }
  }

  /** R3.7: catch up on anything the live feed missed. */
  async function refresh() {
    const ids = list.filter((c) => isPending(c) && c.commandId).map((c) => /** @type {string} */ (c.commandId))
    if (!ids.length) return
    try { (await repo.get(ids)).forEach(receive) } catch { /* next Status_Check */ }
  }

  /** Drop what has faded out. */
  function prune() {
    const next = list.filter((c) => viewOf(c, now()) !== null)
    if (next.length !== list.length) set(next)
  }

  return { send, dismiss, refresh, prune, stop: unsubscribe, get list() { return list } }
}
