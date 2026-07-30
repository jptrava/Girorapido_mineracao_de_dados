## Agent skills

### Issue tracker

Issues and PRDs for this repo live as GitHub issues. See `docs/agents/issue-tracker.md`.

### Triage labels

Uses canonical five triage roles (`needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`). See `docs/agents/triage-labels.md`.

### Domain docs

Single-context repository layout (`CONTEXT.md` and `docs/adr/` at repo root). See `docs/agents/domain.md`.

## Workflow Rules

CRITICAL: Before proposing or executing any major codebase changes:
1. Always invoke the `/to-spec` or `/to-tickets` skill first.
2. Read `docs/agents/domain.md` and `docs/agents/triage-labels.md` for context.
3. Do NOT generate direct code execution plans without creating/updating the spec document first.