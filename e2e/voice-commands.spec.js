// specs/voice-commands, against Supabase Local with a fake recogniser: hold, speak, let go. The stand-in
// Assistant (support/assistant.js) applies it through coco's Assistant RPCs; the result comes back over Realtime.
import { MIN_HOLD_MS, SWIPE_PX } from '../spikes/a-native/src/voice-commands/domain/voice.js'
import { expect, openApp, row, test } from './support/fixtures.js'
import { fakeSpeech, press, say } from './support/speech.js'

const talkBar = (page) => page.getByRole('button', { name: 'Hold to talk' })
const voiceResults = (page) => page.locator('.voice-results')
const bubble = (page) => page.locator('bpb-talk-bar .bubble')

test.describe('voice-commands (fake recogniser)', () => {
  test('Given a hold with words, When released, Then the command is sent and the Assistant applies it (R1.2, R1.4, R3.1, R3.4)', async ({ page, day }) => {
    await fakeSpeech(page)
    await openApp(page, day)
    await press(page, talkBar(page))
    await say(page, 'Honey, thêm 2 suất')
    await expect(bubble(page).locator('.final')).toHaveText('Honey, thêm 2 suất')
    await page.waitForTimeout(MIN_HOLD_MS)
    await page.mouse.up()
    await expect(voiceResults(page)).toContainText('Honey = 7 portions')
    await expect(row(page, 'Honey').locator('.c-qty')).toHaveText('7')
    await expect(row(page, 'Honey').locator('.by-voice')).toHaveCount(1) // orders R2.5: the line is marked as voice
  })

  test('Given a hold, When the finger slides left past the Swipe_Threshold and lets go, Then nothing is sent (R1.6)', async ({ page, day }) => {
    await fakeSpeech(page)
    await openApp(page, day)
    const at = await press(page, talkBar(page))
    await say(page, 'Honey, thêm 2 suất')
    await page.mouse.move(at.x - SWIPE_PX - 10, at.y, { steps: 4 })
    await expect(bubble(page).locator('.hint')).toHaveText('Release to cancel')
    await page.waitForTimeout(MIN_HOLD_MS)
    await page.mouse.up()
    await expect(bubble(page)).toBeHidden()
    await expect(voiceResults(page)).toBeHidden()
  })

  test('Given a quick tap, Then nothing is sent and a toast says to hold while speaking (R1.5)', async ({ page, day }) => {
    await fakeSpeech(page)
    await openApp(page, day)
    await press(page, talkBar(page))
    await page.mouse.up()
    await expect(page.locator('.toast')).toHaveText('Hold the button while you speak')
    await expect(voiceResults(page)).toBeHidden()
  })

  test('Given the microphone is refused, Then a typed command replaces the talk bar and is sent the same way (R2.1, R2.2)', async ({ page, day }) => {
    await fakeSpeech(page, { deny: true })
    await openApp(page, day)
    await press(page, talkBar(page))
    await page.mouse.up()
    await page.getByRole('button', { name: 'Type a command' }).click()
    await page.locator('bpb-typed-command input').fill('Chị Lan, 4 suất')
    await page.getByRole('button', { name: 'Send' }).click()
    await expect(voiceResults(page)).toContainText('Chị Lan = 4 portions')
    await expect(row(page, 'Chị Lan').locator('.c-qty')).toHaveText('4')
  })

  test('Given an unknown name, Then a warning stays until dismissed (R3.5)', async ({ page, day }) => {
    await fakeSpeech(page)
    await openApp(page, day)
    await press(page, talkBar(page))
    await say(page, 'Minh Khang bớt 1')
    await page.waitForTimeout(MIN_HOLD_MS)
    await page.mouse.up()
    const failed = voiceResults(page).locator('.res.failed')
    await expect(failed).toContainText('No order found for “Minh Khang”')
    await failed.getByRole('button', { name: 'Close' }).click()
    await expect(voiceResults(page)).toBeHidden()
  })
})
