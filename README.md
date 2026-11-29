[Uploading readMuuu.md…]()
# Campus Q&A Assistant

A student-focused website where course materials live in one place, with a built-in AI mini-bot that points students to the exact part of the lecture materials that answers their question.

> **Status:** Planning / early development
> **Stack:** Next.js + TypeScript

---

## 1. The Idea

Students waste a lot of time hunting through slides, PDFs, and past questions to find the one page that helps them with an assignment. This project fixes that with two things:

1. **A course materials library**: one website where lecturers' slides, past questions, and other materials are organised by course.
2. **A mini-bot that answers using those materials**: the student asks a question (or uploads an assignment question), and the bot replies with *where to look*, not just a generic answer.

### Example

> **Student uploads:** *"Explain the difference between a stack and a queue, with examples."*
>
> **Bot replies:** *"Refer to **Lecture Note 1, page 33** for the definition of a stack, and **Lecture Note 2, pages 5-7** for queues and examples."*

The bot's job is to guide students **back to the lecturer's own materials**, so they learn from what they will actually be tested on.

---

## 2. Purpose and Scope

This is an **educational tool**. It helps students learn from their course materials.

**In scope**
- Browsing and downloading course materials (slides, past questions, notes)
- Asking the bot course-related questions
- Uploading an assignment question and getting pointed to the relevant material
- Answers grounded only in materials uploaded for that course

**Out of scope (for now)**
- Fees, registration, or administrative helpdesk questions
- Doing assignments for students. The bot guides; it does not hand over finished answers.
- General internet Q&A unrelated to course content

---

## 3. Core Features

### For students
- **Course library:** browse by department, level, semester, and course
- **Search and filter:** find materials by course, type (slides / past questions / notes), and keyword
- **Preview and download:** open PDFs and slides in the browser or download them
- **Mini-bot:** a chat widget available on every course page
- **Assignment upload:** paste or upload a question and get source references
- **Cited answers:** every bot answer shows which file and page(s) it came from, with a link that opens the file at that page

### For lecturers / admins
- **Upload materials:** add slides, notes, and past questions per course
- **Organise content:** name, tag, and version materials (e.g. "Lecture Note 1")
- **Manage courses:** create, edit, and archive courses
- **Control what the bot can use:** only approved uploaded materials are used as the bot's knowledge

---

## 4. How the Bot Works

The bot only answers from the materials uploaded for the course. The approach is commonly called **Retrieval-Augmented Generation (RAG)**:

1. **Ingest:** when a lecturer uploads a file, the system extracts its text *page by page* and splits it into small chunks. Each chunk remembers its **file name and page number**.
2. **Index:** each chunk is converted into an embedding (a numeric representation of its meaning) and stored in a searchable index.
3. **Retrieve:** when a student asks a question, the system finds the most relevant chunks from that course's materials.
4. **Respond:** the AI uses only those retrieved chunks to write a short answer and **cite the source file and page numbers**.
5. **Fallback:** if nothing relevant is found, the bot says so honestly instead of guessing, and suggests asking the lecturer.

### Bot behaviour rules
- Always cite the source (material name + page number).
- Never invent page numbers or materials.
- Prefer pointing to the material over writing out full solutions to assignments.
- Stay within the selected course's materials.
- Say "I couldn't find this in the course materials" when that's the truth.

---

## 5. Tech Stack

| Layer | Choice |
|---|---|
| Framework | **Next.js** (App Router) |
| Language | **TypeScript** (strict mode) |
| Styling | Tailwind CSS (recommended) |
| API layer | Next.js Route Handlers / Server Actions |
| Database | To be decided by the engineer (e.g. PostgreSQL) |
| File storage | To be decided (e.g. S3-compatible storage or Supabase Storage) |
| Vector search | To be decided (e.g. pgvector) |
| AI model | LLM API for answering + an embeddings model for search |
| Auth | To be decided (e.g. NextAuth / Auth.js) |
| Hosting | Vercel (recommended for Next.js) |

> Items marked "to be decided" are open for the engineering lead to choose. The product requirements above matter more than the specific tool.

---

## 6. Suggested Project Structure

```
campus-qa-assistant/
├── src/
│   ├── app/                  # Next.js App Router pages and layouts
│   │   ├── (public)/         # Landing, login
│   │   ├── courses/          # Course list and course pages
│   │   ├── admin/            # Lecturer/admin dashboard
│   │   └── api/              # Route handlers (chat, upload, search)
│   ├── components/           # Reusable UI (ChatWidget, MaterialCard, etc.)
│   ├── lib/
│   │   ├── ai/               # Prompting, retrieval, citation logic
│   │   ├── ingest/           # PDF/slide text extraction and chunking
│   │   ├── db/               # Database client and queries
│   │   └── storage/          # File upload/download helpers
│   ├── types/                # Shared TypeScript types
│   └── styles/
├── public/
├── .env.example
├── package.json
├── tsconfig.json
└── README.md
```

---

## 7. Main Pages

| Page | Who | Purpose |
|---|---|---|
| `/` | Everyone | Landing page explaining the platform |
| `/login`, `/register` | Everyone | Authentication |
| `/courses` | Students | Browse all courses |
| `/courses/[courseId]` | Students | Course materials and the mini-bot |
| `/courses/[courseId]/ask` | Students | Upload an assignment question and get references |
| `/admin` | Lecturers | Dashboard |
| `/admin/courses/[courseId]/upload` | Lecturers | Upload and manage materials |

---

## 8. Data Model (Draft)

- **User:** id, name, email, role (`student` | `lecturer` | `admin`)
- **Course:** id, code, title, department, level, semester
- **Material:** id, courseId, title, type (`slides` | `past_question` | `notes` | `other`), fileUrl, uploadedBy, createdAt
- **MaterialChunk:** id, materialId, pageNumber, text, embedding
- **ChatMessage:** id, userId, courseId, question, answer, sources (material + pages), createdAt

---

## 9. Roadmap

### Phase 1: Foundation
- [ ] Set up Next.js + TypeScript project
- [ ] Authentication and roles
- [ ] Course and material models
- [ ] Lecturer upload flow
- [ ] Student course browsing and downloads

### Phase 2: The Mini-Bot
- [ ] PDF text extraction (page by page)
- [ ] Chunking and embeddings
- [ ] Retrieval with source citations
- [ ] Chat widget on course pages
- [ ] "I couldn't find this" fallback

### Phase 3: Assignment Helper
- [ ] Upload or paste an assignment question
- [ ] Return a list of relevant materials and pages
- [ ] Clickable references that open the file at the right page

### Phase 4: Polish
- [ ] Mobile-friendly design (most students use phones)
- [ ] Low-bandwidth friendly pages and downloads
- [ ] Feedback button on bot answers ("Was this helpful?")
- [ ] Usage analytics for lecturers (most-asked topics)

---

## 10. Design Principles

- **Student-first:** fast, simple, works well on a phone and slow connections.
- **Trustworthy answers:** no source, no claim.
- **Lecturer-controlled:** the bot only knows what lecturers upload.
- **Learning over shortcuts:** guide students to the material, not around it.
- **Accessible:** readable fonts, good contrast, keyboard navigation.

---

## 11. Getting Started

```bash
# 1. Clone the repository
git clone <repository-url>
cd campus-qa-assistant

# 2. Install dependencies
npm install

# 3. Set up environment variables
cp .env.example .env.local
# fill in database, storage, and AI API keys

# 4. Run the development server
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Environment variables (draft)

```
DATABASE_URL=
STORAGE_BUCKET=
AI_API_KEY=
NEXTAUTH_SECRET=
NEXTAUTH_URL=http://localhost:3000
```

---

## 12. Contributing and Workflow

- Do not push directly to `main`. Create a branch for each feature (e.g. `feature/material-upload`).
- Open a Pull Request and have the other person review it before merging.
- Write TypeScript with strict types and avoid `any`.
- Never commit secrets. Keep them in `.env.local`, which is git-ignored.
- Use clear commit messages (e.g. `feat: add course upload page`).

---

## 13. Team

| Role | Name |
|---|---|
| Project owner / product | _add name_ |
| Software engineer | _add name / GitHub username_ |

---

## 14. License

_To be decided._
