import { expect, test } from '@playwright/test'
import { loginAsVerifiedUser } from '../support/helpers'

test.describe('Template workflows', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsVerifiedUser(page)
  })

  test('creates and deletes a custom template', async ({ page }) => {
    const templateName = `Focused ${Date.now()}`

    await page.getByRole('button', { name: /Templates/i }).click()
    await expect(page.getByRole('heading', { name: 'Templates', exact: true })).toBeVisible()

    await page.getByLabel('Template name').fill(templateName)
    await page.getByRole('button', { name: 'Save template', exact: true }).click()

    const customCard = page.locator('article.template-card').filter({ hasText: templateName })
    await expect(customCard).toBeVisible()
    await expect(customCard.getByRole('button', { name: 'Use template' })).toBeVisible()

    await customCard.getByRole('button', { name: 'Delete template' }).click()
    await expect(page.locator('article.template-card').filter({ hasText: templateName })).toHaveCount(0)
  })
})
