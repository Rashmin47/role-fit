# Request: Wire Gemini Provider Option & Enrichment Endpoint

- **From:** ai
- **To:** backend, frontend
- **Status:** open
- **Target contract / route:** `POST /api/extract/enrich`, `lib/settings/types.ts`

## What is needed

1. **Backend (`lib/settings/types.ts` + `/settings` API):**
   Add `"gemini"` as an allowed `aiProvider` option alongside `"mock"` and `"ollama"` in `WorkspaceSettings`, so users can switch to Gemini from `/settings` without needing `AI_PROVIDER="gemini"` in `.env`. (Keep `GEMINI_API_KEY` server-side in `.env`.)

2. **Frontend (`lib/api/extraction-client.ts` + UI panels):**
   `POST /api/extract/enrich` is ready for:
   - `mode: "gap_notes"` -> `GapNote[]`
   - `mode: "roadmap"` -> `RoadmapWeekItem[]`
   - `mode: "resume_suggestions"` -> `ResumeBulletSuggestion[]`
   - `mode: "interview_questions"` -> `InterviewQuestionItem[]`
   - `mode: "candidate_qa"` -> `CandidateQaResult`

## Types

All response shapes are exported from `lib/ai/enrichment-schemas.ts` (`EnrichmentResponse<T>`).
