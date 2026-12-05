# Role: AI LAYER — GEMINI (Person B)

> Read [`AGENTS.md`](../AGENTS.md) first.
> **You own:** `lib/ai/**` (and installing `@google/genai` in `package.json`).
> **Do NOT edit:** `app/page.tsx`, `app/(dashboard)/**`, `components/**`, `app/api/**`, `lib/scoring/**`, `lib/matching/**`, `lib/routing/**`, `lib/db/**`, `prisma/**`, or `shared/types.ts` (after freeze).

---

## 1. Responsibilities

You own every Gemini prompt, structured JSON schema, response validator, mock fallback, and in-memory cache inside `lib/ai/`:

1. **Structured Resume Extraction (`extractResumeWithGemini`)** -> `ResumeData` (and mapped `CandidateProfile`)
   - Extracts skills, tools, years of experience, education, work experience, projects, verbatim `evidenceQuote` lines from the resume, and `confidenceFlag` (`verified_work` | `verified_project` | `claimed_only`).
2. **Structured Job Description Extraction (`extractJobWithGemini`)** -> `JobData` (and mapped `StructuredJobRequirements`)
   - Splits requirements cleanly into `mustHave` and `niceToHave`, extracts `minimumYears`, `educationLevel`, and verbatim `sourceQuote`.
3. **Gap "Why This Matters" Notes (`enrichSkillGapsWithGemini`)** -> `SkillGapNote[]`
   - Generates a concise, role-specific 1–2 sentence explanation for each missing/partial skill.
4. **4-Week Personalized Learning Roadmap (`generateLearningRoadmap`)** -> `Roadmap`
   - Prioritizes missing skills into Weeks 1–4 with `skill`, `whyItMatters`, `miniProject`, `deliverable`, and `estimatedHours`.
5. **Fact-Grounded Resume Bullet Suggestions (`improveResumeBullets`)** -> `BulletSuggestion[]`
   - Rewrites weak bullets with stronger action/impact phrasing **strictly using facts already present in the resume**. Never invent percentages, revenue, or user counts—output a `metricPrompt` (e.g., `"Add a metric here: p95 latency or requests/sec"`) instead.
6. **Tailored Interview Questions (`generateInterviewQuestions`)** -> `InterviewQuestion[]`
   - Targets missing required skills and `claimed_only` unverified claims with concrete probing questions and expected signals.
7. **Grounded Candidate-vs-Role Q&A (`answerCandidateQuestion`)** -> `CandidateChatResponse`
   - Answers recruiter questions **only** from the extracted `ResumeData`, returning verbatim `citations` and setting `answerableFromResume: false` when the resume lacks evidence.

---

## 2. SDK & Reliability Rules (Critical)

- **Use the current Google Gen AI SDK:** `import { GoogleGenAI, Type } from "@google/genai"`.
  - **Never** use the deprecated `@google/generative-ai` package.
  - Default model: `process.env.GEMINI_MODEL ?? "gemini-2.5-flash"`.
  - Always pass `config: { responseMimeType: "application/json", responseSchema: ... }` so Gemini guarantees valid JSON matching `shared/types.ts`.
- **Mock Mode (`GEMINI_MOCK=true` or missing `GEMINI_API_KEY`):**
  - Every exported function must check `process.env.GEMINI_MOCK === "true" || !process.env.GEMINI_API_KEY` and return realistic, schema-valid data (using `lib/ai/mock-provider.ts` / `shared/mocks/*.json`) so tests and offline demos never crash.
- **In-Memory Response Cache (`lib/ai/cache.ts`):**
  - Hash `(operationName + normalizedInput)` with Node `crypto.createHash("sha256")` and cache resolved promises in a module `Map` so repeated clicks during the live hackathon demo return in `<5ms` and never hit rate limits.
- **Zero Scoring in Prompts:**
  - Never ask Gemini for a `0-100` match score or a hire/reject verdict. That belongs strictly to Person C's deterministic engine.

---

## 3. Clean Interface Exposed to Person C (`lib/ai/gemini-service.ts`)

Expose these typed async functions from `lib/ai/gemini-service.ts` (and wire `"gemini"` into `getAIProvider()` in `lib/ai/provider.ts`):

```ts
import type {
  ResumeData,
  JobData,
  SkillGapItem,
  Roadmap,
  BulletSuggestion,
  InterviewQuestion,
  MatchResult,
  CandidateChatResponse,
} from "@/shared/types";

export async function analyzeResumeText(rawText: string, fileName?: string): Promise<ResumeData>;
export async function analyzeJobText(rawText: string, titleHint?: string): Promise<JobData>;
export async function enrichGapExplanations(job: JobData, gaps: SkillGapItem[]): Promise<SkillGapItem[]>;
export async function generateRoadmap(resume: ResumeData, job: JobData, gaps: SkillGapItem[]): Promise<Roadmap>;
export async function suggestBulletImprovements(resume: ResumeData, targetRole?: string): Promise<BulletSuggestion[]>;
export async function generateCandidateQuestions(resume: ResumeData, job: JobData, match: MatchResult): Promise<InterviewQuestion[]>;
export async function askCandidateResume(question: string, resume: ResumeData, job?: JobData): Promise<CandidateChatResponse>;
```

---

## 4. Task Order (One Short-Lived Branch Each)

1. `feat/ai-gemini-client` — Install `@google/genai`, add `lib/ai/cache.ts`, `lib/ai/gemini-client.ts` (with `GEMINI_MOCK` switch), and register `"gemini"` in `lib/ai/provider.ts`.
2. `feat/ai-extract-schemas` — Implement `analyzeResumeText` and `analyzeJobText` with strict `Type.OBJECT` schemas, verbatim quote verification, and `confidenceFlag` classification.
3. `feat/ai-gap-roadmap` — Implement `enrichGapExplanations` and `generateRoadmap` (4-week structured plan).
4. `feat/ai-bullets-interview-chat` — Implement `suggestBulletImprovements` (zero hallucinated metrics), `generateCandidateQuestions`, and `askCandidateResume` (strictly cited).
5. `feat/ai-cache-warmup` — Test prompts against all 3 sample resumes + 2 sample JDs and verify zero schema validation errors.

---

## 5. Do Not

- Do **not** edit `app/api/**` (Person C wires your functions into Next.js API routes) or `components/**` / `app/(dashboard)/**` (Person A).
- Do **not** compute match percentages or hiring recommendations inside prompts.
- Do **not** read `GEMINI_API_KEY` in any file imported by browser code.
