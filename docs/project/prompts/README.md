# Prompts

Every prompt here works for every session, first or later. Paste the agent's prompt into a new
cloud session of its account, and the coordinator prompt into a new coordination conversation.

| File                             | Use                                  |
| -------------------------------- | ------------------------------------ |
| [AGENT_1.md](AGENT_1.md)         | Engine architect                     |
| [AGENT_2.md](AGENT_2.md)         | World architect                      |
| [AGENT_3.md](AGENT_3.md)         | Universe architect                   |
| [AGENT_4.md](AGENT_4.md)         | Art and atmosphere director          |
| [AGENT_5.md](AGENT_5.md)         | Gameplay architect                   |
| [AGENT_6.md](AGENT_6.md)         | Experience and integration engineer  |
| [COORDINATOR.md](COORDINATOR.md) | The creative director's coordinator  |
| [SOLO.md](SOLO.md)               | One agent does all six roles (D-048) |

Suggested Codex reasoning effort (the creative director's sessions): A1, A2, A3 and A4 on
**xhigh**; A5 and A6 on **high**. Use max only for a single problem an agent is stuck on.

Per-round priorities do not go in prompts: the coordinator keeps them in
[docs/project/PRIORITIES.md](../PRIORITIES.md).

The launch kit artifact is built from these files word for word by
[docs/project/launch-kit/build.py](../launch-kit/build.py), with round status from
`docs/project/launch-kit/status.json` (D-041). After changing a prompt or the status, run
`python3 docs/project/launch-kit/build.py` and publish `docs/project/launch-kit/index.html` to the
artifact in the same round.
