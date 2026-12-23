import fs from 'node:fs'
import path from 'node:path'
import { expect, type Page } from '@playwright/test'

export const apiBaseUrl = process.env.E2E_API_BASE_URL ?? 'http://127.0.0.1:3101'
export const webBaseUrl = process.env.E2E_WEB_BASE_URL ?? 'http://127.0.0.1:5174'
export const verificationCaptureFile = path.resolve(process.cwd(), 'e2e/.state/verification-emails.ndjson')

export type CapturedVerificationEmail = {
  to: string
  token: string
  verificationUrl: string
}

export function readVerificationEmails(): CapturedVerificationEmail[] {
  if (!fs.existsSync(verificationCaptureFile)) {
    return []
  }

  return fs
    .readFileSync(verificationCaptureFile, 'utf8')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => JSON.parse(line) as CapturedVerificationEmail)
}

export async function waitForVerificationEmail(
  email: string,
  timeoutMs = 15_000,
): Promise<CapturedVerificationEmail> {
  const deadline = Date.now() + timeoutMs

  while (Date.now() < deadline) {
    const match = [...readVerificationEmails()].reverse().find((entry) => entry.to === email)
    if (match) {
      return match
    }
    await new Promise((resolve) => setTimeout(resolve, 200))
  }

  throw new Error(`Timed out waiting for verification email for ${email}`)
}

export function uniqueEmail(prefix = 'candidate'): string {
  const nonce = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`
  return `${prefix}+${nonce}@example.test`
}

export async function registerUser(email: string, password: string): Promise<void> {
  const response = await fetch(`${apiBaseUrl}/api/v1/auth/register`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })

  if (response.status !== 201) {
    throw new Error(`Registration failed for ${email}: ${response.status} ${await response.text()}`)
  }
}

export async function verifyUserByEmail(email: string): Promise<void> {
  const verification = await waitForVerificationEmail(email)
  const response = await fetch(`${apiBaseUrl}/api/v1/auth/verify-email`, {
    method: 'POST',
    headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ token: verification.token }),
    redirect: 'manual',
  })

  if (response.status !== 303) {
    throw new Error(`Verification failed for ${email}: ${response.status} ${await response.text()}`)
  }
}

export async function createVerifiedUser(
  password = 'StrongPassword123!',
  prefix = 'candidate',
): Promise<{ email: string; password: string }> {
  const email = uniqueEmail(prefix)
  await registerUser(email, password)
  await verifyUserByEmail(email)
  return { email, password }
}

export async function loginThroughUi(page: Page, email: string, password: string): Promise<void> {
  await page.goto('/login')
  await page.getByLabel('Email address').fill(email)
  await page.getByLabel('Password', { exact: true }).fill(password)
  await page.getByRole('button', { name: 'Sign in', exact: true }).click()
  await expect(page.getByRole('button', { name: 'Sign out' })).toBeVisible()
}

export async function loginAsVerifiedUser(page: Page): Promise<{ email: string; password: string }> {
  const user = await createVerifiedUser()
  await loginThroughUi(page, user.email, user.password)
  return user
}
