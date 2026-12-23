# Playwright E2E test suite

This directory contains end-to-end tests for MatchCV using Playwright.

## What it covers

See [WORKFLOWS.md](./WORKFLOWS.md) for the important workflows identified and
covered by this suite (signup/verification/login/logout, manual resume tasks,
template management, and job match analysis UI flow).

## Test environment

- **Database:** an ephemeral in-memory MongoDB instance started with
  `mongodb-memory-server` for each test run (no external MongoDB required).
- **API:** started from `apps/api` with test-only environment variables and
  `EMAIL_PROVIDER=e2e-capture` so verification emails are written to
  `e2e/.state/verification-emails.ndjson` instead of being sent.
- **Web:** Vite dev server started from `apps/web` and proxied to the test API.

External AI integrations (Gemini resume parsing and Groq/Gemini match analysis)
are not required for this suite; the match workflow is exercised with a
deterministic intercepted API response.

## Prerequisites

```sh
npm install
npm run test:e2e:install
```

## Run tests

```sh
npm run test:e2e
```

Useful variants:

```sh
npm run test:e2e:ui
npx playwright test e2e/tests/auth.spec.ts
```
