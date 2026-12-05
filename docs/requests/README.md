# Cross-Role Requests (`docs/requests/`)

To prevent Git merge conflicts during parallel work, **never edit files owned by another role**. Instead, drop a new markdown file in this folder. Because every request is a brand-new file with a unique name, two branches will **never** conflict here.

## Naming Convention

```text
docs/requests/<HHMM>-<from>-to-<to>-<short-slug>.md
```

Examples:
- `docs/requests/0115-frontend-to-backend-add-bias-safe-param.md`
- `docs/requests/0145-backend-to-ai-expose-gap-notes-helper.md`
- `docs/requests/0210-ai-to-all-optional-field-roadmap-resources.md`

## Request Template

```markdown
# Request: <Short summary>

- **From:** frontend | ai | backend
- **To:** frontend | ai | backend | shared
- **Status:** open | done
- **BlockingCheckpoint:** T+3:00 | T+4:00 | non-blocking

## What is needed
Describe the exact endpoint, optional field in `shared/types.ts`, or helper signature needed.

## Proposed shape
```ts
// Paste exact TypeScript interface or JSON example
```

## Temporary workaround used now
Explain what mock/default your branch is using until this lands so nobody is blocked.
```

## Resolving a Request

When the target owner implements the request on their branch, they change `Status: open` -> `Status: done` (or note the PR/commit) in that request file.
