// specs/walk-in, demo mode with a fake recogniser: say the name, swipe right, fill in the number, save.
import { SWIPE_PX } from '../spikes/a-native/src/voice-commands/domain/voice.js'
import { expect, rowResults, row, stats, test } from './support/fixtures.js'
import { fakeSpeech, press, say } from './support/speech.js'

/** Hold the talk bar, say a name, swipe right past the Swipe_Threshold. */
async function sayName(page, name) {
  const at = await press(page, page.getByRole('button', { name: 'Hold to talk' }))
  await say(page, name)
  await page.mouse.move(at.x + SWIPE_PX + 10, at.y, { steps: 4 })
  await page.mouse.up()
}

test.describe('walk-in (demo mode, fake recogniser)', () => {
  test.beforeEach(async ({ page }) => {
    await fakeSpeech(page)
    await page.goto('./?demo')
    await expect(stats(page).first()).toHaveText('3/3')
  })

  test('Given a new name, When the form is saved, Then a new order appears and the result bar reports it (R1.1, R2.1, R3.2, R3.6, R3.8)', async ({ page }) => {
    await sayName(page, 'Bé Na.')
    const form = page.getByRole('dialog')
    await expect(form.getByRole('textbox', { name: 'Customer name' })).toHaveValue('Bé Na')
    await expect(form.getByRole('spinbutton')).toHaveValue('1')
    await form.getByRole('button', { name: 'One more' }).click()
    await form.getByRole('button', { name: 'One more' }).click()
    await form.getByRole('button', { name: 'Save' }).click()
    await expect(form).toBeHidden()
    await expect(row(page, 'Bé Na').locator('.c-qty')).toHaveText('3')
    await expect(rowResults(page)).toContainText('Bé Na = 3 portions')
    await expect(stats(page).first()).toHaveText('4/4')
  })

  test('Given a name that already has an order, When "Yes" and a new number are saved, Then that order changes (R2.2, R2.5, R3.3, R3.7)', async ({ page }) => {
    await sayName(page, 'Lan')
    const dialog = page.getByRole('dialog')
    await expect(dialog.locator('.sheet-title')).toHaveText('“Chị Lan” already has an order (2 portions). Is this the right customer?')
    await dialog.getByRole('button', { name: 'Yes' }).click()
    await expect(dialog.getByRole('spinbutton')).toHaveValue('2')
    await dialog.getByRole('button', { name: 'One more' }).click()
    await dialog.getByRole('button', { name: 'Save' }).click()
    await expect(dialog).toBeHidden()
    await expect(row(page, 'Chị Lan').locator('.c-qty')).toHaveText('3')
    await expect(stats(page).first()).toHaveText('3/3')
  })

  test('Given the question, When "Say again" is tapped, Then the dialog closes and nothing is saved (R2.6)', async ({ page }) => {
    await sayName(page, 'Lan')
    const dialog = page.getByRole('dialog')
    await dialog.getByRole('button', { name: 'Say again' }).click()
    await expect(dialog).toBeHidden()
    await expect(row(page, 'Chị Lan').locator('.c-qty')).toHaveText('2')
  })

  test('Given the swipe right before any words, Then it keeps listening and no form opens (R1.2)', async ({ page }) => {
    const at = await press(page, page.getByRole('button', { name: 'Hold to talk' }))
    await page.mouse.move(at.x + SWIPE_PX + 10, at.y, { steps: 4 })
    await expect(page.locator('bpb-talk-bar .bubble')).toBeVisible()
    await expect(page.getByRole('dialog')).toBeHidden()
    await page.mouse.up()
  })
})
