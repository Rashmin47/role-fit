# CLAUDE.md

Read [AGENTS.md](./AGENTS.md) first — it is the operating manual and source of truth for Role Fit.

If you are working as one of the three parallel team agents, also read your assigned role guide before editing any files:
- **Frontend + UI/UX:** [agents/frontend.md](./agents/frontend.md)
- **AI Layer:** [agents/ai.md](./agents/ai.md)
- **Backend + Scoring Engine:** [agents/backend.md](./agents/backend.md)

## Parallel Work Rules (Summary)
1. **Only edit files in your owned folders.** Never edit another role's files to "make something work" — create a new request file in [docs/requests/](./docs/requests/README.md) instead.
2. **Treat shared contracts as additive-only.** Existing fields in `lib/domain/types.ts`, `types/index.ts`, `lib/ai/extraction-contract.ts`, and `lib/api/screening-contract.ts` are frozen; only add optional (`?`) fields unless all three owners agree.
3. **Keep `main` green.** Work on short-lived role branches (`feature/ui-*`, `feature/ai-*`, `feature/backend-*`), rebase onto `main` before merging, and run `npm run verify` before every merge.
