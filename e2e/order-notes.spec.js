// docs/specs/order-notes, against Supabase Local with a fake recogniser: 🎤 Note in the tray, record, check, save.
import { expect, openApp, rowResults, openCommands, row, slide, stats, test } from './support/fixtures.js'
import { fakeSpeech, press, say } from './support/speech.js'

const noteButton = (page, name) => slide(page, name).locator('.tray-btn.note')

test.describe('order-notes (fake recogniser)', () => {
  test('Given a note recorded and saved, Then the row lists it and the totals stay the same (R1.1, R1.3, R2.2, R3.3, R3.4)', async ({ page, day }) => {
    await fakeSpeech(page)
    await openApp(page, day)
    await expect(stats(page).nth(1)).toHaveText('15/15')
    await openCommands(page, 'Chị Lan')
    await expect(slide(page, 'Chị Lan').locator('.tray').getByRole('button')).toHaveText(['🎤 Note', 'Edit', 'Cancel', 'Delete'])
    await noteButton(page, 'Chị Lan').click()
    const sheet = page.getByRole('dialog')
    await expect(sheet.locator('.sheet-title')).toHaveText('Chị Lan · 2 portions')
    await press(page, sheet.getByRole('button', { name: 'Hold to talk' }))
    await say(page, 'ít cơm không hành')
    await page.mouse.up()
    await expect(sheet.locator('.note-text')).toHaveText('ít cơm không hành')
    await sheet.getByRole('button', { name: 'Save' }).click()
    await expect(sheet).toBeHidden()
    await expect(rowResults(page)).toContainText('Note saved for Chị Lan')
    await expect(row(page, 'Chị Lan')).toContainText('ít cơm không hành')
    await expect(stats(page).nth(1)).toHaveText('15/15')
  })

  test('Given a note, When recorded again, Then the new note replaces it (R2.3)', async ({ page, day }) => {
    await fakeSpeech(page)
    await openApp(page, day)
    await openCommands(page, 'Honey')
    await noteButton(page, 'Honey').click()
    const sheet = page.getByRole('dialog')
    const hold = sheet.getByRole('button', { name: 'Hold to talk' })
    await press(page, hold)
    await say(page, 'ít cơm mạnh')
    await page.mouse.up()
    await expect(sheet.locator('.note-text')).toHaveText('ít cơm mạnh')
    await press(page, hold)
    await say(page, 'ít cơm, không hành')
    await page.mouse.up()
    await expect(sheet.locator('.note-text')).toHaveText('ít cơm, không hành')
  })

  test('Given the microphone is refused while recording, Then the sheet says so and the Note button turns off (R1.2)', async ({ page, day }) => {
    await fakeSpeech(page, { deny: true })
    await openApp(page, day)
    await openCommands(page, 'Honey')
    await noteButton(page, 'Honey').click()
    const sheet = page.getByRole('dialog')
    await press(page, sheet.getByRole('button', { name: 'Hold to talk' }))
    await page.mouse.up()
    await expect(sheet.getByRole('alert')).toHaveText('Microphone access is off. Allow it in the browser settings.')
    await sheet.getByRole('button', { name: 'Cancel' }).click()
    await openCommands(page, 'Honey')
    await expect(noteButton(page, 'Honey')).toBeDisabled()
    await expect(slide(page, 'Honey').locator('.tray-btn.set')).toBeEnabled()
  })
})
