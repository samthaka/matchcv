import fs from 'node:fs'
import path from 'node:path'

export const e2eRoot = path.resolve(process.cwd(), 'e2e')
export const stateDir = path.join(e2eRoot, '.state')
export const mongoUriFile = path.join(stateDir, 'mongo-uri.txt')
export const verificationCaptureFile = path.join(stateDir, 'verification-emails.ndjson')

export const apiPort = Number(process.env.E2E_API_PORT ?? 3101)
export const webPort = Number(process.env.E2E_WEB_PORT ?? 5174)
export const apiBaseUrl = `http://127.0.0.1:${apiPort}`
export const webBaseUrl = `http://127.0.0.1:${webPort}`

export const jwtAccessSecret = 'e2e-access-secret-value-with-at-least-32-bytes'
export const jwtRefreshSecret = 'e2e-refresh-secret-value-with-at-least-32-bytes'

export function ensureStateDir() {
  fs.mkdirSync(stateDir, { recursive: true })
}

export function resetVerificationCapture() {
  ensureStateDir()
  fs.writeFileSync(verificationCaptureFile, '')
}
