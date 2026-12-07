# Eastern Tides — Campus Q&A Assistant

Course materials in one place, with a study assistant that answers **only** from what the lecturer uploaded and cites the exact page for every claim.

## What it does

**Students**
- Browse the course catalogue and enroll.
- **Ask** a course anything. Answers stream in live, cite numbered sources (`[1]`, `[2]`), and clicking a citation opens the PDF at that page in a side panel. Follow-up questions understand the conversation; past conversations are saved per course. Answers can be focused on a single material.
- **Assignment help**: paste a question and get a ranked reading list of relevant pages, not a written answer.
- **Study guides**: an overview, key points with page references, and key-term flashcards for any material.
- **Practice quizzes**: multiple-choice questions from a material (optionally a page range). Answers are graded on the server and only revealed after submission, with explanations and the page to revisit.
- Course FAQ, announcements, a notifications bell, progress on the dashboard, and a one-click export of all their data.

**Lecturers**
- Drag-and-drop multi-file upload. Week, type and title are guessed from file names. Indexing status updates live, and failed files can be retried.
- **Review inbox** (the knowledge-gap loop): questions the assistant couldn't answer, and answers students rated unhelpful (with their comments), are grouped by question. One reply notifies every student who asked, and can be published as a **verified FAQ** that the assistant then treats as authoritative for similar future questions.
- Announcements (notify enrolled students), FAQ management, co-lecturers/TAs, roster with CSV export, archive/delete.
- **Insights**: questions per day, answer rate, helpfulness, most-asked questions, and most-cited materials.

**Admins**
- Platform stats, people search, role changes (student/lecturer/admin), suspension, and an audit log of sensitive actions.
- Bootstrap the first admin with `ADMIN_EMAILS` in `backend/.env`.

## Tech stack

| Layer | Choice |
|-------|--------|
| Frontend | React 19 + Vite + TypeScript + Tailwind CSS 4 + TanStack Query |
| Backend | FastAPI (Python 3.11+) |
| Auth | Clerk (JWT verified against JWKS; Svix-signed webhooks) |
| Database | MongoDB (Motor async driver) |
| File storage | Cloudinary |
| Vector DB | Pinecone (one namespace per course) |
| LLM | Groq — `llama-3.3-70b-versatile` for answers, `llama-3.1-8b-instant` for follow-up rewriting |
| Embeddings | Hugging Face Inference API (`all-MiniLM-L6-v2`, 384-d) |

## Getting started

### Prerequisites

- Node.js 20+ and Python 3.11+
- MongoDB (local or Atlas)
- Accounts for Clerk, Cloudinary, Pinecone, Groq and Hugging Face
- A Pinecone index with **dimension 384** and **cosine** metric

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

## Quality checks

```bash
# backend
cd backend && ruff check app tests && ruff format --check app tests && pytest -q

# frontend
cd frontend && npm run lint && npm run build
```

The backend tests use an in-memory MongoDB and stubbed AI/storage services, so they run offline. They cover authorization rules (course ownership, enrollment gating, admin-only routes), upload validation, the chat → review inbox → FAQ loop, SSE streaming, rate limiting, and quiz grading. GitHub Actions runs all of the above on every push and pull request (`.github/workflows/ci.yml`).

## Deploying

`docker compose up --build` runs the backend on `:8000` and the frontend (nginx) on `:8080`, with nginx proxying `/api` to the backend. Set `VITE_CLERK_PUBLISHABLE_KEY` in your shell first.

For production:
- `APP_ENV=production`, `LOG_JSON=true`, `CLERK_WEBHOOK_SECRET` and `CLERK_AUTHORIZED_PARTIES` set, and `CORS_ORIGINS` limited to your frontend origin.
- Run one Uvicorn worker per container and scale with more containers. Rate limiting and the ingestion queue are in-process, so move rate limiting to Redis and ingestion to a job queue before running many replicas.
- Health checks: `GET /health` (liveness) and `GET /health/ready` (checks MongoDB).
- If your reverse proxy buffers responses, disable buffering for `/api/v1/courses/*/chat/stream` so answers stream.

## Production hardening already in place

- Every route checks ownership: only a course's lecturers (or an admin) can upload, edit, delete, see analytics or the review inbox. Students must be enrolled to use AI features.
- Uploads are validated by PDF signature and size, filenames are sanitized, and each file gets a unique storage ID.
- User search input is regex-escaped, IDs are validated (400 instead of 500), and request bodies have length limits.
- Per-user rate limits on chat, study tools and uploads (`429` with `Retry-After`).
- Blocking SDK calls (Pinecone, Cloudinary, Hugging Face, PDF parsing) run off the event loop; Groq uses its async client; transient failures retry and surface as `503` with a friendly message.
- Prompts mark retrieved text as untrusted to resist prompt injection, and the assistant is told to point to pages rather than write full assignment solutions.
- Structured logging with a request ID that is returned in every response and error body; security headers on every response.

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
```
