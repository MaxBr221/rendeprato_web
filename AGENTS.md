# RendePrato Web — Agent Guidelines

## Agent skills

### Issue tracker

Specs and tickets are tracked as local Markdown files under `.scratch/<feature-slug>/`. See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context layout (`GLOSSARY.md` at the repo root and ADRs in `docs/adr/`). See `docs/agents/domain.md`.

### Backlog workflow

The frontend backlog lives in `BACKLOG.md`.
- Use `/pendentes` (`.agents/skills/pendentes/SKILL.md`) to inspect completed, in-progress, and pending backlog items.
- Execute **only one item at a time** when requested via `/run <ID>` (following `.agents/skills/run/SKILL.md`: `grill-with-docs` → `to-spec` → `to-tickets` → `implement`/`implement-spec` with `tdd` + `code-review`).
