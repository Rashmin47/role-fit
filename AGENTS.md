# AGENTS.md — Role Fit (3-Person Hackathon Edition)

> **Operating manual for all AI coding agents (Antigravity, Claude Code, Cursor, Copilot) and teammates.**
> Read this file **first** before touching any file, then read your assigned role file in [`agents/`](./agents/).
>
> Stack: **Next.js 16.4.2 (App Router)** · **React 19.3.1** · **TypeScript 5.9.3** · **Tailwind CSS 4.3.3** · **Prisma 7.10.1 (SQLite)** · **Google Gemini (`@google/genai`, `gemini-2.5-flash`)**

---

## 1. Core Product Pitch & Non-Negotiable Invariants

Role Fit is an **explainable career and recruitment intelligence platform**:

> **AI extracts and explains. Deterministic math scores. Humans decide.**

Break any of these invariants and you break the demo pitch:

1. **AI never computes a match score and never makes a hiring decision.**
   Gemini (or `mock`/`ollama` fallback) extracts unstructured text into schema-validated JSON and generates grounded coaching/interview artifacts. All matching, weighted scoring, and queue routing run in deterministic TypeScript (`lib/scoring`, `lib/matching`, `lib/routing`).
2. **Every matched requirement must carry verbatim evidence + confidence provenance.**
   Matches cite an exact resume/project/work-history quote and flag whether a skill is `verified_work`, `verified_project`, or `claimed_only`. Never invent citations or metrics.
3. **No automatic rejection.**
   Candidates are classified into `Strong Match`, `Review`, or `Needs Verification` (never `"Rejected"` or `"Unfit"`). Humans always make the final decision.
4. **Deterministic in, deterministic out.**
   Given the same extracted profile, job requirements, and weights, the score is 100% identical—including when **Bias-Safe Mode** strips names, gender cues, locations, and college names.
5. **Validated boundaries & Gemini JSON Schema mode.**
   Supported server-side providers are `gemini` (`gemini-2.5-flash` via `@google/genai` with `responseMimeType: "application/json"` and `responseSchema`), `ollama`, and `mock` (`GEMINI_MOCK=true` offline fallback). Never expose `GEMINI_API_KEY` to the browser.
6. **Scoring weights total 100 (or normalize cleanly on live client sliders).**
   Default weights: Required skills `50` + Experience `25` + Preferred skills `15` + Evidence quality `10` = `100`.
7. **Honest resume improvement & Q&A.**
   Resume bullet rewrites may only use facts already in the resume and must flag `"Add a metric here"` when numbers are missing. Candidate Q&A answers strictly from extracted resume data with citations.

---

## 2. 3-Person Parallel Ownership Map (Zero Merge Conflicts)

Each person (and their AI agent) owns strict directories in this Next.js repo. **Never edit files owned by another role.**

| Role | Playbook | Exclusive Write Ownership | Read-Only Dependencies |
| --- | --- | --- | --- |
| **Person A: Frontend + UI/UX** | [`agents/frontend.md`](./agents/frontend.md) | `app/page.tsx`, `app/(dashboard)/**`, `components/**`, `lib/api/**` | `shared/types.ts`, `shared/mocks/*.json` |
| **Person B: AI Layer (Gemini)** | [`agents/ai.md`](./agents/ai.md) | `lib/ai/**` | `shared/types.ts`, `shared/mocks/*.json`, `lib/normalization/**` |
| **Person C: Backend + Scoring Engine** | [`agents/backend.md`](./agents/backend.md) | `app/api/**`, `lib/scoring/**`, `lib/matching/**`, `lib/routing/**`, `lib/screening/**`, `lib/batch/**`, `lib/db/**`, `lib/settings/**`, `prisma/**`, `lib/tests/**` | `shared/types.ts`, `shared/mocks/*.json`, `lib/ai/**` |
| **Shared Contract (Frozen)** | [`shared/types.ts`](./shared/types.ts) | **Frozen after T+0:30.** Additive optional fields only (`field?: Type`), coordinated with teammates. Re-exports `lib/domain/types.ts`. | Imported by all 3 roles via `@/shared/types` |
| **Cross-Role Requests** | [`docs/requests/README.md`](./docs/requests/README.md) | Anyone may **create a new file** `docs/requests/<timestamp>-<from>-to-<to>-<slug>.md` | Never edit another role's code directly |

### How to start an agent session

Give your agent one opening prompt:
- **Person A:** `"You are Person A (Frontend + UI/UX). Read AGENTS.md and agents/frontend.md, then start the next task."`
- **Person B:** `"You are Person B (AI Layer — Gemini). Read AGENTS.md and agents/ai.md, then start the next task."`
- **Person C:** `"You are Person C (Backend + Scoring Engine). Read AGENTS.md and agents/backend.md, then start the next task."`

---

## 3. Mock-First Workflow & Integration Checkpoints

Nobody waits on anyone else during parallel build:

- **Frontend (`NEXT_PUBLIC_USE_MOCKS=true`)**: All new UI views call `lib/api/hackathon-client.ts` (never raw `fetch` inside components). When `NEXT_PUBLIC_USE_MOCKS !== "false"`, it serves validated fixtures from `shared/mocks/*.json` and runs pure client-side weight slider math. Flipping `NEXT_PUBLIC_USE_MOCKS=false` switches every call to Person C's `/api/*` endpoints.
- **AI Layer (`GEMINI_MOCK=true` or `AI_PROVIDER="mock"`)**: Every Gemini function in `lib/ai/` returns deterministic schema-valid output when `GEMINI_MOCK=true` or `GEMINI_API_KEY` is unset, plus an in-memory SHA/key response cache so live demos never hit rate limits.
- **Backend + Engine**: Tests and routes run against `shared/mocks/*.json` or `GEMINI_MOCK=true` until Person B merges live Gemini implementations.

### Hackathon Timeline & Checkpoints

| Window | Milestone |
| --- | --- |
| **T+0:00 – 0:30** | Review & freeze `shared/types.ts` and `shared/mocks/*.json`. Verify `npm run verify` passes on `main`. |
| **T+0:30 – 3:00** | Parallel build on short-lived branches (`feat/frontend-*`, `feat/ai-*`, `feat/backend-*`). Merge hourly. |
| **T+3:00 – 4:00** | **Checkpoint 1:** Flip `NEXT_PUBLIC_USE_MOCKS=false` locally; connect core extraction + deterministic match + gap report. |
| **T+4:00 – 5:00** | **Checkpoint 2:** Integrate 4-week roadmap, bullet improver, recruiter weight sliders, bias-safe mode, interview questions, and candidate Q&A. |
| **T+5:00 – 5:45** | **Checkpoint 3:** Cache warm-up on the 3 sample resumes + 2 sample JDs, bug fixes, UI polish. |
| **Last 15 min** | Demo rehearsal only — **code freeze on `main`**. |

---

## 4. Git & Branch Hygiene

1. **One short-lived branch per task:**
   - Person A: `feat/frontend-layout`, `feat/frontend-role-match`, `feat/frontend-gap-roadmap`, `feat/frontend-recruiter-sliders`, `feat/frontend-copilot`
   - Person B: `feat/ai-gemini-client`, `feat/ai-extract-schemas`, `feat/ai-gap-roadmap`, `feat/ai-bullets-interview-chat`
   - Person C: `feat/backend-match-rank`, `feat/backend-bias-confidence`, `feat/backend-ai-routes`, `feat/backend-cache-demo`
2. **Rebase before every push:** `git fetch origin && git rebase origin/main`.
3. **Never push broken builds to `main`:** Run `npm run typecheck && npm test` before opening/merging a PR.
4. **Additive-only contracts:** In `shared/types.ts`, never rename or delete fields after freeze—only add optional fields (`foo?: string`).
5. **Secrets stay out of Git:** `.env` and `.env.local` are git-ignored. Never commit `GEMINI_API_KEY`.
6. **Package installs (`package.json` / `package-lock.json`):** Only Person B adds `@google/genai` (coordinate in chat for 60 seconds when merging `package.json`). Person A and C must not add npm packages unless agreed by all three.

---

## 5. Commands & Environment

```bash
# Setup
npm install
cp .env.example .env
npm run db:generate       # prisma generate (required before typecheck/seed)
npm run db:push           # push SQLite schema
npm run db:seed           # seed demo workspace + sample screenings

# Development
npm run dev               # Next.js 16 + Turbopack

# Quality gates — run before merging to main
npm run typecheck         # tsc --noEmit
npm run lint              # eslint .
npm test                  # deterministic engine test suite (76 / "Review" anchor)
npm run verify            # typecheck + lint + test
npm run build             # production build check
```

### Environment Variables (`.env`)

```dotenv
DATABASE_URL="file:./prisma/dev.db"

# AI Layer (Person B / Server-only)
AI_PROVIDER="gemini"               # "gemini" | "mock" | "ollama"
GEMINI_API_KEY=""                  # Never prefix with NEXT_PUBLIC_
GEMINI_MODEL="gemini-2.5-flash"
GEMINI_MOCK="true"                 # Set "false" when GEMINI_API_KEY is configured

# Legacy local model option
OLLAMA_BASE_URL="http://localhost:11434"
OLLAMA_MODEL="llama3.2"

# Frontend Mock Mode (Person A)
NEXT_PUBLIC_USE_MOCKS="true"       # Set "false" at T+3:00 integration checkpoint
NEXT_PUBLIC_APP_NAME="Role Fit"
NEXT_PUBLIC_APP_URL="http://localhost:3000"
```

---

## 6. Deterministic Scoring Engine Reference

Read [`docs/ENGINE.md`](./docs/ENGINE.md) for full details. Keep the formula visible in the UI!

```text
required   = round(W_req  × matchedRequired / totalRequired)                     [default W_req = 50]
experience = min(W_exp, round(W_exp × min(candidateYears / requiredYears, 1.25))) [default W_exp = 25]
preferred  = round(W_pref × matchedPreferred / totalPreferred)                   [default W_pref = 15]
evidence   = min(W_evid, scaled(4·hasExp + 3·hasProjects + 2·hasEdu + 1·hasCert)) [default W_evid = 10]
total      = min(100, required + experience + preferred + evidence)
```

### Routing Queue Thresholds (No Auto-Reject)

- **Strong Match**: `total >= 85` AND `missingRequired == 0` AND `candidateYears >= requiredYears`
- **Review**: `total >= 60` OR `missingRequired <= 2`
- **Needs Verification**: otherwise

> **Test Anchor:** Do not break the existing fixture in `lib/tests/engine.test.ts` (must continue to score **76 / "Review"** under default weights `50/25/15/10`).

---

## 7. Codebase & Styling Conventions

- **Next.js 16 App Router:** Dynamic route `params` are Promises (`await params` in Server Components; `React.use(params)` in Client Components).
- **Tailwind CSS v4 CSS-first:** Design tokens live in `app/globals.css` (`bg-nirman-bg`, `text-nirman-dark`, `text-nirman-text-secondary`, `border-nirman-border`, `bg-nirman-inset`, `text-nirman-accent`). Reuse `components/ui/*` (`Card`, `Button`, `ButtonLink`, `Badge`, `StatusBadge`, `Callout`, `PageHeader`, `SegmentedControl`, `ScoreMeter`, `Input`, `Progress`).
- **Strict TypeScript:** `strict: true`. No `@ts-ignore`. Validate external/LLM JSON at server boundaries before passing to the engine.
- **Accessibility & UX:** Every control needs an accessible label; every AI/network view needs loading, empty, and error states; sample data is explicitly badged.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
