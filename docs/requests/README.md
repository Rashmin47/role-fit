# Cross-Role Requests (`docs/requests/`)

When you need a change in another role's owned files (for example: a new API field from Backend, a new AI extraction field from AI, or a new UI prop from Frontend), **do not edit their files directly**.

Instead, create a **new** markdown file in `docs/requests/` and continue working against a mock or optional field. Because each request is a new file, Git merges never conflict.

## Naming Convention

```text
docs/requests/YYYY-MM-DD-<from>-to-<to>-<short-slug>.md
```

Examples:
- `docs/requests/2026-12-05-frontend-to-backend-bias-safe-toggle.md`
- `docs/requests/2026-12-05-backend-to-ai-roadmap-method.md`
- `docs/requests/2026-12-05-ai-to-frontend-confidence-badge.md`

## Request Template

```markdown
# Request: <Short title>

- **From:** frontend | ai | backend
- **To:** frontend | ai | backend
- **Status:** open | in_progress | done
- **Target contract / route:** e.g. `lib/api/screening-contract.ts` or `POST /api/extract/roadmap`

## What is needed
Describe the exact input/output shape, optional fields, or UI behavior needed.

## Example payload / TypeScript shape
\`\`\`ts
// Additive optional fields only
\`\`\`

## Workaround used in the meantime
e.g. "Frontend is rendering mocked roadmap items until the endpoint is live."
```

## Rules
1. Only the **recipient** role edits the target code; the **requester** only creates the request file.
2. When the recipient finishes, they update `Status: done` in the request file in their own branch.
3. Contract changes in `lib/domain/types.ts`, `types/index.ts`, `lib/ai/extraction-contract.ts`, or `lib/api/screening-contract.ts` must be **additive-only** (optional `?` properties) unless all three owners agree.
