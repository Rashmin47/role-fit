# AI Layer Agent (`feature/ai-*`)

Read [AGENTS.md](../AGENTS.md) first. This file defines your boundaries when working in parallel with the Frontend and Backend agents.

## Owned Paths (Edit Only These)
- `lib/ai/**` — provider interface (`provider.ts`), `mock-provider.ts`, `ollama-provider.ts`, `resume-heuristics.ts`, `schemas.ts`, `server-extraction.ts`, `extraction-contract.ts`, `prompts/**`
- `app/api/extract/**` — server-side extraction routes (`/api/extract/job`, `/api/extract/candidate`) and any new AI-generation API routes under `app/api/extract/` (or coordinate new route prefixes via `docs/requests/`)

## Shared / Read-Only Paths (Do Not Edit Without Team Sync)
- `lib/domain/types.ts` — canonical domain types (`CandidateProfile`, `JobRequirements`, etc.)
- `lib/settings/server.ts` and `lib/settings/types.ts` — read-only provider config source

## Responsibilities & Interface
- Extract unstructured resume and job-description text into validated, typed JSON (`CandidateProfile`, `StructuredJobRequirements`) with exact resume `evidenceSnippet` quotes.
- Validate and repair untrusted model output in `lib/ai/schemas.ts` before it ever enters the deterministic engine.
- Maintain `mock` mode (`MockAIProvider` / `resume-heuristics.ts`) so every AI feature works offline without an external LLM, alongside `ollama` (`OllamaAIProvider`) and any new cloud/local providers (such as Gemini) behind `AIProvider` in `lib/ai/provider.ts` with clean fallback + warning metadata.
- Build any additional AI text/JSON generation capabilities (e.g., gap "why this matters" notes, 4-week learning roadmap, evidence-grounded resume bullet suggestions, targeted interview questions, cited candidate Q&A) behind validated schemas and `AIProvider` methods.

## Mock-First Workflow
- Every new `AIProvider` method or extraction field must have a deterministic, honest implementation in `MockAIProvider` (never fabricate employers, metrics, or citations).
- Test prompts and schema validation directly with `AI_PROVIDER="mock"` and `npx vitest run` without needing UI pages or database changes.

## Suggested Task Order (One Branch Per Task)
1. `feature/ai-extraction-quality` — Improve resume/JD extraction prompts, `evidenceSnippet` grounding, and `schemas.ts` validation/repair
2. `feature/ai-gap-and-roadmap` — Structured gap-explanation notes and 4-week learning roadmap generation + schema validation + mock fallback
3. `feature/ai-suggestions-and-qa` — Evidence-only resume bullet rewrites (flagging missing metrics instead of inventing them), tailored interview questions, and cited candidate Q&A

## Do Not
- **Do not** compute match scores, weights, or hiring routing (`STRONG_MATCH`, `REVIEW`, `NEEDS_VERIFICATION`) inside prompts or `lib/ai/`. AI extracts and explains; deterministic code scores.
- **Do not** expose provider API keys to the browser or commit `.env` secrets — all cloud/local provider calls must stay server-side in `lib/ai/` and `app/api/extract/`.
- **Do not** invent or hallucinate citations, metrics, employers, or degrees in `MockAIProvider` or fallback paths.
- **Do not** edit `components/**`, `app/(dashboard)/**`, `lib/scoring/**`, `lib/matching/**`, `lib/db/**`, or `prisma/**`.
- **Do not** merge to `main` without running `npm run verify` (`typecheck` + `lint` + `test`).
