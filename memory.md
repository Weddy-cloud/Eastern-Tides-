# Eastern Tides — Project Memory

Working memory for anyone picking up this codebase, human or AI. It records **why** things are the way they are, what is unfinished, and the traps already found. The README covers setup and features. Update this file when you make a decision that someone later would otherwise have to rediscover.

_Last updated: 2026-12-09 (admin CMS at /cms)_

---

## 1. Current state

| Area | Status |
|---|---|
| Backend API (44 endpoints) | Complete. Lint-clean (ruff), 53 offline tests pass. |
| Lecturer portal | `/lecturer` with its own shell; `GET /api/v1/lecturer/overview`. Roles managed in MongoDB, mirrored to Clerk. |
| Sample courses | `DNET 101` and `AWS 101` are seeded in the dev DB and owned by the test lecturer account: 17 materials, all `ready`, 113 chunks. Retrieval and full answers were verified live on 2026-12-07. |
| Frontend | Complete. Typecheck and lint clean, production build passes. |
| End-to-end against real services | **Not yet verified.** All AI, storage and auth services are stubbed in tests. The first live run should exercise upload → indexing → ask → review inbox → FAQ. |
| Admin CMS | `/cms` with its own shell (`AppShell variant="admin"`, sun-tinted). Pages: overview, people (+ detail), courses, materials (+ drafts), FAQs & announcements, AI conversations, community moderation, broadcast, audit log. API in `routers/admin.py`; tests in `tests/test_cms.py`. `/admin` redirects to `/cms`. |
| Community Q&A | `/community` (and `/lecturer/community`), per-course Discussions tabs. Router `routers/discussions.py`. Tested offline in `tests/test_community_content.py`. |
| Upload review | Uploads create a draft → LLM structures it → lecturer approves → material + sections published and indexed. Router `routers/content.py`, service `services/content_service.py`. **Not yet run against live Groq.** |
| Deployment | Dockerfiles, `docker-compose.yml` and GitHub Actions CI exist. No hosting target chosen yet. nginx sends a CSP (2026-12-08). |
| Frontend tests | Vitest unit tests for pure logic in `src/lib/__tests__/` (SSE parser, command ranking, activity calendar, theme). No component or end-to-end tests yet. |
| Git | Production overhaul committed (`c8a25e9`, `45ec44d`). Lecturer portal, roles and seed work is uncommitted on `development` (as of the date above). |

### History
- **Phase 1 + 2** (commit `123abc4`): first full-stack version with a course catalogue, uploads, a RAG chat widget, assignment helper and basic analytics.
- **991183e**: mobile navbar and assignment helper page.
- **Lecturer portal, role CLI, Clerk role mirror, seed courses** (2026-12-07, later the same day): see the decisions table rows marked "portal".
- **Production overhaul** (2026-12-07): security fixes, async service layer, streaming chat with page citations, review inbox → verified FAQ loop, study guides, quizzes, announcements, notifications, admin console, full UI redesign, tests, Docker and CI. See section 7 for the bugs this fixed.

---

## 2. Architecture at a glance

```
React SPA (Vite) ──HTTPS + Clerk JWT──▶ FastAPI ──▶ MongoDB  (system of record)
     │  SSE stream for chat answers        │──▶ Pinecone (vectors, one namespace per course)
     │                                     │──▶ Hugging Face (embeddings)
     │                                     │──▶ Groq (LLM)
     └── PDFs load directly from ◀─────────┴──▶ Cloudinary (PDF storage, public raw URLs)
```

- **Backend layering:** `routers/` handle HTTP and authorization only. `services/` hold the logic and all third-party calls. `core/` holds cross-cutting concerns (logging, errors, middleware, rate limits). `dependencies.py` holds authentication and course-permission helpers.
- **Frontend layering:** `api/` (typed calls), `hooks/`, `components/{ui,layout,chat,course,teach,sources}`, and `pages/` (with `teach/` and `admin/` subfolders). All server state goes through TanStack Query. Global providers are set up in `main.tsx`: error boundary, Clerk, Query, the auth token bridge, router, toasts, confirm dialogs and the source viewer.

---

## 3. Decisions and their reasons

| Decision | Why |
|---|---|
| **Students must be enrolled to use AI features** (chat, assignment help, study guides, quizzes). Staff always have access. | AI calls cost money and course analytics should reflect real students. Course pages and material downloads stay visible to every signed-in user. Enforced in `ensure_course_access` and mirrored in the UI. |
| **Course permissions:** owner lecturer, `co_lecturers`, or admin. Only the owner or an admin can delete a course. | Before this, any lecturer could act on any course. Logic lives in `can_manage_course` / `ensure_can_manage`. |
| **MongoDB `users.role` is the source of truth for roles** (portal). Change it with `python -m app.cli set-role`, the admin console, or a direct DB edit. All three go through, or are caught by, `services/role_service.py`. The first admin comes from `ADMIN_EMAILS`. | The product owner wants lecturers assigned at the DB level. Roles are read from Mongo on every request, so a DB edit takes effect immediately. Admins can't demote themselves, and the last admin can't be removed (enforced in `change_role`). |
| **Clerk `public_metadata.role` mirrors the DB role** (portal). `users.clerk_role_synced` stores the last role pushed. `get_current_user` schedules a background push when it differs from `role`, or when the token's `role` claim disagrees (at most once a minute per user). | Lets Clerk (dashboard, session-token claim) reflect roles without making Clerk authoritative. A Clerk-dashboard edit is reverted to the DB value. `CLERK_ROLE_SYNC=false` disables it. Tests stub `role_service.push_role_to_clerk` in an autouse fixture, so they never call Clerk. |
| **Admin CMS at `/cms` reuses per-item endpoints** (2026-12-09). `routers/admin.py` adds only cross-course listings (`/admin/courses`, `/materials`, `/drafts`, `/conversations`, `/faqs`, `/announcements`) and admin-only actions (create a course for a lecturer, transfer ownership, edit a profile, enroll/unenroll, broadcast, filterable audit log). Editing, archiving or deleting a course, re-indexing a material, editing an FAQ etc. call the existing endpoints, which admins already pass. Deep course work (uploads, students, insights) links to `/lecturer/courses/:id`. Community pages mount under `/cms/community` via `useCommunityBase`. CMS filters live in the URL (`hooks/useQueryParam.ts`) so the overview's "needs attention" links open pre-filtered views. | One set of permission checks per action instead of two. `/admin/audit-logs` now returns `{items,total,page,limit}`. Users can't be deleted from the CMS (Clerk owns identities); suspend instead. Broadcasts skip suspended accounts and only allow in-app links (paths starting with `/`). |
| **Separate lecturer portal at `/lecturer`** (portal). `AppShell variant="lecturer"` has its own nav and tinted sidebar. Old `/teach`, `/manage/...` and `/admin/courses/...` URLs redirect and keep their query string. Sign-in lands on `/home`, which sends staff to `/lecturer` and students to `/dashboard`. | The product owner wanted lecturers on a different route from the student learning area. `RoleGuard` renders immediately if the Clerk claim allows the route, and otherwise waits for `/auth/me`. It is UX only; the API enforces permissions. |
| **Seed content is original Markdown rendered to PDF with fpdf2** (portal), then uploaded and indexed through the same Cloudinary → ingestion path as real uploads. Materials are matched by `seed_key` for idempotency and are marked `notified: true`. | This exercises the real pipeline and avoids redistributing copyrighted PDFs. Tables are rendered as labelled rows ("**Cell**. Header: value; ..."), because grid tables with wrapped cells extract from PDFs as interleaved text, which ruins retrieval. |
| **MongoDB is the source of truth; Pinecone is a derived index.** | Chunks are stored in `material_chunks` with their Pinecone vector IDs, so we can re-index, delete by exact ID, and build study context without calling Pinecone. |
| **Uploads are reviewed before publishing** (2026-12-07). `POST /courses/{id}/drafts` stores the PDF in Cloudinary and a `material_drafts` doc; `process_draft` extracts pages, sends ~`CONTENT_BATCH_CHARS` batches to Groq (JSON mode) for sections, then an overview call (fast model). The lecturer edits and approves; only then are `materials` + `material_sections` written and the sections indexed. The draft's `_id` becomes the material's `_id`, so the Cloudinary file never moves. | The product owner wants lecturers to approve AI-structured content before students or the assistant see it. A batch the LLM fails on falls back to raw text plus a warning instead of failing the whole draft. |
| **`materials.content_source`**: `structured` materials are indexed from their approved sections (each chunk cites its section's `page_start`); `pdf` materials (seeds, legacy uploads) are indexed from PDF pages. Editing published content (`PUT /materials/{id}/content`) switches a material to `structured` and re-indexes it. | Approved content is what the assistant should know. The cost is coarser page citations (section start, not exact page). Seeds keep `pdf` so their exact-page citations survive. |
| **Seed sections are built from the Markdown** (`sections_from_markdown`), not the LLM. `## ` headings become sections, "Learning outcomes" becomes the objectives, and start pages are found by locating each heading in the rendered PDF. Re-running `seed` backfills sections for existing seed materials. | Deterministic and free, and lets seeded courses serve lessons from MongoDB. |
| **Community Q&A is separate from the review inbox and FAQs.** Collections: `questions`, `answers`, `votes` (unique per user+target), `question_views` (one view per user). Scores, `answer_count`, `staff_answer_count` and `accepted_answer_id` are denormalised on the question. Reputation (`users.reputation`): +5 question upvote, +10 answer upvote, -2 downvote, +15 accepted (not for self-answers). Not reversed when posts are deleted. | Stack Overflow-style peer help. Author IDs are never returned (only `is_mine`), so anonymous student questions stay anonymous. Moderators: admins, course staff for course questions, any lecturer for general ones. Authors can't delete questions that others have answered. Deleting a course unlinks its questions instead of deleting them. |
| **Delete vectors by ID, not by metadata filter.** | Pinecone serverless indexes don't support delete-by-filter. The filter path is kept only as a fallback for older materials that have no stored IDs. |
| **Material status machine:** `queued → processing → ready \| failed`. `is_indexed` is kept for compatibility. | The UI polls while any material is `queued` or `processing`. On startup the API re-queues anything stuck in those states (interrupted deploys). |
| **Cloudinary `public_id` = the material's ObjectId plus `.pdf`.** | Previously the filename was used, so same-named uploads overwrote each other. The `.pdf` suffix makes Cloudinary serve `application/pdf`, which lets the side-panel iframe render it. |
| **Numbered citations `[n]`**, where each number is one excerpt (material + page). | Lets the UI link every claim to an exact page. The legacy `sources` field (grouped by material) is still returned and is filtered to the materials actually cited. |
| **Follow-up questions are condensed** into a standalone query with the fast model (`LLM_FAST_MODEL`) before retrieval. | Retrieval on "what about the second one?" fails without context. History is per `session_id` (generated by the client) and the last `CHAT_HISTORY_TURNS` turns. |
| **Verified FAQs beat retrieval.** FAQ question embeddings are stored in Mongo and scanned linearly per course (cosine ≥ `FAQ_MATCH_THRESHOLD`, default 0.82). | Courses have hundreds of FAQs at most, so a second vector index wasn't worth it. A match is injected as `<lecturer_verified_answer>` and the answer is flagged `verified`. |
| **Review inbox = messages with `needs_review: true`**, set when the bot had no answer or a student downvoted. Grouped by `question_key` (normalized text). | Lecturers answer each distinct question once, and everyone who asked it is notified. |
| **Study activity is computed on read** in `/me/progress` from `chat_messages` and `quizzes` `created_at` over 84 days, bucketed by the client's `tz_offset` (minutes ahead of UTC, -840..840). Logic in `services/activity_service.py`. The streak survives until the end of the day after the last active day. "Worth revisiting" = materials whose **latest** submitted quiz scored < 70%. | No new collection or write path to keep in sync, and streaks follow the student's own midnight. Two indexed range scans per dashboard load; add a daily rollup if this gets slow. |
| **Quiz answers are stored server-side and stripped from responses until submission.** | Otherwise students could read the answers in the network tab. |
| **Study summaries are cached** in `material_summaries` (unique per material) and deleted when the material is re-indexed. | They're expensive to generate. Only generation counts against the study rate limit; cached reads are free. |
| **Chat streams over SSE via POST + `fetch`**, parsed by hand in `api/chat.ts`. | `EventSource` can't send a body or an Authorization header. The backend middleware is pure ASGI so it doesn't buffer the stream. nginx needs `proxy_buffering off`. |
| **Rate limiting and the ingestion queue run in-process.** | Simple and good enough for one container. **Run one Uvicorn worker per container.** Move to Redis and a job queue before scaling out. |
| **Prompts treat retrieved text as untrusted.** | Basic prompt-injection resistance. The bot also points to pages for assignment-style questions instead of writing full solutions. |
| **Clerk session tokens don't include email or name.** New users are filled in from the Clerk Backend API (`fetch_clerk_user`); the webhook keeps them in sync. | Without this, users provisioned on their first request had an empty email, which broke `ADMIN_EMAILS` and the admin search. |

---

## 4. Data model (MongoDB collections)

| Collection | Key fields | Notes |
|---|---|---|
| `users` | `clerk_id` (unique), `email`, `role`, `clerk_role_synced`, `enrolled_courses[ObjectId]`, `is_suspended`, `last_seen_at`, `student_id`, `department`, `level` | `last_seen_at` is written at most every 5 minutes. A blank `email` (accounts created before the Clerk profile fix) is backfilled from Clerk on that same cadence. |
| `courses` | `code` (unique, uppercased), `lecturer_id`, `co_lecturers[]`, `student_count`, `material_count`, `is_archived`, `seed_key?` | Counters are changed with conditional atomic updates so they can't go negative or double-count. |
| `materials` | `course_id`, `status`, `week`, `type`, `file_url`, `cloudinary_public_id`, `page_count`, `chunk_count`, `index_error`, `notified`, `seed_key?` | `notified` stops re-indexing from notifying students again. |
| `material_chunks` | `material_id`, `course_id`, `page_number`, `chunk_index`, `text`, `pinecone_vector_id` | |
| `chat_messages` | `user_id`, `course_id`, `session_id`, `question`, `question_key`, `answer`, `citations[]`, `sources[]`, `no_results`, `verified`, `faq_id`, `feedback`, `feedback_comment`, `needs_review`, `lecturer_reply`, `resolved_at` | |
| `material_drafts` | `course_id`, `status` (`processing → review → approving`, or `failed`), `progress{done,total}`, `warnings[]`, `content{summary, learning_objectives, sections[]}`, file fields | Deleted on approval or discard. `approving` is a claim so a double-click can't publish twice; reset to `review` on start-up. |
| `material_sections` | `material_id`, `course_id`, `order`, `title`, `summary`, `content` (Markdown), `key_points[]`, `key_terms[]`, `page_start`, `page_end` | What students read in the Lessons view. `materials` also gets `summary`, `learning_objectives`, `section_count`, `approved_by/at`. |
| `questions` / `answers` / `votes` / `question_views` | see the decisions table | Text index `questions_text` (title ×10, tags ×5, body ×1) for search and similar-question lookup, with a regex fallback. |
| `faqs` | `course_id`, `question`, `answer`, `embedding[384]`, `hit_count` | `embedding` is never returned by the API. |
| `announcements` | `course_id`, `title`, `body`, `pinned`, `author_name` | |
| `notifications` | `user_id`, `type`, `title`, `body`, `link`, `read` | **Expire after 90 days** via a TTL index on `created_at`. |
| `quizzes` | `user_id`, `material_id`, `questions[{question, options[4], answer_index, explanation, page}]`, `answers`, `score`, `submitted_at` | |
| `material_summaries` | `material_id` (unique), `overview`, `key_points`, `key_terms` | |
| `assignment_searches` | `user_id`, `course_id`, `query`, `source_count` | Analytics only. |
| `audit_logs` | `actor_id`, `actor_email`, `action`, `target_type`, `target_id`, `details` | |

Indexes and idempotent backfills live in `database.py` (`INDEXES`, `run_migrations`) and run on every startup. **Add new indexes there** rather than creating them by hand.

Pinecone vector IDs: `chunk_{material_id}_{page}_{chunk_index}`, namespace = `course_id`. Metadata includes up to 1,500 characters of chunk text.

---

## 5. Conventions

- **Dates:** the Motor client uses `tz_aware=True`; always write with `utcnow()` from `utils/helpers.py`. Use `as_utc()` when comparing values that might be naive (mongomock and old data).
- **IDs:** convert path IDs with `to_object_id()`, which returns 400 on bad input. Never call `ObjectId()` on user input directly.
- **Errors:** raise `HTTPException` with a message a user can read. Third-party failures raise `ExternalServiceError`, which becomes a friendly 503. Every error body is `{detail, code, request_id}`.
- **Search input:** always pass it through `safe_regex()` before using it in `$regex`.
- **Third-party SDK calls:** never call a blocking SDK in an async route. Wrap it with `asyncio.to_thread` in a service (see `pinecone_service`, `cloudinary_service`, `embedding_service`).
- **Auditing:** call `audit(db, actor, action, target_type, target_id, details)` for any destructive or permission-changing action.
- **Frontend errors:** show them with `errorMessage(err)` from `api/client.ts` plus `useToast()`. Use `useConfirm()` for destructive actions, never `window.confirm`.
- **Frontend tabs:** tab state lives in `?tab=` (`useTabParam` in `hooks/`), so notifications can deep-link into a tab.
- **Component files export only components** (oxlint `only-export-components`, needed for fast refresh). Hooks and their contexts live in `hooks/` (`useToast`, `useConfirm`, `useOpenSource`, `useTabParam`, `useCommunityBase`); helpers and constants in `lib/` (`urls`, `community`, `content`, `course`); button class names in `components/ui/buttonStyles.ts`.
- **Page titles:** call `useDocumentTitle("…")` in every page (pass `null` until data loads).
- **Keyboard shortcuts** are registered once in `components/command/CommandCenter.tsx`. Single-key shortcuts are ignored while typing or while any `[aria-modal="true"]` element is open. Open the palette from anywhere with `openCommandPalette()` from `lib/commands.ts` (a window event, so no provider is needed).
- **Dialogs:** use `Dialog`; it traps Tab, restores focus on close, and reads `onClose` through a ref. Before 2026-12-08 its effect depended on `onClose`, so an inline arrow re-ran it on every parent render and stole focus back to the first field.
- **Never set state inside an effect** to sync it with props. Re-mount with a `key` or use a lazy `useState` initializer instead (see `QuizBuilderDialog` and `ProfilePage`).

### Design system
- **Dark mode:** `:root[data-theme="dark"]` in `index.css` overrides the colour variables, so components need no `dark:` variants. **Never hard-code a hex colour in a component**; use a token. Semantic tokens added for this: `sun-ink` (text on `sun-soft`, e.g. citations), `on-accent` (text on solid `tide`/`sun`/`ok`/`bad` fills; white in light, near-black in dark because those fills become light), `sidebar`, `ok-inverse`/`bad-inverse` (icons on inverted toasts). `public/theme-init.js` sets the attribute before first paint; it's an external file so the CSP needn't allow inline scripts. Its storage key must match `THEME_STORAGE_KEY` in `lib/theme.ts`. Clerk can't read CSS variables, so `ThemedClerkProvider` passes hex palettes for each theme.
- Tokens are in `frontend/src/index.css` under `@theme`:
  - Surfaces and text: `paper`, `surface`, `ink`, `ink-2`, `muted`, `line`, `line-strong`
  - Primary: `tide` (#0e4d4a)
  - Highlight / citation accent: `sun` (#c9731f)
  - Status: `ok`, `warn`, `bad`
- **Fonts:** Newsreader (serif headings), IBM Plex Sans (body), IBM Plex Mono (course codes, numbers, eyebrow labels).
- **Style rules:** small radii (3–8px), 1px borders, almost no shadows, no gradients or colored icon tiles. Use `.eyebrow`, `.panel` and `.prose-answer`.
- **Chart colors:** answered `#008c82`, unanswered `#d4842c`. These passed the dataviz palette validator (lightness, chroma, colour-blind separation, contrast on white). The brand `tide` colour **fails** as a chart fill (too dark and too grey), so don't use it for data marks. Re-run the validator if you add series.

---

## 6. Known limitations and next steps

Roughly in priority order:

1. **Run the upload-review flow against live Groq** with a real lecture PDF. Check section quality, `CONTENT_MAX_TOKENS` (reasoning tokens count), and Groq rate limits on large PDFs (each batch is one call). Consider an OCR step for scanned PDFs.
1. **Do a first end-to-end run against real services** and confirm Groq JSON mode works for quizzes and summaries with the configured model.
2. **Before running more than one replica,** move rate limiting to Redis and ingestion to a queue (e.g. arq or Celery). The ingestion queue currently runs on FastAPI `BackgroundTasks` with a concurrency semaphore.
3. **Scanned PDFs** fail with "No selectable text found." Adding OCR (e.g. Tesseract or a cloud OCR step) is the obvious next feature.
4. **Cloudinary URLs are public.** Anyone with a link can download a material. Switch to authenticated or signed delivery if materials are sensitive.
5. **Notifications poll** every 60 seconds. Switch to SSE or WebSockets if load or latency matters.
6. **Verify the CSP against a production Clerk instance.** The policy (`frontend/nginx.conf.template`) was checked with nginx locally but not yet in a browser with live Clerk; `style-src` keeps `'unsafe-inline'` because Clerk injects styles. `upgrade-insecure-requests` is deliberately omitted (it breaks the plain-HTTP `localhost:8080` compose setup).
7. **Frontend tests cover pure logic only.** Next: Testing Library for the quiz flow and command palette, and Playwright for one signed-in happy path.
8. **Email notifications** (e.g. via Resend) for announcements and lecturer replies.
9. **Course codes:** older data may contain duplicate codes, in which case the unique index fails to build (logged at startup). Clean the duplicates and restart.
10. **Clerk tokens:** set `CLERK_AUTHORIZED_PARTIES` in production so tokens issued for other origins are rejected.

---

## 7. Traps already found

### External services (first live run, 2026-12-07)
- **Hugging Face Inference returned 402 (out of credits).** Embeddings now default to **Pinecone Inference** (`EMBEDDING_PROVIDER=pinecone`, `llama-text-embed-v2` at 384 dimensions, `passage`/`query` input types). Measured cosine: relevant 0.45–0.66, unrelated <0.15, paraphrased question 0.88, so `RAG_SIMILARITY_THRESHOLD=0.3` and `FAQ_MATCH_THRESHOLD=0.82` still fit. Permanent errors (401/402/403/404) are no longer retried.
- **Groq retired `llama-3.3-70b-versatile` and `llama-3.1-8b-instant` (404).** Defaults are now `openai/gpt-oss-120b` and `openai/gpt-oss-20b` with `reasoning_effort=low` (reasoning tokens count toward `max_tokens`; content arrives without reasoning). Check `client.models.list()` when Groq errors with `model_not_found`.
- **Cloudinary blocks public delivery of PDFs on new accounts (401 on `res.cloudinary.com`).** Ingestion downloads now use `signed_download_url()` (API host, signed, 10-minute expiry), which works regardless. Students' PDF viewer loads the public `file_url`; *Allow delivery of PDF and ZIP files* was enabled in the Cloudinary console on 2026-12-07. Moving the viewer to signed URLs would make materials private (limitation 4).
- **Pinecone:** the app needs a **standard dense** index (384, cosine); document-schema (integrated) indexes reject vector upserts with a 400. `beenz` was such an index (empty), so on 2026-12-07, with the owner's approval, it was deleted and recreated as dense 384/cosine (aws us-east-1). The Pinecone project is shared with other projects (`disal*`, `machine-learning`) and is at the starter limit of 5 serverless indexes. Don't touch the other projects' indexes.
- **gpt-oss cites as `【1】`.** `llm_service._normalize` maps the brackets to `[1]` per character (safe across streamed tokens); without it, citations aren't clickable and the sources list comes back empty.
- **Local venv is Python 3.14 on Intel macOS:** `onnxruntime` and `fastembed` have no wheels, so local embedding models aren't an option there (Docker uses 3.12).

- **nginx `add_header` inheritance:** a `location` that sets any `add_header` drops all server-level ones. The security headers are therefore repeated in each location in `frontend/nginx.conf`.
- **Name shadowing in routers:** the admin endpoint function is called `change_role`, so the service is imported as `apply_role_change`. Importing it under its own name made the endpoint call itself (caught by tests).
- **fpdf2:** `multi_cell` leaves the cursor at the right margin by default; always pass `new_x="LMARGIN", new_y="NEXT"`. Core fonts are Latin-1 only (`seed/pdf.py` maps smart quotes and arrows). A segment written with `write()` that starts with a word too long for the line is split mid-word, so `_write_segment` wraps first.
- **Vite 8 / Rolldown:** vendor chunks are configured with `build.rolldownOptions.output.codeSplitting.groups` (`manualChunks` is deprecated). The main entry chunk went from 517 KB to about 35 KB; Clerk is its own chunk of about 350 KB.

- **Clerk v6:** `afterSignOutUrl` belongs on `<ClerkProvider>`, not `<UserButton>` (the old code failed to compile).
- **FastAPI 0.165+:** `app.routes` holds `_IncludedRouter` objects without `.path`. List endpoints from `app.openapi()["paths"]` instead.
- **mongomock:** returns naive datetimes and handles most aggregation stages. Test setup runs coroutines on a throwaway event loop, which is safe because mongomock is synchronous underneath.
- **Tests and `.env`:** `tests/conftest.py` sets environment variables **before** importing the app because `Settings()` is created at import time. Real `.env` values would otherwise leak into tests.
- **Old frontend token race:** the auth token getter used to be registered in a `useEffect`, so the first queries went out without a token and got 401. `AuthTokenBridge` now registers it during render.
- **`VITE_API_URL=""`** means same-origin (nginx proxies `/api`), so the client uses `??`, not `||`.
- **Chunking:** PDF text often has no blank lines. The old paragraph-only splitter produced one giant chunk per page; the splitter now falls back to sentences and words.
- **Pip:** `pip install pinecone>=5.0.0` without quotes creates a file named `=5.0.0` (one was committed by accident and has been removed). Always quote version specifiers.

---

## 8. How to verify a change

```bash
cd backend && venv/bin/ruff check app tests && venv/bin/ruff format --check app tests && venv/bin/python -m pytest -q
cd frontend && npm run lint && npm test && npm run build
```

Seed content check: `python -m app.cli seed-pdfs /tmp/seed` renders every PDF without touching the DB; `tests/test_lecturer.py` asserts each one extracts cleanly.

When adding an endpoint, add a test in `backend/tests/test_api.py`. Use the `fake_ai` and `fake_storage` fixtures and the auth tokens `student-token`, `student2-token`, `lecturer-token`, `lecturer2-token` and `admin-token`. Always cover the "wrong user gets 403/404" case.
