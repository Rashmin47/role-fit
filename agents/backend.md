# Backend + Scoring Engine Agent (`feature/backend-*`)

Read [AGENTS.md](../AGENTS.md) first. This file defines your boundaries when working in parallel with the Frontend and AI agents.

## Owned Paths (Edit Only These)
- `lib/scoring/**`, `lib/matching/**`, `lib/routing/**` — deterministic weighted scoring, requirement matching, queue routing
- `lib/normalization/**` — canonical skill taxonomy, alias matching, experience interval normalization
- `lib/screening/**`, `lib/batch/**`, `lib/pipeline/**`, `lib/retrieval/**`, `lib/tools/**` — orchestration, batch runner, grounding, deterministic tools
- `lib/db/**`, `prisma/**` — Prisma client, screening repository (`screenings.ts`), schema, seeds
- `lib/settings/**` — workspace settings validation and persistence
- `lib/api/rate-limit.ts`, `lib/api/route-errors.ts`, `lib/api/screening-contract.ts` — API error/rate-limit helpers and screening wire contracts
- `app/api/ingest/**`, `app/api/screenings/**`, `app/api/settings/**` — document parsing, screening CRUD/batch/recompute, settings routes
- `lib/tests/**` — Vitest unit and property test suite (`engine.test.ts`)

## Shared / Read-Only Paths (Do Not Edit Without Team Sync)
- `lib/domain/types.ts` — canonical domain types (coordinate breaking changes; additive optional fields only after sync)
- `lib/ai/server-extraction.ts` and `lib/ai/schemas.ts` — call through exported functions; do not modify AI prompts or provider internals directly

## Responsibilities & Interface
- Own the deterministic core: given identical `CandidateProfile`, `JobRequirements`, and weights (summing to 100), scoring, matching, and routing must be 100% reproducible with zero LLM calls, randomness, or clock dependence.
- Maintain document ingestion (`app/api/ingest/route.ts` for PDF/DOCX/TXT/MD with magic-byte checks, size limits, and per-file errors), batch screening (`/api/screenings/batch` NDJSON streaming), and Prisma persistence (`lib/db/screenings.ts`).
- Expose clean, validated JSON contracts via `/api/screenings/*` and `/api/settings/*` for the Frontend agent.
- Implement backend features like bias-safe PII stripping (removing names, gender indicators, college names before scoring/display toggle), evidence confidence classification ("claimed only" vs "backed by project/work"), and new deterministic tests.

## Mock-First Workflow
- Write and run tests in `lib/tests/engine.test.ts` using in-memory fixture `CandidateProfile` and `JobRequirements` objects — you never need to wait on UI or Ollama.
- Keep the deterministic test anchor in `lib/tests/engine.test.ts` passing (`76 / "Review"`).

## Suggested Task Order (One Branch Per Task)
1. `feature/backend-confidence-flags` — Classify matched skills as `"claimed_only"` vs `"evidence_backed"` in `lib/matching/` + tests
2. `feature/backend-bias-safe` — Deterministic PII/institution redaction helper + comparison mode in `lib/screening/` + `/api/screenings/*`
3. `feature/backend-api-wiring` — Wire new AI capabilities (roadmap, interview questions, Q&A) into screening/API routes and Prisma if persisted

## Do Not
- **Do not** introduce randomness, `Date.now()` in scoring, or LLM calls inside `lib/scoring/`, `lib/matching/`, or `lib/routing/`.
- **Do not** violate the core invariants: weights must total 100, and routing must never auto-reject (`Strong Match`, `Review`, `Needs Verification` only).
- **Do not** break `lib/api/screening-contract.ts` or remove existing response fields consumed by `lib/api/screening-client.ts`.
- **Do not** edit `components/**`, `app/(dashboard)/**`, or `lib/ai/**`.
- **Do not** merge to `main` without running `npm run verify` (`typecheck` + `lint` + `test`).
