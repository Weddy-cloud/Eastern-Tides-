# Eastern Tides — Campus Q&A Assistant

A student-focused platform where course materials live in one place, with a built-in AI mini-bot that points students to the exact part of the lecture materials that answers their question.

## Tech Stack

| Layer | Choice |
|-------|--------|
| Frontend | React + Vite + TypeScript + Tailwind CSS |
| Backend | FastAPI (Python) |
| Auth | Clerk |
| Database | MongoDB (Motor async driver) |
| File Storage | Cloudinary |
| Vector DB | Pinecone |
| AI / LLM | Groq (llama-3.3-70b-versatile) |
| Embeddings | Hugging Face Inference API (all-MiniLM-L6-v2) |

## Getting Started

### Prerequisites

- Node.js 18+
- Python 3.11+
- MongoDB instance (local or Atlas)
- Clerk, Cloudinary, Pinecone, Groq, and Hugging Face accounts

### Backend

```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
# Fill in your environment variables
uvicorn app.main:app --reload
```

### Frontend

```bash
cd frontend
npm install
cp .env.example .env
# Fill in your environment variables
npm run dev
```

Open [http://localhost:5173](http://localhost:5173).

## Project Structure

```
Eastern-Tides/
├── backend/
│   ├── app/
│   │   ├── main.py           # FastAPI app entry point
│   │   ├── config.py         # Settings from .env
│   │   ├── database.py       # MongoDB connection
│   │   ├── dependencies.py   # Auth & DB dependencies
│   │   ├── models/           # Pydantic schemas
│   │   ├── routers/          # API endpoints
│   │   ├── services/         # Business logic
│   │   └── utils/            # Helpers
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── api/              # API client layer
│   │   ├── components/       # React components
│   │   ├── pages/            # Page components
│   │   ├── hooks/            # Custom hooks
│   │   ├── types/            # TypeScript types
│   │   └── lib/              # Utilities
│   └── package.json
└── README.md
```
