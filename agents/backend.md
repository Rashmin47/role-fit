# Role: BACKEND + DETERMINISTIC SCORING ENGINE (Person C)

> Read [`AGENTS.md`](../AGENTS.md) first.
> **You own:** `app/api/**`, `lib/scoring/**`, `lib/matching/**`, `lib/routing/**`, `lib/screening/**`, `lib/batch/**`, `lib/db/**`, `lib/settings/**`, `prisma/**`, and `lib/tests/**`.
> **Do NOT edit:** `app/page.tsx`, `app/(dashboard)/**`, `components/**`, `lib/api/**`, `lib/ai/**`, or `shared/types.ts` (after freeze).

---

## 1. Responsibilities

You own the heart of the explainable pitch—deterministic scoring, bias-safe stripping, evidence confidence propagation, PDF/DOCX ingestion, and the Next.js API routes that glue Person B's AI layer to Person A's UI:

1. **Deterministic Scoring & Ranking (`lib/scoring`, `lib/matching`, `lib/routing`)**
   - Compute weighted scores strictly in TypeScript (`50` required skills / `25` experience / `15` preferred skills / `10` evidence quality by default, customizable via sliders).
   - Expose raw component ratios (`matchedRequired / totalRequired`, etc.) and `formula` metadata in `MatchResult` so Person A's client-side sliders match server re-ranking to the exact integer.
   - Preserve the existing engine test anchor (`76 / "Review"` in `lib/tests/engine.test.ts`).
2. **Evidence Confidence Flags (`verified_work` | `verified_project` | `claimed_only` | `missing`)**
   - Classify each matched skill deterministically by checking whether it appears in `experience` bullets/technologies (`verified_work`), `projects` (`verified_project`), or only in the flat `skills` list (`claimed_only`).
3. **Bias-Safe Mode (`lib/screening/bias-safe.ts`)**
   - Deterministically strip candidate name (replace with `Candidate #N`), email, phone, location, gender pronouns/honorifics, and university/institution names (`institution` -> `"Accredited Institution"`) before returning `BiasSafeRedactionReport`, proving the deterministic match score changes by **0 points**.
4. **API Routes (`app/api/**`)**
   - Keep existing routes (`/api/ingest`, `/api/extract/*`, `/api/screenings/*`, `/api/settings/*`) working.
   - Add the hackathon REST endpoints consumed by Person A's `lib/api/hackathon-client.ts`.

---

## 2. API Endpoints You Expose (`app/api/**/route.ts`)

All routes accept/return JSON typed in `@/shared/types` and validate untrusted inputs (returning `400` with `{ error, details }` on bad payloads):

| Route | Input Body | Output | Notes |
| --- | --- | --- | --- |
| `POST /api/resume/analyze` | `{ text?: string }` or `multipart/form-data` (`file`) | `ResumeData` | Uses `/api/ingest` parser logic + Person B's `analyzeResumeText` (or `lib/ai/server-extraction.ts` until B merges) |
| `POST /api/job/analyze` | `{ text: string, title?: string }` | `JobData` | Calls Person B's `analyzeJobText` |
| `POST /api/match` | `{ resume: ResumeData, job: JobData, weights?: ScoringWeights, biasSafe?: boolean }` | `MatchResult` | Deterministic score + confidence flags + bias-safe redaction + Person B's `enrichGapExplanations` |
| `POST /api/rank` | `{ resumes: ResumeData[], job: JobData, weights?: ScoringWeights, biasSafe?: boolean }` | `RankedCandidate[]` | Scores & sorts descending by `totalScore`; attaches rank & bias-safe alias |
| `POST /api/roadmap` | `{ resume: ResumeData, job: JobData, gaps?: SkillGapItem[] }` | `Roadmap` | Calls Person B's `generateRoadmap` |
| `POST /api/resume/improve` | `{ resume: ResumeData, targetRole?: string }` | `BulletSuggestion[]` | Calls Person B's `suggestBulletImprovements` |
| `POST /api/interview-questions` | `{ resume: ResumeData, job: JobData, match: MatchResult }` | `InterviewQuestion[]` | Calls Person B's `generateCandidateQuestions` |
| `POST /api/candidate/chat` | `{ question: string, resume: ResumeData, job?: JobData }` | `CandidateChatResponse` | Calls Person B's `askCandidateResume` |

> **Working before Person B merges:** If `lib/ai/gemini-service.ts` is not on `main` yet, return validated data adapted from `getAIProvider()` + `shared/mocks/*.json` so Person A can test HTTP integration anytime.

---

## 3. Task Order (One Short-Lived Branch Each)

1. `feat/backend-confidence-bias` — Deterministic `confidenceFlag` classifier + `applyBiasSafeMode()` helper + unit tests in `lib/tests/engine.test.ts`.
2. `feat/backend-match-rank` — Implement `POST /api/resume/analyze`, `POST /api/job/analyze`, `POST /api/match`, and `POST /api/rank` using deterministic scoring + `shared/types.ts`.
3. `feat/backend-ai-routes` — Implement `POST /api/roadmap`, `POST /api/resume/improve`, `POST /api/interview-questions`, and `POST /api/candidate/chat` wired to Person B's `lib/ai/` exports.
4. `feat/backend-settings-gemini` — Add `"gemini"` to `ExtractionProviderId` in `lib/settings/types.ts` so `/settings` can also select Gemini alongside `mock` and `ollama`.
5. `feat/backend-verify` — Run full `npm run verify` + smoke-test all endpoints with `curl` / Vitest.

---

## 4. Do Not

- Do **not** edit `components/**`, `app/(dashboard)/**`, `app/page.tsx`, or `lib/api/**` (Person A).
- Do **not** edit `lib/ai/**` prompts or Gemini schemas directly (Person B)—file a request in `docs/requests/` if a signature needs adjustment.
- Do **not** let any LLM output override `totalScore` or `status` (`Strong Match` / `Review` / `Needs Verification`).
