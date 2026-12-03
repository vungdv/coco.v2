// specs/row-commands, demo mode: slide or use the keyboard button, then Edit, Cancel (two taps) or Delete.
import { expect, rowResults, openCommands, row, settled, slide, stats, test } from './support/fixtures.js'

const tray = (page, name) => slide(page, name).locator('.tray')

test.describe('row-commands (demo mode)', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('./?demo')
    await expect(stats(page).first()).toHaveText('3/3')
  })

  test('Given an open order, When its row is dragged left, Then the tray shows Note, Edit, Cancel and Delete (R1.1, order-notes R1.1)', async ({ page }) => {
    const box = await row(page, 'Anh Minh').boundingBox()
    const y = box.y + box.height / 2
    await page.mouse.move(box.x + box.width - 20, y)
    await page.mouse.down()
    await page.mouse.move(box.x + box.width - 80, y + 2, { steps: 4 })
    await page.mouse.move(box.x + box.width - 160, y + 2, { steps: 4 })
    await page.mouse.up()
    await settled(page, 'Anh Minh')
    await expect(tray(page, 'Anh Minh')).toHaveAttribute('aria-hidden', 'false')
    await expect(tray(page, 'Anh Minh').getByRole('button')).toHaveText(['🎤 Note', 'Edit', 'Cancel', 'Delete'])
  })

  test('Given the keyboard button, When Edit sets 8 to 6, Then the row says 6 and the result bar reports it (R1.8, R2)', async ({ page }) => {
    await openCommands(page, 'Anh Minh')
    await tray(page, 'Anh Minh').getByRole('button', { name: 'Edit' }).click()
    const sheet = page.getByRole('dialog')
    await expect(sheet).toBeVisible()
    await sheet.getByRole('button', { name: 'One less' }).click()
    await sheet.getByRole('button', { name: 'One less' }).click()
    await sheet.getByRole('button', { name: 'Save' }).click()
    await expect(row(page, 'Anh Minh').locator('.c-qty')).toHaveText('6')
    await expect(rowResults(page)).toContainText('Anh Minh')
    await expect(stats(page).nth(1)).toHaveText('13/13')
  })

  test('Given Cancel, When tapped once, Then it asks "Cancel?"; tapped again, Then the order is cancelled (R3)', async ({ page }) => {
    await openCommands(page, 'Chị Lan')
    const cancel = tray(page, 'Chị Lan').locator('.tray-btn.cancel')
    await cancel.click()
    await expect(cancel).toHaveText('Cancel?')
    await cancel.click()
    await expect(row(page, 'Chị Lan')).toHaveClass(/cancelled/)
    await expect(stats(page).first()).toHaveText('2/2')
  })

  test('Given Delete confirmed, Then the order leaves the list (R6)', async ({ page }) => {
    await openCommands(page, 'Honey')
    const del = tray(page, 'Honey').locator('.tray-btn.delete')
    await del.click()
    await del.click()
    await expect(row(page, 'Honey')).toHaveCount(0)
  })

  test('Given a delivered order, Then it has no commands (R8)', async ({ page }) => {
    await page.getByRole('checkbox', { name: 'Mark Honey delivered' }).check()
    await expect(page.getByRole('button', { name: 'Commands for Honey' })).toHaveCount(0)
  })
})
