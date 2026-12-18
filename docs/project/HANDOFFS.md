# Handoffs

Each agent keeps one handoff file, overwritten at the end of every session, so a fresh session
(possibly a different account with no memory) can resume immediately.

| Agent | File                                       |
| ----- | ------------------------------------------ |
| A1    | [handoffs/AGENT_1.md](handoffs/AGENT_1.md) |
| A2    | [handoffs/AGENT_2.md](handoffs/AGENT_2.md) |
| A3    | [handoffs/AGENT_3.md](handoffs/AGENT_3.md) |
| A4    | [handoffs/AGENT_4.md](handoffs/AGENT_4.md) |
| A5    | [handoffs/AGENT_5.md](handoffs/AGENT_5.md) |
| A6    | [handoffs/AGENT_6.md](handoffs/AGENT_6.md) |

Format: [handoffs/TEMPLATE.md](handoffs/TEMPLATE.md). Rules: spoiler-free, committed and pushed
(on your working branch if the PR is not merged yet, and mention the branch), ends with a
continuation prompt.

To resume an agent, the creative director pastes that agent's continuation prompt into a new
session of the same account (or any account assigned that role).
