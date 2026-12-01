import { expect, test } from '@playwright/test'
import { loginAsVerifiedUser } from '../support/helpers'

test.describe('Resume workflows', () => {
  test.beforeEach(async ({ page }) => {
    await loginAsVerifiedUser(page)
  })

  test('creates and edits a resume manually', async ({ page }) => {
    await page.getByRole('button', { name: /Build resume/i }).click()
    await page.getByRole('button', { name: /Create from scratch/i }).click()

    await expect(page.getByRole('heading', { name: 'Build your resume.' })).toBeVisible()

    await page.getByLabel('Resume title').fill('Software Engineer Resume')
    await page.getByLabel('Full name').fill('Alex Candidate')
    await page.getByLabel('Email').fill('alex@example.test')
    await page.getByLabel('Professional summary').fill(
      'Software engineer focused on building reliable web applications.',
    )
    await page.getByLabel('Separate skills with commas').fill('TypeScript, React, Node.js')
    await page
      .locator('#resume-editor-form')
      .getByRole('button', { name: 'Create resume', exact: true })
      .click()

    await expect(
      page.locator('#resume-editor-form').getByRole('button', { name: 'Save changes', exact: true }),
    ).toBeVisible()
    await expect(page.getByLabel('Resume title')).toHaveValue('Software Engineer Resume')

    await page.getByRole('button', { name: /My resumes/i }).click()
    await expect(page.getByText('Software Engineer Resume')).toBeVisible()

    await page.getByRole('button', { name: /Build resume/i }).click()
    await page.getByLabel('Professional summary').fill(
      'Software engineer focused on building reliable, accessible web applications.',
    )
    await page
      .locator('#resume-editor-form')
      .getByRole('button', { name: 'Save changes', exact: true })
      .click()

    await expect(
      page.locator('#resume-editor-form').getByRole('button', { name: 'Save changes', exact: true }),
    ).toBeVisible()
    await page.reload()
    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible()

    await page.getByRole('button', { name: /Build resume/i }).click()
    await expect(page.getByLabel('Professional summary')).toHaveValue(
      'Software engineer focused on building reliable, accessible web applications.',
    )
  })
})
