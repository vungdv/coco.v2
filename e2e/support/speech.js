// A fake browser recogniser (Web Speech API), installed before the page loads, so e2e tests can "speak".
// The page sees window.SpeechRecognition; the test drives the newest recognition with say() and deny().

/** @param {import('@playwright/test').Page} page @param {{ deny?: boolean }} [opts] */
export async function fakeSpeech(page, { deny = false } = {}) {
  await page.addInitScript(({ deny }) => {
    const all = []
    class FakeRecognition {
      lang = ''; continuous = false; interimResults = false
      onresult = null; onerror = null; onend = null
      words = []
      constructor() { all.push(this) }
      start() {
        if (deny) setTimeout(() => { this.onerror?.({ error: 'not-allowed' }); this.onend?.() })
      }
      stop() { setTimeout(() => this.onend?.()) }
      abort() {}
    }
    window.SpeechRecognition = FakeRecognition
    window.__speech = {
      /** Final words for the newest recognition, as Chrome reports them: the whole list each time. */
      say(text) {
        const r = all.at(-1)
        r.words.push(text)
        r.onresult?.({ results: r.words.map((transcript) => ({ isFinal: true, 0: { transcript } })) })
      },
      count: () => all.length,
    }
  }, { deny })
}

/** @param {import('@playwright/test').Page} page @param {string} text */
export const say = (page, text) => page.evaluate((t) => window.__speech.say(t), text)

/**
 * Press and hold a button with the mouse (pointer events), as a finger would.
 * @param {import('@playwright/test').Page} page
 * @param {import('@playwright/test').Locator} button
 */
export async function press(page, button) {
  const box = await button.boundingBox()
  if (!box) throw new Error('button not visible')
  const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
  await page.mouse.move(at.x, at.y)
  await page.mouse.down()
  return at
}
