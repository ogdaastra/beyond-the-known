# Launch checklist (creative director)

Spoiler-free. Tick items off as you go.

| #   | Step                                                                                                        | Status |
| --- | ----------------------------------------------------------------------------------------------------------- | ------ |
| 1   | Create the private GitHub repository `beyond-the-known`                                                     | ☐      |
| 2   | Push the initial repository (done by the initialising session)                                              | ☐      |
| 3   | Give all six coding accounts access to the repository                                                       | ☐      |
| 4   | Create a cloud environment in each of the six accounts (below)                                              | ☐      |
| 5   | Decide the pending questions in DECISIONS.md (P-001 mystery direction, P-002 target hardware, P-003 combat) | ☐      |
| 6   | Create the Azure Static Web App and link it to the repository (below)                                       | ☑      |
| 7   | Start all six accounts with their prompts from `docs/project/prompts/AGENT_<N>.md`                          | ☐      |
| 8   | Open your coordination conversation with `docs/project/prompts/COORDINATOR.md`                              | ☐      |
| 9   | Open the live site in Chrome, Edge or Firefox and check it loads                                            | ☐      |

## Assigning roles

Give each account one permanent role and keep it: the role brief, handoff file and task lane
belong to the role, so any account can pick a role up from its handoff file if needed.

| Agent | Role                                | Account (fill in) |
| ----- | ----------------------------------- | ----------------- |
| 1     | Engine architect                    |                   |
| 2     | World architect                     |                   |
| 3     | Universe architect                  |                   |
| 4     | Art and atmosphere director         |                   |
| 5     | Gameplay architect                  |                   |
| 6     | Experience and integration engineer |                   |

Keep this table on your computer rather than committing account details.

## Cloud environments for the agents

All six agents run in Claude Code cloud sessions, and so does Blender (headless). In each
account, create one cloud environment (claude.ai/code, environment settings) with:

- **Name:** `beyond-the-known`
- **Repository:** `beyond-the-known` (the account needs GitHub access to it, step 3)
- **Network:** limited, with package managers allowed (the default). Optionally add the live
  site's host, `zealous-ground-02a972e10.6.azurestaticapps.net`, so the agent can check deploys
- **Setup script:** the one below for that agent

Agents 1, 3, 5 and 6:

```bash
if [ -d beyond-the-known ]; then bash beyond-the-known/tools/cloud/setup.sh; fi
```

Agent 4 (and Agent 2, which may also build shapes in Blender):

```bash
if [ -d beyond-the-known ]; then bash beyond-the-known/tools/cloud/setup.sh --blender; fi
```

The script installs the npm dependencies and, with `--blender`, Blender as a Python module with
software rendering (tools/blender/README.md). It never stops a session from starting: if a step
fails, the agent sees a warning and can run it by hand.

### What still needs your computer

Nothing needs installing. You play and review in your browser on the live site:

- **New builds:** every merge to `main` deploys within a few minutes.
- **GPU performance:** cloud sessions have no graphics card, so only your play-tests show real
  frame rates. Add `?debug` to the address and report the numbers when an agent asks.
- **Blender on your computer:** only if an agent asks for something it cannot do headless.

## Running it on your computer (optional)

Only needed if you want to run the game locally. Needs Node.js 22.12+ and Git.

```powershell
git clone https://github.com/<you>/beyond-the-known.git
cd beyond-the-known
npm ci
npm run dev
```

Open http://localhost:5173. Add `?debug` to see frame rate and draw calls. Until the player
controller lands (Agent 5, M1) the camera slowly orbits the placeholder scene.

## Azure Static Web Apps (free plan)

Live site: https://zealous-ground-02a972e10.6.azurestaticapps.net (deploys from `main`).

The app is linked to this repository through GitHub, so Azure created the repository secret
`AZURE_STATIC_WEB_APPS_API_TOKEN_ZEALOUS_GROUND_02A972E10`. The repository's own
`.github/workflows/deploy.yml` uses it: after CI passes on `main`, it builds the game and uploads
`dist/`. A red `main` is never deployed.

When Azure linked the repository it also committed its own generated workflow. That file was
removed: it built the app a second time with Azure's build tool, could not find the output, and
broke the formatting check. If Azure ever adds a file named
`.github/workflows/azure-static-web-apps-*.yml` again, delete it.

If the app is ever recreated: either link it the same way and update the secret name in
`deploy.yml`, or choose deployment source **Other**, copy the token from **Manage deployment
token**, and add it as a repository secret named `AZURE_STATIC_WEB_APPS_API_TOKEN` (Settings →
Secrets and variables → Actions). The deploy workflow accepts either name and skips itself
without failing when neither exists.

The free plan has no charges; it stops serving if the 100 GB monthly bandwidth is exceeded.

## Keeping costs at £0

- GitHub Free includes about 2,000 Actions minutes a month for private repositories. CI is
  tuned to stay small. With no payment method on file, Actions simply stop when the allowance
  is used up; if you add one, set a budget with "Stop usage when budget limit is reached".
- No Git LFS (its free bandwidth is easy to exceed with six agents cloning).
- No paid APIs, assets or services anywhere in the project.
