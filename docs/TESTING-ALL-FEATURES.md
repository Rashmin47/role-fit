# Testing All Features with Real Data

## 1. Automated End-to-End Script (Fastest)

Run all 9 core features against real text (Job Extraction, Resume Extraction, Deterministic Scoring, Bias-Safe Blind Review, Gap Notes, 4-Week Roadmap, Project-to-Bullets, Interview Questions, Feedback Draft, and Cited Q&A):

```bash
# Offline deterministic mode
npm run test:features

# Live Google Gemini mode
AI_PROVIDER=gemini GEMINI_API_KEY=your-key npm run test:features
```

## 2. Live App Walkthrough (`npm run dev`)

1. **Configure AI Provider (`/settings`):**
   - Choose **Google Gemini (`gemini-2.5-flash`)** (requires `GEMINI_API_KEY` in `.env`), **Ollama**, or **Local rule-based extractor**.
   - Adjust scoring weights (must total `100`) and click **Save**.

2. **Candidate Side (`/career-intelligence` — Resume Fit & Learning Plan):**
   - Upload a real `.pdf`, `.docx`, `.txt`, or `.md` resume via **Upload file**, or paste your resume + a real job description (or click **Load sample**).
   - Click **Analyze fit & build roadmap**.
   - Inspect:
     - **Match Score Ring** + **Skill Match Bar** (`Matched` / `Partial` / `Missing`)
     - **Skill gaps & why it matters** tab
     - **4-week roadmap** tab (week-by-week skills, hours, practice projects)
     - **Project-to-bullets** tab (paste a hackathon/GitHub project and convert it to resume bullets with `"Add a metric here"` flags)

3. **Recruiter Side (`/recruitment/new` → `/recruitment/[jobId]` → Candidate Detail):**
   - Create a screening by pasting a job description and uploading 2–5 real `.pdf` / `.docx` resumes.
   - Open any candidate from the ranked shortlist:
     - Toggle **Blind review** in the header to mask names, personal details, and pronouns while keeping scores identical.
     - Use the **Hiring helper** card to test **Interview questions**, **Ask Q&A** (e.g., *"Does this candidate have PostgreSQL experience?"*), and **Feedback draft**.
     - Shortlist / Hold / Mark Not Recommended and save notes (persisted to SQLite via Prisma).
