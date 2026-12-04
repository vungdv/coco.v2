// A stand-in for coco's Assistant during the e2e run, against Supabase Local. It uses the Assistant's own contract,
// as coco's Voice Command API does with the service role: claim_voice_command, place_order_line (source 'voice'),
// finish_voice_command. It understands only the simple Vietnamese command forms; the real extraction is the Assistant's.
import { rpc } from './supabase-local.js'

/** How often the stand-in looks for a queued command. */
const POLL_MS = 200

const plain = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd').toLowerCase()
const HONORIFICS = new Set(['chi', 'anh', 'em', 'co', 'chu', 'bac', 'ba', 'ong', 'ban'])
/** Word order is ignored; only a leading honorific is dropped, since "Anh" also ends names like "Minh Anh". */
const key = (name) => {
  const words = plain(name).replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).filter(Boolean)
  return (words.length > 1 && HONORIFICS.has(words[0]) ? words.slice(1) : words).sort().join(' ')
}

const PATTERNS = [
  ['delete', /^(.+?)[,\s]+(?:xoá|xóa) đơn$/iu],
  ['cancel', /^(.+?)[,\s]+(?:huỷ|hủy) đơn$/iu],
  ['add', /^(.+?)[,\s]+thêm (\d+)(?: suất| phần)?$/iu],
  ['reduce', /^(.+?)[,\s]+(?:bớt|giảm) (\d+)(?: suất| phần)?$/iu],
  ['set', /^(.+?)[,\s]+(\d+) (?:suất|phần)$/iu],
]

function parse(transcript) {
  const s = transcript.normalize('NFC').trim().replace(/[.!]+$/, '')
  for (const [op, re] of PATTERNS) {
    const m = re.exec(s)
    if (m) return { op, name: m[1].trim(), qty: m[2] === undefined ? null : Number(m[2]) }
  }
  return null
}

/** Decide and apply one claimed command; answers what finish_voice_command records. */
async function apply({ command, orders }) {
  const p = parse(command.transcript)
  if (!p) return ['failed', { error: 'not_understood' }]
  const open = orders.filter((o) => !o.delivered)
  const exact = open.filter((o) => key(o.customer_name) === key(p.name))
  const matches = exact.length ? exact
    : open.filter((o) => key(p.name).split(' ').every((w) => key(o.customer_name).split(' ').includes(w)))
  if (matches.length > 1) return ['failed', { error: 'ambiguous', detail: p.name, candidates: matches.map((o) => o.customer_name) }]
  const [match] = matches
  if (!match && p.op !== 'add' && p.op !== 'set') return ['failed', { error: 'not_found', detail: p.name }]

  const placed = await rpc('place_order_line', {
    p_delivery_date: command.delivery_date, p_op: p.op, p_quantity: p.qty,
    p_customer_name: match?.customer_name ?? p.name, p_customer_id: match?.customer_id ?? null,
    p_source: 'voice', p_external_id: command.id, p_message: command.transcript,
  })
  if (!placed.order) return ['failed', { error: 'not_found', detail: p.name }]
  return ['done', { op: p.op, order_id: placed.order.id, customer_name: placed.order.customer_name,
    quantity: placed.order.quantity, delta: placed.line.quantity }]
}

/** Start answering voice commands; returns the function that stops it. */
export function startAssistant() {
  let stopped = false
  let timer
  const tick = async () => {
    try {
      for (let claimed; !stopped && (claimed = await rpc('claim_voice_command', {}));) {
        const [status, result] = await apply(claimed).catch((e) => ['failed', { error: 'assistant_error', detail: String(e) }])
        await rpc('finish_voice_command', { p_id: claimed.command.id, p_status: status, p_result: result })
      }
    } catch (e) {
      console.error('stand-in Assistant:', e)
    }
    if (!stopped) timer = setTimeout(tick, POLL_MS)
  }
  tick()
  return () => { stopped = true; clearTimeout(timer) }
}
