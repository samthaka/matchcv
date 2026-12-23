import { spawn } from 'node:child_process'
import fs from 'node:fs'
import { MongoMemoryServer } from 'mongodb-memory-server'
import {
  apiPort,
  ensureStateDir,
  jwtAccessSecret,
  jwtRefreshSecret,
  mongoUriFile,
  resetVerificationCapture,
  verificationCaptureFile,
  webPort,
} from './env.mjs'

ensureStateDir()
resetVerificationCapture()

const mongo = await MongoMemoryServer.create()
const mongoUri = mongo.getUri()
fs.writeFileSync(mongoUriFile, mongoUri, 'utf8')

const api = spawn('npm', ['run', 'dev', '--workspace', '@matchcv/api'], {
  stdio: 'inherit',
  env: {
    ...process.env,
    PORT: String(apiPort),
    MONGODB_URI: mongoUri,
    JWT_ACCESS_SECRET: jwtAccessSecret,
    JWT_REFRESH_SECRET: jwtRefreshSecret,
    EMAIL_PROVIDER: 'e2e-capture',
    E2E_VERIFICATION_CAPTURE_PATH: verificationCaptureFile,
    API_PUBLIC_URL: `http://127.0.0.1:${apiPort}`,
    WEB_APP_URL: `http://127.0.0.1:${webPort}`,
    NODE_ENV: 'test',
  },
})

let shuttingDown = false

async function shutdown(signal) {
  if (shuttingDown) return
  shuttingDown = true

  if (api.exitCode === null && !api.killed) {
    api.kill(signal ?? 'SIGTERM')
  }

  try {
    await mongo.stop()
  } catch {
    // ignore shutdown errors
  }
}

process.on('SIGINT', () => {
  void shutdown('SIGINT').finally(() => process.exit(130))
})

process.on('SIGTERM', () => {
  void shutdown('SIGTERM').finally(() => process.exit(143))
})

api.on('exit', (code, signal) => {
  void shutdown(signal ?? 'SIGTERM').finally(() => {
    if (signal) {
      process.kill(process.pid, signal)
      return
    }
    process.exit(code ?? 1)
  })
})
