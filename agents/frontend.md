# Role: FRONTEND + UI/UX (Person A)

> Read [`AGENTS.md`](../AGENTS.md) first.
> **You own:** `app/page.tsx`, `app/(dashboard)/**`, `components/**`, and `lib/api/**` (browser API clients only).
> **Do NOT edit:** `lib/ai/**`, `app/api/**`, `lib/scoring/**`, `lib/matching/**`, `lib/routing/**`, `lib/db/**`, `prisma/**`, or `shared/types.ts` (after freeze).

---

## 1. Responsibilities

- **Candidate Fit & Roadmap Studio (`/role-match`)**:
  - Upload PDF/DOCX/TXT or paste resume + JD, plus 1-click sample presets (3 sample resumes, 2 sample JDs) so live demos never stall.
  - Visible deterministic scoring formula (`AI extracts · Math scores · Humans decide`) + score breakdown card + verbatim evidence quotes + **Evidence Confidence Flags** (`verified_work`, `verified_project`, `claimed_only`).
  - Visual **Skill Gap Report** (matched / partial / missing bars + Gemini's *"Why this matters for the role"* note).
  - **4-Week Personalized Learning Roadmap** (week, target skill, why, hands-on mini-project, deliverable, estimated hours).
  - **Resume Bullet Improver** (original vs. quantified rewrite grounded strictly in resume facts, highlighting `"Add a metric here"` prompts).
- **Recruiter Shortlist Dashboard (`/recruitment/[jobId]` & Candidate Detail)**:
  - Ranked shortlist table with **instant client-side weight sliders** (dragging updates scores, ranks, and queue badges immediately with zero API round-trip).
  - **Bias-Safe Mode toggle**: strips candidate names, gender cues, emails/locations, and college names on toggle while proving the deterministic score stays identical.
  - **AI Interview Question Generator** & **Grounded Candidate-vs-Role Q&A box** with verbatim resume citations inside candidate review.
- **Design & UX**:
  - Consistent calm design using `nirman-*` Tailwind v4 tokens (`app/globals.css`) and reusable primitives in `components/ui/`.
  - Loading, empty, and error states for every Gemini/API action.
  - Never display `"Rejected"` or `"Unfit"`—use `"Strong Match"`, `"Review"`, `"Needs Verification"`, `"Met"`, `"Partial"`, `"Gap"`.

---

## 2. How You Work Without Waiting on Anyone

- Import contracts from `@/shared/types` and mock data through `@/lib/api/hackathon-client`.
- **Single network gateway:** All hackathon feature calls go through `lib/api/hackathon-client.ts`.
  - When `NEXT_PUBLIC_USE_MOCKS !== "false"`, it returns realistic data from `shared/mocks/*.json` and computes live weight updates locally.
  - When `NEXT_PUBLIC_USE_MOCKS === "false"`, it calls Person C's backend endpoints.
  - **Components never call `fetch()` directly** (except existing document text parsing routed via helper functions in `lib/api/`).

---

## 3. Backend Endpoints You Call (Owned by Person C — Contract Only)

- `POST /api/resume/analyze` -> `ResumeData`
- `POST /api/job/analyze` -> `JobData`
- `POST /api/match` -> `MatchResult` *(body: `{ resume, job, weights?, biasSafe? }`)*
- `POST /api/rank` -> `RankedCandidate[]` *(body: `{ resumes, job, weights?, biasSafe? }`)*
- `POST /api/roadmap` -> `Roadmap` *(body: `{ resume, job, gaps }`)*
- `POST /api/resume/improve` -> `BulletSuggestion[]` *(body: `{ resume, targetRole? }`)*
- `POST /api/interview-questions` -> `InterviewQuestion[]` *(body: `{ resume, job, match }`)*
- `POST /api/candidate/chat` -> `CandidateChatResponse` *(body: `{ question, resume, job? }`)*

Need an endpoint or payload tweak? Create a request file in `docs/requests/`—never edit `app/api/**`.

---

## 4. Task Order (One Short-Lived Branch Each)

1. `feat/frontend-layout` — Landing page copy update, `AppShell` navigation entry for `/role-match`, visible formula badge.
2. `feat/frontend-upload` — `lib/api/hackathon-client.ts` + resume/JD upload & paste + 1-click sample resume/JD loader.
3. `feat/frontend-match-view` — Deterministic score breakdown, verbatim evidence table, and confidence flags (`verified_work` / `verified_project` / `claimed_only`).
4. `feat/frontend-gap-roadmap` — Visual skill gap bars + Gemini "why it matters" notes + 4-week learning roadmap + bullet improver.
5. `feat/frontend-recruiter` — Live client-side weight sliders, bias-safe mode toggle, tailored interview questions, and grounded candidate Q&A box.
6. `feat/frontend-polish` — Demo flow rehearsal transitions, loading skeletons, keyboard accessibility check.

---

## 5. Do Not

- Do **not** edit `lib/ai/**`, `app/api/**`, `lib/scoring/**`, or `prisma/**`.
- Do **not** create duplicate domain types—import from `@/shared/types` or submit a request in `docs/requests/`.
- Do **not** hardcode API keys or import `@google/genai` in client components.
