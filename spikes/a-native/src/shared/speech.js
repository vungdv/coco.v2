// Browser speech to text (Web Speech API, vi-VN), shared by voice-commands and order-notes.
// Moved from coco lib/speech.ts without behaviour changes (docs/specs/voice-commands design).

/**
 * @typedef {{ readonly isFinal: boolean, readonly 0: { transcript: string } }} RecognitionResult
 * @typedef {{
 *   lang: string, continuous: boolean, interimResults: boolean,
 *   onresult: ((e: { results: ArrayLike<RecognitionResult> }) => void) | null,
 *   onerror: ((e: { error: string }) => void) | null,
 *   onend: (() => void) | null,
 *   start(): void, stop(): void, abort(): void,
 * }} Recognition
 * @typedef {new () => Recognition} RecognitionCtor
 * @typedef {'denied' | 'failed'} SpeechError
 * @typedef {{ onText(finalText: string, interim: string): void, onError(error: SpeechError): void }} SpeechEvents
 * @typedef {{ stop(): Promise<string>, abort(): void }} Recording
 */

// Tuning Values (docs/specs/voice-commands design)
export const STOP_TIMEOUT_MS = 2_000 // some browsers never end a stopped recognition: give up waiting after this

/** The browser's recogniser, or null when it has none. @returns {RecognitionCtor | null} */
export function speechCtor(w = /** @type {unknown} */ (globalThis)) {
  const g = /** @type {{ SpeechRecognition?: RecognitionCtor, webkitSpeechRecognition?: RecognitionCtor }} */ (w)
  return g.SpeechRecognition ?? g.webkitSpeechRecognition ?? null
}

const join = (/** @type {string[]} */ ...parts) => parts.map((p) => p.trim()).filter(Boolean).join(' ')

/**
 * One hold: listens until stop() or abort().
 * @param {RecognitionCtor} Ctor
 * @param {SpeechEvents} events
 * @returns {Recording}
 */
export function listen(Ctor, events) {
  let kept = '' // text from earlier recognition sessions of this hold
  let finalText = ''
  let interim = ''
  let over = false
  /** @type {((text: string) => void) | null} */
  let done = null
  const rec = new Ctor()
  rec.lang = 'vi-VN'
  rec.continuous = true
  rec.interimResults = true

  const text = () => join(kept, finalText, interim)
  const finish = () => { over = true; done?.(text()); done = null }

  rec.onresult = (e) => {
    /** @type {string[]} */ const finals = []
    /** @type {string[]} */ const pending = []
    // rebuilt from the whole list each time: Android Chrome repeats results if they are appended by index
    for (let i = 0; i < e.results.length; i++) (e.results[i].isFinal ? finals : pending).push(e.results[i][0].transcript)
    finalText = join(...finals)
    interim = join(...pending)
    events.onText(join(kept, finalText), interim)
  }
  rec.onerror = ({ error }) => {
    if (error === 'no-speech' || error === 'aborted') return
    over = true
    events.onError(error === 'not-allowed' || error === 'service-not-allowed' ? 'denied' : 'failed')
  }
  rec.onend = () => {
    if (done || over) { finish(); return }
    // Safari ends on a pause while the chef still holds the button: keep what was heard and listen again
    kept = text()
    finalText = interim = ''
    try { rec.start() } catch { over = true }
  }

  try { rec.start() } catch { over = true; events.onError('failed') }

  return {
    /** Stop listening and resolve with everything heard, including words still being recognised. */
    stop() {
      if (over) return Promise.resolve(text())
      return new Promise((resolve) => {
        const timer = setTimeout(() => finish(), STOP_TIMEOUT_MS)
        done = (t) => { clearTimeout(timer); resolve(t) }
        rec.stop()
      })
    },
    abort() { over = true; rec.abort() },
  }
}

/** Is the microphone blocked by the browser's permission? Null when the browser can't say. @returns {Promise<PermissionStatus | null>} */
export async function micPermission() {
  try {
    return await navigator.permissions.query({ name: /** @type {PermissionName} */ ('microphone') })
  } catch { return null }
}
