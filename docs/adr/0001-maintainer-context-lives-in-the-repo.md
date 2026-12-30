# Maintainer context lives in the repo, and CI checks its index

People and agents need the same starting point, so it is kept as plain pages in `docs/`, with a short `AGENTS.md` and two index skills that point to them. The index is generated from the pages.

## Considered options

- **One long `AGENTS.md`.** Rejected: every agent session would load all of it.
- **No CI check**, which the `repo-context-audit` skill advises, to invite rather than enforce. Rejected here: a stale index hides pages, and one command fixes it. CI checks only the index. Screenshots in pull requests stay a recommendation.

## Consequences

A copy of `repo-context-audit` is kept in `.claude/skills/`, so contributors need not install it. It does not update itself.
