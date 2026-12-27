# MatchCV

MatchCV is an AI-powered resume matching and analytics platform. This repository
starts as an npm-workspaces monorepo with a React web client and an Express API.

## Requirements

- Node.js 20.19 or newer
- npm 10 or newer

## Getting started

```sh
npm install
npm run dev
```

The web app runs at <http://localhost:5173>. The API runs at
<http://localhost:3000>, with a health check at
<http://localhost:3000/api/v1/health/live>. The Vite development server proxies
`/api` requests to the API.

## Authentication API

The API uses MongoDB at `mongodb://127.0.0.1:27017/matchcv` and Redis at
`redis://127.0.0.1:6379` by default. Start MongoDB and Redis locally, then add
the variables from `.env.example` to your `.env`
(if you do not have one yet, copy the example):

```sh
if [ ! -f .env ]; then cp .env.example .env; fi
```

Set `RESEND_API_KEY` to your Resend key and generate distinct random values of
at least 32 bytes for `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET` (for example,
with `openssl rand -base64 48`). `MONGODB_URI` can point to another MongoDB
instance. `API_PUBLIC_URL` must be the API's externally reachable base URL when
sending verification emails outside local development. `WEB_APP_URL` is where
the API redirects users after they confirm their email; set it to the deployed
frontend URL outside local development. `RESEND_FROM_EMAIL` defaults to
Resend's `onboarding@resend.dev` test sender; use a sender on a verified domain
for production.
`REDIS_URL` can point to another Redis instance. The API requires Redis during
startup and uses it to share the five-minute skill taxonomy cache across API
instances.
The API validates both JWT secrets during startup. Set them in the `.env` file
loaded by the API process, then restart the API.
Resume parsing also requires a Google AI Studio Gemini API key in
`GEMINI_API_KEY`; `GEMINI_MODEL` defaults to `gemini-3.5-flash-lite`. The API
sends extracted resume text to Gemini to create and save a structured draft.
Uploaded files are processed in memory and are not stored.

For local signup testing, use a Mailtrap **Email Sandbox** inbox so verification
messages are captured instead of delivered to real recipients. Copy the sandbox
SMTP username and password into `MAILTRAP_SMTP_USER` and `MAILTRAP_SMTP_PASS`,
then set `EMAIL_PROVIDER=mailtrap` in `apps/api/.env` (this is also the default
outside production). The integration always connects to Mailtrap's sandbox SMTP
host. Set `EMAIL_PROVIDER=resend` for production Resend delivery.

Authentication endpoints are mounted under `/api/v1/auth`:

- `POST /register` — accepts `{ "email": "...", "password": "..." }`, creates a
  candidate account, and sends a 24-hour verification link. The web app then
  directs the user to login with a reminder to check their email. Passwords
  must be at least 12 characters.
- `POST /verify-email` — verifies the token after the user explicitly submits
  the confirmation form opened by the email link, then redirects to the web
  app's login page; simply opening the link does not verify the account.
- `POST /verification/resend` — accepts `{ "email": "..." }` and requests a new
  verification email.
- `POST /login` — accepts the registration fields; verified accounts receive a
  15-minute bearer access token, while the 7-day refresh token is set in an
  HttpOnly cookie.
- `POST /refresh` — rotates the refresh cookie and returns a new access token.
- `POST /logout` — revokes the refresh token and clears the cookie.

Registration, login, refresh, email verification, and verification-resend
endpoints are rate-limited. Public registration always creates the `CANDIDATE`
role; assign `ADMIN` only through trusted administrative tooling.

## Resume builder and ATS-friendly PDF export

`POST /api/v1/resumes/parse-file` requires a candidate access token and a
multipart form field named `file`. It accepts PDF and DOCX files up to 5 MB.
PDF is recommended for ATS-friendly sharing. The API extracts text, sends it to
Gemini, and saves the structured draft and raw extracted text to the authenticated
user's MongoDB resume records. Uploaded files themselves are not stored.

Uploads are deduplicated per user using SHA-256 hashes of both the original file
bytes and normalized extracted text. Renaming a file does not bypass the check,
and re-uploading a differently encoded file is also rejected when its extracted
text is equivalent. A duplicate upload returns HTTP 409;
different resume content can be uploaded. Configure `GEMINI_API_KEY` in the API
environment before using this flow.

The signed-in workspace supports manual resume creation and editing of parsed
resumes. Experience and education entries can be added or removed, and the ATS
checks report selected layout and missing content sections. Built-in resume
templates are available immediately, and candidates can save custom templates
with their preferred font, size, colors, and one- or two-column layout.
Templates contain presentation settings only; saved resumes retain their own
content and store a snapshot of the selected design for export.
The resume editor and overview show a live preview of the formatted resume,
including placeholders for missing information. Resume PDF downloads are
available from that preview, so users can review the design before exporting.
Resumes include an optional professional summary and LinkedIn, GitHub, and
portfolio links, which appear in both the preview and exported PDF. Phone number,
city, and country are not collected as resume fields.
`GET /api/v1/templates` lists a candidate's custom templates,
`POST /api/v1/templates` creates one, `PUT /api/v1/templates/:id` updates one, and
`DELETE /api/v1/templates/:id` deletes one. `POST /api/v1/resumes`
creates a manual resume, `GET /api/v1/resumes` lists the
authenticated user's resumes, `GET /api/v1/resumes/:id` reads one resume, and
`PUT /api/v1/resumes/:id` updates it, `PATCH /api/v1/resumes/:id` renames it,
and `DELETE /api/v1/resumes/:id` deletes it. `GET /api/v1/resumes/:id/export-pdf`
downloads a selectable-text PDF using the saved template's font, color, and
layout settings.

## Job description matching

`POST /api/v1/match/analyze` requires a candidate access token and accepts a
saved `resumeId` and raw `jobDescriptionText`. Groq performs the first pass:
it extracts substantive role requirements, compares them with resume evidence,
and identifies technical terms using the MongoDB skills taxonomy. A weighted
requirement-coverage score gives required items twice the weight of preferred
items; matched evidence counts fully, partial or unclear evidence counts
halfway, and missing evidence counts zero. Low-confidence requirements are
excluded from the score and cause the system to continue to Gemini rather than
confidently skip analysis.

Scores below 20% skip Gemini only when the first-pass assessment is sufficiently
confident and has no unclear requirements. Otherwise Gemini receives the
structured resume facts and extracted requirements for detailed suggestions.
It returns matched hard skills, missing critical keywords, and existing-bullet
rewrites; rewrites must not invent responsibilities or quantifiable results.
Contact details and employer names are excluded from both provider prompts.
Redis caches the skill taxonomy for five minutes. Cache reads and writes are
best-effort: a Redis outage is logged and the API falls back to MongoDB.

The response includes the current resume's `matchScore` and, when suggestions
are generated, a `proposedMatchScore` recalculated against the rewritten resume.
It also includes the score method and confidence, extracted requirements with
evidence and status, taxonomy update counts, `matchedHardSkills`,
`missingCriticalKeywords`, and `bulletPointRewrites` (`originalBullet` and
`rewrittenBullet`). Both percentages are provisional model-assisted estimates,
not validated hiring scores.
When suggestions are returned, the web app applies rewrites to matching
existing bullets and immediately opens a separate tailored resume in the
formatted preview without adding it to the saved resume library. It keeps all
other resume content unchanged and uses the most recently updated resume's
template, or Classic when no template has been used. Candidates choose a name
and explicitly save the proposed resume from the preview. Saved resumes can be
edited, renamed, and deleted from the library. The comparison between the
current and proposed resume scores remains visible in both the analysis results
and the tailored resume preview.

Configure `GROQ_API_KEY` and `GROQ_MODEL` in the API environment. The default
model is `openai/gpt-oss-20b`, which Groq currently documents as supporting
strict structured outputs. Gemini remains independently configured by
`GEMINI_API_KEY` and `GEMINI_MODEL`.

## Skill taxonomy data

`tech_skills.mongo.json` is the MongoDB-ready O*NET-derived technology
taxonomy export. It contains technical skills and tools only; it does not
include soft skills. The source attribution and license notice are in
`tech_skills.ATTRIBUTION.txt`.

The API defines a `SkillTaxonomy` collection and provides an idempotent sync
script. Configure `MONGODB_URI` in the API environment before running it. From
the repository root, validate and preview the seed without writing:

```sh
npm run taxonomy:sync --workspace @matchcv/api -- --seed ../../tech_skills.mongo.json
```

Add `--apply` only when ready to write to MongoDB. Seed imports add missing
canonical records and aliases without replacing existing alias data. The
script processes records in batches of 250.

## Real-time trending skills

The API can aggregate in-demand skills from public job postings. A BullMQ
worker fetches `JOB_POSTINGS_URL` on the `TRENDS_SCRAPE_CRON` schedule (every
six hours by default) and upserts postings into MongoDB. The default source is
the public Remotive jobs endpoint; set `JOB_POSTINGS_SOURCE` to a stable source
name when using a different endpoint. Set `TRENDS_WORKER_ENABLED=false` to
disable the worker in a process that serves only HTTP requests.

The worker first matches the job description against the skill taxonomy. If
dictionary matching finds no skill and `GROQ_API_KEY` is configured, it falls
back to Groq classification and validates returned canonical IDs against the
taxonomy. MongoDB stores extracted skills and indexes
`region`, `publishedAt`, and `skills.canonicalId` for time-window aggregation.

The public endpoint is:

```text
GET /api/v1/trends/skills?region=GLOBAL&limit=20
```

It accepts optional `category=hard_skill|soft_skill|tool` and
`windowDays=1..365` filters. Responses are cached in Redis for one hour.

For incremental alias additions, create a JSON file containing `canonicalId`
and a list of reviewed `aliases`, for example:

```json
[
  {
    "canonicalId": "onet31-structured-query-language-sql-d59fde2fcc72",
    "aliases": ["Structured Query Language"]
  }
]
```

Then run:

```sh
npm run taxonomy:sync --workspace @matchcv/api -- --aliases ../../your_alias_updates.json
```

Alias updates are dry runs unless `--apply` is specified. The script rejects
unknown canonical IDs and aliases already owned by another skill, and uses
MongoDB `$addToSet` to make repeated updates safe.

At runtime, Groq may add a new technical skill or alias when its confidence is
high, the observed term is present in the submitted resume or job description,
and the term does not conflict with an existing taxonomy entry. Groq-added
records are marked `source: "Groq-discovered"`. This is automated enrichment,
not human verification; model confidence is not calibrated, so periodically
review new entries and aliases. Ambiguous abbreviations and terms already
owned by another canonical skill are not added as aliases.

## Workspace commands

```sh
npm run build
npm run lint
npm test
npm run test:mailtrap
npm run dev --workspace @matchcv/web
npm run dev --workspace @matchcv/api
```

`npm test` runs the API suite against a temporary in-memory MongoDB and tests
the React login/signup, resume upload, editing, builder, and job-matching
flows. API email calls are mocked in this suite, so they cannot contact Resend
or send messages.
`npm run test:mailtrap` is a separate opt-in integration test that sends one
message to the Mailtrap Email Sandbox; it requires `MAILTRAP_SMTP_USER` and
`MAILTRAP_SMTP_PASS` in
`apps/api/.env`. The message will appear in the sandbox inbox and is not
delivered to its test recipient.

## Project structure

- `apps/web` — React, TypeScript, and Vite single-page application
- `apps/api` — Express, TypeScript, and versioned REST API

Trending skills, analytics, and job workers are not included yet.
