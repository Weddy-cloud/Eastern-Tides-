# Eastern Tides — Campus Q&A Assistant

Course materials in one place, with a study assistant that answers **only** from what the lecturer uploaded and cites the exact page for every claim.

> Working on the code? Read [`memory.md`](memory.md) first. It records the design decisions, data model, conventions, known limitations and traps that aren't obvious from the code.

## What it does

**Students**
- Browse the course catalogue and enroll.
- **Ask** a course anything. Answers stream in live, cite numbered sources (`[1]`, `[2]`), and clicking a citation opens the PDF at that page in a side panel. Follow-up questions understand the conversation; past conversations are saved per course. Answers can be focused on a single material.
- **Voice**: tap the mic to dictate a question (it's transcribed into the box for you to check), or switch on **Voice mode** for a hands-free conversation: speak, hear the answer read aloud while it's still being written, and it listens again for your follow-up. Every answer, lesson section and community post has a **Listen** button. Voice, speed (0.75×–1.5×) and "read new answers aloud" are set from the chat's settings menu and remembered per browser.
- **Assignment help**: paste a question and get a ranked reading list of relevant pages, not a written answer.
- **Study guides**: an overview, key points with page references, and key-term flashcards for any material.
- **Practice quizzes**: multiple-choice questions from a material (optionally a page range). Answers are graded on the server and only revealed after submission, with explanations and the page to revisit.
- Course FAQ, announcements, a notifications bell, and a one-click export of all their data.
- **Study dashboard**: a day streak, a 12-week activity calendar, and a "worth revisiting" list of materials whose latest quiz scored under 70%, linking straight to what they missed.

**Everyone**
- **Command palette** (`⌘K` / `Ctrl K`, or `/`): jump to any page, your courses, or any course in the catalogue, and run actions such as switching theme. Press `?` for all keyboard shortcuts, including `g h` (home), `g c` (courses) and `g q` (community).
- **Light and dark themes**, following the system setting by default (toggle in the sidebar, on the landing page and on sign-in). Clerk's sign-in and account widgets follow the theme too.

**Lecturers** (in their own **lecturer portal** at `/lecturer`, separate from the student learning area)
- An overview of every course they teach: materials still indexing or failed, questions waiting in the review inbox, and this week's activity, with one-click links to fix each item.
- Drag-and-drop multi-file upload. Week, type and title are guessed from file names. Indexing status updates live, and failed files can be retried.
- **Review inbox** (the knowledge-gap loop): questions the assistant couldn't answer, and answers students rated unhelpful (with their comments), are grouped by question. One reply notifies every student who asked, and can be published as a **verified FAQ** that the assistant then treats as authoritative for similar future questions.
- Announcements (notify enrolled students), FAQ management, co-lecturers/TAs, roster with CSV export, archive/delete.
- **Insights**: questions per day, answer rate, helpfulness, most-asked questions, and most-cited materials.

**Admins**
- Platform stats, people search, role changes (student/lecturer/admin), suspension, and an audit log of sensitive actions.
- Bootstrap the first admin with `ADMIN_EMAILS` in `backend/.env`.

## Roles and permissions

| Action | Student | Lecturer | Admin |
|---|---|---|---|
| Browse catalogue, view materials, read FAQ and announcements | ✓ | ✓ | ✓ |
| Ask, assignment help, study guides, quizzes | When enrolled | ✓ | ✓ |
| Create a course | | ✓ | ✓ |
| Upload/edit materials, answer the review inbox, manage FAQ and announcements, view insights and roster | | Own and co-taught courses | All courses |
| Delete a course | | Courses they own | All courses |
| Change roles, suspend accounts, view audit log | | | ✓ |

New accounts start as students. See [Roles and the lecturer portal](#roles-and-the-lecturer-portal) for how to make someone a lecturer.

## Roles and the lecturer portal

Lecturers sign in through the same Clerk sign-in as students. Role-based access control (RBAC) then decides what they see:

- **Students** land on `/dashboard`, the learning area (catalogue, Ask, study guides, quizzes).
- **Lecturers and admins** land on `/lecturer`, the **lecturer portal**. It has its own sidebar and pages: an overview of their courses, course creation, uploads, the review inbox, FAQ, announcements, insights and settings. A **Student view** link switches to the learning area and back.
- The API enforces every permission on the server; hiding routes in the UI is only a convenience.

### Making someone a lecturer

**MongoDB `users.role` is the source of truth**, and it is read on every API request, so a change takes effect on the user's next request with no redeploy and no sign-out. The user must have signed in once so their record exists. Use any of these:

```bash
# 1. CLI (recommended): audited, notifies the user, and syncs Clerk immediately
cd backend
python -m app.cli users                                   # find the user (email, Clerk ID)
python -m app.cli set-role lecturer@uni.edu lecturer      # or a Clerk ID: user_2abc...
python -m app.cli set-role lecturer@uni.edu student       # revoke
```

```js
// 2. Directly in MongoDB (mongosh or Atlas Data Explorer)
db.users.updateOne({ email: "lecturer@uni.edu" }, { $set: { role: "lecturer" } })
```

```text
3. Admin console: Platform admin → People → change role
```

With Docker, run the CLI inside the API container: `docker compose exec backend python -m app.cli set-role lecturer@uni.edu lecturer`.

### How Clerk enforces it

The backend mirrors the role into the user's Clerk **`public_metadata.role`**. Users can't edit public metadata, so it is safe to put in their session token:

- The CLI and admin console push the new role to Clerk straight away.
- A role changed directly in MongoDB is detected on the user's next request (`users.clerk_role_synced` no longer matches `role`) and pushed to Clerk in the background.
- If someone edits the role in the Clerk dashboard instead, the next request restores the MongoDB value. Always change roles in MongoDB, not in Clerk.

**One-time Clerk setup:** in the Clerk dashboard go to **Sessions → Customize session token** and add:

```json
{ "role": "{{user.public_metadata.role}}" }
```

The frontend then reads the role from the session token and can route a lecturer to the portal before `/auth/me` returns. `/auth/me` (MongoDB) always has the final say. Without this step everything still works; routing just waits for `/auth/me`. Session tokens refresh about every minute, so the claim catches up within a minute of a role change.

## Sample courses

The repo ships two complete sample courses with original lecture notes, rendered to text-based PDFs and indexed through the normal upload pipeline:

| Code | Course | Materials |
|---|---|---|
| `DNET 101` | **Fundamentals of .NET** (.NET 10 LTS and C#) | 8 weekly notes (toolchain, C#, OOP, collections and LINQ, async, ASP.NET Core, EF Core, testing and deployment) and a practice exam with suggested answers |
| `AWS 101` | **Fundamentals of AWS**, aligned to the Cloud Practitioner (CLF-C02) domains | 7 weekly notes (cloud concepts, global infrastructure, security and IAM, compute, storage, databases and networking, monitoring, pricing and support) and a 26-question practice exam with explanations |

```bash
cd backend
python -m app.cli seed --owner lecturer@uni.edu             # create both courses, upload and index
python -m app.cli seed --owner you@uni.edu --promote        # also promote the owner to lecturer
python -m app.cli seed --owner lecturer@uni.edu --course "AWS 101"
python -m app.cli seed --owner lecturer@uni.edu --no-index  # upload only; the API indexes on start-up
python -m app.cli seed-pdfs ./seed-pdfs                     # just write the PDFs to a folder
```

Seeding is idempotent: existing courses and materials are skipped and failed ones are re-indexed. Seeded materials don't notify students. The notes live in `backend/app/seed/content/` as Markdown, so lecturers can edit them; see `backend/app/seed/catalog.py` to add a course.

## Tech stack

| Layer | Choice |
|-------|--------|
| Frontend | React 19 + Vite + TypeScript + Tailwind CSS 4 + TanStack Query |
| Backend | FastAPI (Python 3.11+) |
| Auth | Clerk (JWT verified against JWKS; Svix-signed webhooks) |
| Database | MongoDB (Motor async driver) |
| File storage | Cloudinary |
| Vector DB | Pinecone (one namespace per course) |
| LLM | Groq — `openai/gpt-oss-120b` for answers, `openai/gpt-oss-20b` for follow-up rewriting (reasoning effort `low`) |
| Embeddings | Pinecone Inference (`llama-text-embed-v2`, 384-d); Hugging Face optional |

## Getting started

### Prerequisites

- Node.js 20+ and Python 3.11+
- MongoDB (local or Atlas)
- Accounts for Clerk, Cloudinary, Pinecone, Groq and Hugging Face
- A **standard dense** Pinecone index (not an integrated or document-schema index) with **dimension 384** and **cosine** metric

### Backend

```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements-dev.txt
cp .env.example .env        # fill in the values; set ADMIN_EMAILS to your email
uvicorn app.main:app --reload
```

API docs are at http://localhost:8000/docs (disabled when `APP_ENV=production`).

On startup the API creates MongoDB indexes, backfills older documents to the current schema, and resumes any material indexing that a restart interrupted.

### Frontend

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

Open http://localhost:5173.

### Clerk webhook

Point a Clerk webhook at `POST /api/v1/auth/webhook` for `user.created`, `user.updated` and `user.deleted`, and put its signing secret in `CLERK_WEBHOOK_SECRET`. Deleting a user in Clerk erases their data here. The webhook is required in production and rejected unsigned.

### First-run checklist

1. Sign in once with the email you put in `ADMIN_EMAILS`. You become an admin automatically.
2. Make your lecturers lecturers: `python -m app.cli set-role <email> lecturer` (they must have signed in once), or use **Platform admin → People**.
3. Add the Clerk session-token claim described in [How Clerk enforces it](#how-clerk-enforces-it).
4. Seed the sample courses: `python -m app.cli seed --owner <lecturer email>`.
5. As a lecturer, open the **lecturer portal**, create a course and upload a few text-based PDFs. Wait for each status to clear (usually under a minute).
6. As a student, enroll from the catalogue and try **Ask**. Then ask something the materials don't cover, and confirm it appears in the lecturer's **Review inbox**.

## Configuration

All backend settings come from `backend/.env`; see [`backend/.env.example`](backend/.env.example) for every key. The ones you'll most likely tune:

| Variable | Default | What it controls |
|---|---|---|
| `ADMIN_EMAILS` | — | Comma-separated emails promoted to admin on sign-in |
| `CLERK_ROLE_SYNC` | `true` | Mirror each user's role into Clerk `public_metadata.role` |
| `CLERK_AUTHORIZED_PARTIES` | — | Allowed frontend origins for tokens (set in production) |
| `RAG_TOP_K` | `6` | Excerpts retrieved per question |
| `RAG_SIMILARITY_THRESHOLD` | `0.3` | Below this, a match is ignored and the question counts as unanswered |
| `FAQ_MATCH_THRESHOLD` | `0.82` | How close a question must be to a verified FAQ to use it |
| `LLM_MODEL` / `LLM_FAST_MODEL` | `openai/gpt-oss-120b` / `openai/gpt-oss-20b` | Answering model / follow-up rewriting model. Groq retires models; list current ones at console.groq.com |
| `EMBEDDING_PROVIDER` | `pinecone` | `pinecone` (Pinecone Inference, `llama-text-embed-v2` at 384 dimensions) or `huggingface` (needs paid HF inference credits). Re-index all materials after switching |
| `CHAT_HISTORY_TURNS` | `3` | Previous turns sent with a follow-up |
| `MAX_UPLOAD_MB` / `MAX_PDF_PAGES` | `25` / `400` | Upload limits |
| `INGESTION_CONCURRENCY` | `2` | PDFs indexed at once per server process |
| `RATE_LIMIT_CHAT_PER_MINUTE` | `15` | Chat and assignment-help requests per user per minute |
| `RATE_LIMIT_STUDY_PER_MINUTE` | `5` | New study guides and quizzes per user per minute |
| `RATE_LIMIT_UPLOAD_PER_HOUR` | `60` | Uploads per lecturer per hour |
| `SPEECH_SERVICE_URL` | `https://tts-backend-5fj3.onrender.com` | Speech-to-text / text-to-speech microservice. Empty hides all voice features |
| `STT_FALLBACK_ENABLED` | `true` | If the speech service can't transcribe, use Whisper on Groq (`STT_FALLBACK_MODEL`, default `whisper-large-v3-turbo`) and skip the service for 5 minutes |
| `SPEECH_DEFAULT_VOICE` | `en-US-JennyNeural` | Read-aloud voice for users who haven't picked one |
| `RATE_LIMIT_SPEECH_PER_MINUTE` | `40` | Transcriptions plus read-aloud chunks per user per minute (one answer is several chunks) |

Frontend (`frontend/.env`): `VITE_API_URL` (leave it empty to call the API on the same origin through a proxy) and `VITE_CLERK_PUBLISHABLE_KEY`.

## API overview

All endpoints are under `/api/v1` and need a Clerk bearer token, except health checks and the webhook. Full interactive docs are at `/docs` in development.

| Area | Endpoints |
|---|---|
| Account | `GET/PATCH /auth/me`, `GET /auth/me/export`, `POST /auth/webhook` |
| Courses | `GET/POST /courses`, `GET /courses/departments`, `GET/PATCH/DELETE /courses/{id}`, `POST/DELETE /courses/{id}/enroll`, `GET /courses/{id}/students`, `GET/POST /courses/{id}/lecturers`, `DELETE /courses/{id}/lecturers/{userId}` |
| Materials | `GET/POST /courses/{id}/materials`, `GET/PATCH/DELETE /materials/{id}`, `POST /materials/{id}/reindex`, `GET /materials/{id}/download` |
| Chat | `POST /courses/{id}/chat`, `POST /courses/{id}/chat/stream` (Server-Sent Events), `GET /courses/{id}/chat/history`, `GET /courses/{id}/chat/sessions`, `DELETE /courses/{id}/chat/sessions/{sid}`, `PATCH /courses/{id}/chat/{msgId}/feedback`, `GET /courses/{id}/chat/analytics` |
| Assignment help | `POST /courses/{id}/assignments/search` |
| Review inbox & FAQ | `GET /courses/{id}/review`, `POST /courses/{id}/review/resolve`, `GET/POST /courses/{id}/faqs`, `PATCH/DELETE /faqs/{id}` |
| Announcements | `GET/POST /courses/{id}/announcements`, `GET /announcements/feed`, `PATCH/DELETE /announcements/{id}` |
| Notifications | `GET /notifications`, `POST /notifications/{id}/read`, `POST /notifications/read-all` |
| Study | `GET /materials/{id}/summary`, `POST /quizzes`, `GET /quizzes/{id}`, `POST /quizzes/{id}/submit`, `GET /me/progress` |
| Speech | `GET /speech/config`, `POST /speech/warmup`, `POST /speech/transcribe` (multipart `file`), `POST /speech/synthesize` (`{text, voice}` → `audio/wav`) |
| Lecturer portal | `GET /lecturer/overview` |
| Admin | `GET /admin/stats`, `GET /admin/users`, `PATCH /admin/users/{id}/role`, `PATCH /admin/users/{id}/suspension`, `GET /admin/audit-logs` |
| Health | `GET /health`, `GET /health/ready` (outside `/api/v1`) |

The stream endpoint sends these events in order: `status` (searching, then writing), `meta` (numbered citations), many `token` events, then `done` (with the saved message ID). If something fails mid-answer it sends `error` instead of `done`. Every error response has the shape `{detail, code, request_id}`.

Speech goes through the API rather than straight to the microservice: the service has no CORS or auth, and an unknown voice makes it fail, so the API adds sign-in, rate limits, size caps and a voice allow-list. The browser converts recordings to 16 kHz mono WAV before upload. Read-aloud splits text into chunks (a short first one so audio starts quickly, then larger ones fetched while earlier audio plays), and streamed answers are spoken sentence by sentence as they arrive. The speech host sleeps when idle, so the chat page calls `/speech/warmup` when it opens. Quote the `request_id` when reporting a problem; it appears in the server logs.

## Quality checks

```bash
# backend
cd backend && ruff check app tests && ruff format --check app tests && pytest -q

# frontend
cd frontend && npm run lint && npm test && npm run build
```

The backend tests use an in-memory MongoDB and stubbed AI/storage services, so they run offline. They cover authorization rules (course ownership, enrollment gating, admin-only routes), upload validation, the chat → review inbox → FAQ loop, SSE streaming, rate limiting, and quiz grading, and study streaks. The frontend unit tests (Vitest) cover the chat SSE parser, command-palette ranking, the activity calendar layout and theme resolution. GitHub Actions runs all of the above on every push and pull request (`.github/workflows/ci.yml`).

## Deploying

`docker compose up --build` runs the backend on `:8000` and the frontend (nginx) on `:8080`, with nginx proxying `/api` to the backend. Set `VITE_CLERK_PUBLISHABLE_KEY` in your shell first.

For production:
- `APP_ENV=production`, `LOG_JSON=true`, `CLERK_WEBHOOK_SECRET` and `CLERK_AUTHORIZED_PARTIES` set, and `CORS_ORIGINS` limited to your frontend origin.
- Run one Uvicorn worker per container and scale with more containers. Rate limiting and the ingestion queue are in-process, so move rate limiting to Redis and ingestion to a job queue before running many replicas.
- Health checks: `GET /health` (liveness) and `GET /health/ready` (checks MongoDB).
- If your reverse proxy buffers responses, disable buffering for `/api/v1/courses/*/chat/stream` so answers stream.
- **Content Security Policy:** the frontend container sends a CSP built from `frontend/nginx.conf.template`. Set `CSP_CLERK_ORIGIN` to your Clerk Frontend API origin (production instances use `https://clerk.<your-domain>`; the default `https://*.clerk.accounts.dev` covers development keys). If the API is on a different origin rather than proxied under `/api`, set `CSP_API_ORIGIN` to it (e.g. `https://api.example.com`). A blank page or a sign-in widget that never loads usually means one of these is wrong; the browser console names the blocked URL.
- Terminate TLS in front of the container and send `Strict-Transport-Security` there.

## Production hardening already in place

- Every route checks ownership: only a course's lecturers (or an admin) can upload, edit, delete, see analytics or the review inbox. Students must be enrolled to use AI features.
- Uploads are validated by PDF signature and size, filenames are sanitized, and each file gets a unique storage ID.
- User search input is regex-escaped, IDs are validated (400 instead of 500), and request bodies have length limits.
- Per-user rate limits on chat, study tools and uploads (`429` with `Retry-After`).
- Blocking SDK calls (Pinecone, Cloudinary, Hugging Face, PDF parsing) run off the event loop; Groq uses its async client; transient failures retry and surface as `503` with a friendly message.
- Prompts mark retrieved text as untrusted to resist prompt injection, and the assistant is told to point to pages rather than write full assignment solutions.
- Structured logging with a request ID that is returned in every response and error body; security headers, including a Content Security Policy, on every response.
- Accessibility: dialogs trap focus and are labelled for screen readers, a "Skip to content" link, per-page document titles, and reduced motion when the OS asks for it.

## Troubleshooting

| Symptom | Likely cause |
|---|---|
| A material shows **Not searchable: No selectable text found** | It's a scanned PDF. Run OCR on it (e.g. "Recognize text" in Acrobat) and re-upload. |
| Materials stay **Queued** or **Indexing** | Hugging Face is loading the model, or the server restarted. Indexing retries automatically and resumes on startup; use **Re-index** if a material shows as failed. |
| The assistant says it can't find anything you know is in the slides | Lower `RAG_SIMILARITY_THRESHOLD` slightly, check the material shows as indexed, and check the Pinecone index is 384-dimensional with cosine metric. |
| Answers appear all at once instead of streaming | A proxy is buffering the response. Turn buffering off for the stream endpoint (the included `frontend/nginx.conf` already does). |
| Every request returns 401 | The frontend and backend use keys from different Clerk instances, or `CLERK_AUTHORIZED_PARTIES` doesn't include the frontend origin. |
| The PDF side panel is blank | Materials uploaded before this version were stored without a `.pdf` extension, so the browser downloads them instead of displaying them. Use the open-in-new-tab button, or re-upload the file. |
| A log line says index creation failed for `courses` | Duplicate course codes already exist. Rename them, then restart. |

## Project structure

```
backend/app/
  main.py            app factory, middleware, startup tasks
  config.py          settings from .env
  core/              logging, error handlers, middleware, rate limiting
  models/            Pydantic request/response schemas
  routers/           auth, courses, materials, chat, assignments, community (inbox/FAQ/announcements/notifications), study, admin, health
  services/          rag, ingestion, chunking, llm, embeddings, pinecone, cloudinary, pdf, faq, study, notifications/audit
backend/tests/       pytest suite (offline)

frontend/src/
  api/               typed API client (+ SSE streaming)
  components/        ui primitives, layout shell, chat, course, teach, source viewer
  pages/             student pages, teach/ (lecturer), admin/
  hooks/ lib/ types/

memory.md            design decisions, data model, conventions, known limitations
docker-compose.yml   full stack: API on :8000, web on :8080
.github/workflows/   CI (lint, format, tests, build)
```
