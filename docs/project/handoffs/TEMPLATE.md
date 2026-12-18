# Agent <N> handoff: <role>

_Last updated: YYYY-MM-DD, session <k>. Branch: `claude/a<N>-…` (PR #…, draft/ready/merged)._

## State in one paragraph

What exists now that did not exist before this session, and whether it works.

## Done this session

- …

## In progress (exactly where I stopped)

- Task ID, file(s), what is finished, what is not, the next concrete step.

## Blocked / waiting on

- `@A<N>`: …

## Decisions I made (and proposals opened)

- …

## Known problems

- …

## Continuation prompt

```
You are Agent <N>, the <role>, on the Beyond the Known repository.
Read AGENTS.md, then docs/project/agents/AGENT_<N>_<ROLE>.md, then this handoff file
(docs/project/handoffs/AGENT_<N>.md). Then:
1. Check out <branch> (or start from origin/main if it was merged).
2. Continue <task ID>: <next concrete step>.
3. Then <next task>.
Follow the session start checklist in AGENTS.md. Do not use subagents.
```
