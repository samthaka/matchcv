import { expect, test } from '@playwright/test'
import {
  createVerifiedUser,
  loginThroughUi,
  uniqueEmail,
  waitForVerificationEmail,
} from '../support/helpers'

const password = 'StrongPassword123!'

test.describe('Authentication workflows', () => {
  test('signs up, verifies email, and logs in', async ({ page }) => {
    const email = uniqueEmail('signup')

    await page.goto('/signup')
    await page.getByLabel('Email address').fill(email)
    await page.getByLabel('Password', { exact: true }).fill(password)
    await page.getByLabel('Confirm password', { exact: true }).fill(password)
    await page.getByRole('button', { name: 'Create account', exact: true }).click()

    await expect(page.getByRole('status')).toContainText(
      'Account created. Check your inbox for the verification link, then return here to sign in.',
    )

    const verification = await waitForVerificationEmail(email)
    await page.goto(verification.verificationUrl)
    await expect(page.getByRole('heading', { name: 'Verify your email' })).toBeVisible()
    await page.getByRole('button', { name: 'Verify email address', exact: true }).click()

    await expect(page).toHaveURL(/\/login\?email-verified=1/)
    await expect(page.getByRole('status')).toContainText(
      'Email verified successfully. You can now sign in.',
    )

    await page.getByLabel('Email address').fill(email)
    await page.getByLabel('Password', { exact: true }).fill(password)
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()

    await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Start with your resume.' })).toBeVisible()
  })

  test('rejects invalid login credentials', async ({ page }) => {
    const user = await createVerifiedUser(password, 'invalid-login')

    await page.goto('/login')
    await page.getByLabel('Email address').fill(user.email)
    await page.getByLabel('Password', { exact: true }).fill('WrongPassword123!')
    await page.getByRole('button', { name: 'Sign in', exact: true }).click()

    await expect(page.getByRole('alert')).toContainText('Invalid email or password')
    await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeVisible()
  })

  test('logs in and logs out', async ({ page }) => {
    const user = await createVerifiedUser(password, 'logout')

    await loginThroughUi(page, user.email, user.password)
    await page.getByRole('button', { name: 'Sign out' }).click()

    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByRole('heading', { name: 'Sign in to your account' })).toBeVisible()
  })
})
