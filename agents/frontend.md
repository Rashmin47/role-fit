# Frontend + UI/UX Agent (`feature/ui-*`)

Read [AGENTS.md](../AGENTS.md) first. This file defines your boundaries when working in parallel with the AI and Backend agents.

## Owned Paths (Edit Only These)
- `app/(dashboard)/**` — dashboard, career intelligence, recruitment, candidates, insights, settings pages
- `app/page.tsx`, `app/layout.tsx`, `app/globals.css` — landing page, root layout, Tailwind v4 `nirman-*` theme tokens
- `components/**` — `components/ui/`, `components/layout/`, `components/recruitment/`, `components/career/`
- `lib/store/**` — client cache (`screening-store.ts`)
- `lib/api/*-client.ts` — browser-side fetch wrappers (`extraction-client.ts`, `screening-client.ts`, `settings-client.ts`)

## Shared / Read-Only Paths (Do Not Edit Without Team Sync)
- `lib/domain/types.ts` and `types/index.ts` — canonical types (additive optional fields only after sync; prefer filing a request in `docs/requests/` for new fields)
- `lib/data/sample-data.ts` and `lib/data/demo-resumes.ts` — read-only sample datasets; keep `Sample` / `isSample` badges visible whenever used
- `lib/utils.ts` — shared formatting and `cn()` helper

## Responsibilities & Interface
- Build and polish all user-facing views, interactive workflows, charts/breakdowns, weight sliders, and evidence citation UIs.
- Consume backend and AI capabilities strictly through `lib/api/*-client.ts` (which call `/api/ingest`, `/api/extract/*`, `/api/screenings/*`, `/api/settings/*`).
- Keep the scoring formula and evidence citations transparent in the UI ("AI understands. Role Fit measures. Humans decide.").

## Mock-First Workflow
- Develop UI components and states against `lib/data/sample-data.ts`, `lib/data/demo-resumes.ts`, and existing `lib/api/*-client.ts` shapes.
- Never block waiting on a new AI prompt or backend route: build the UI with typed mock data or optional fields, and file a request in `docs/requests/` for the Backend or AI owner to wire it up.

## Suggested Task Order (One Branch Per Task)
1. `feature/ui-gap-report` — Skill gap visualization (matched / partial / missing) and gap-note display
2. `feature/ui-evidence-flags` — Evidence confidence badges ("claimed only" vs "backed by project/work") and inline resume quote highlights
3. `feature/ui-weight-sliders` — Interactive weight controls & live breakdown view on the recruitment shortlist
4. `feature/ui-extras` — Roadmap view, resume improvement suggestions panel, bias-safe toggle, or candidate Q&A box (as prioritized)

## Do Not
- **Do not** import `getAIProvider()`, Prisma (`lib/db/*`), Node file parsers, or `process.env` secrets in client components.
- **Do not** compute scores, matching, or routing in React components — render what `lib/scoring` / `/api/screenings/*` returns.
- **Do not** edit `lib/ai/**`, `lib/scoring/**`, `lib/db/**`, `app/api/**`, or `prisma/**`.
- **Do not** invent sample data that looks like live market data; always preserve `Sample` labels.
- **Do not** merge to `main` without running `npm run verify` (`typecheck` + `lint` + `test`).
