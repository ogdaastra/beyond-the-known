# Launch checklist (creative director)

Spoiler-free. Tick items off as you go.

| #   | Step                                                                                                        | Status |
| --- | ----------------------------------------------------------------------------------------------------------- | ------ |
| 1   | Create the private GitHub repository `beyond-the-known`                                                     | ☐      |
| 2   | Push the initial repository (done by the initialising session)                                              | ☐      |
| 3   | Give all six coding accounts access to the repository                                                       | ☐      |
| 4   | Confirm Node.js 22.12+, Git and Blender on your Windows computer (`node -v`, `git --version`)               | ☐      |
| 5   | Decide the pending questions in DECISIONS.md (P-001 mystery direction, P-002 target hardware, P-003 combat) | ☐      |
| 6   | Create the Azure Static Web App and link it to the repository (below)                                       | ☑      |
| 7   | Start all six accounts with their prompts from `docs/project/prompts/AGENT_<N>.md`                          | ☐      |
| 8   | Open your coordination conversation with `docs/project/prompts/COORDINATOR.md`                              | ☐      |
| 9   | Run the first integrated browser build (`npm ci && npm run dev`, or the Azure URL)                          | ☐      |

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

## Running it on your computer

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
