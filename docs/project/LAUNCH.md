# Launch checklist (creative director)

Spoiler-free. Tick items off as you go.

| #   | Step                                                                               | Status |
| --- | ---------------------------------------------------------------------------------- | ------ |
| 1   | Create the private GitHub repository `beyond-the-known`                            | ☐      |
| 2   | Push the initial repository (done by the initialising session)                     | ☐      |
| 3   | Give all six coding accounts access to the repository                              | ☐      |
| 4   | Create a cloud environment in each of the six accounts (below)                     | ☐      |
| 5   | Decide the pending questions in DECISIONS.md (decided: D-017 to D-019)             | ☑      |
| 6   | Create the Azure Static Web App and link it to the repository (below)              | ☑      |
| 7   | Start all six accounts with their prompts from `docs/project/prompts/AGENT_<N>.md` | ☐      |
| 8   | Open your coordination conversation with `docs/project/prompts/COORDINATOR.md`     | ☐      |
| 9   | Open the live site in Chrome, Edge or Firefox and check it loads                   | ☐      |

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

Each account needs one cloud environment for the repository. The agents run either in Claude
Code cloud sessions or in Codex Cloud; set up whichever the account uses. Both give the same
tools: Node 22 and the npm dependencies, Chromium for the browser tests, and, where an agent
needs them, headless Blender, the `basisu` texture tool and `ffmpeg` for audio.

Agents download free assets directly from the sites in
[ASSET_SOURCES.md](ASSET_SOURCES.md) (D-033), so give them public internet access. Package
managers alone are not enough: that blocks the asset sites and the live-site check.

### Claude Code cloud

In each account, create one environment (claude.ai/code, environment settings) with:

- **Name:** `beyond-the-known`
- **Repository:** `beyond-the-known` (the account needs GitHub access to it, step 3)
- **Network:** unrestricted, or limited with package managers allowed plus the asset hosts in
  ASSET_SOURCES.md and the live site's host, `beyond-the-known-smoky.vercel.app` (D-047)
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
fails, the agent sees a warning and can run it by hand. Claude Code sessions already include
Chromium for Playwright.

### Codex Cloud

In each account, open **Settings → Codex Cloud → Environments → Create environment**, select
the `beyond-the-known` repository, and turn on **Allow unrestricted internet access** under
**Network access**. Codex inspects the repository, installs and tests the tools, and shows a
setup report before you publish. Paste this into that setup conversation:

> Set up this environment for the beyond-the-known repository, used by a coding agent that
> builds and tests a browser game.
>
> - Network: allow unrestricted internet access (the agent downloads free assets and checks the
>   live site).
> - Install, and check each works:
>   1. Node 22 (the repository's `.nvmrc`), then `npm ci`.
>   2. Playwright Chromium with its system dependencies: `npx playwright install --with-deps chromium`.
>   3. Headless Blender: `bash tools/blender/install.sh` (installs into `/opt/btk-blender`;
>      needs Python 3.13 or `uv`).
>   4. basisu: `bash tools/asset-pipeline/install-basisu.sh`.
>   5. ffmpeg from apt.
> - Verify: `npm run check` and `npm run test:e2e` pass, `/opt/btk-blender/bin/python -c "import bpy"`
>   works, `basisu -version` runs, and `ffmpeg -version` runs.
> - The agent pushes to `claude/*` branches and opens pull requests against `main`.
> - Show me the setup report, including anything that failed, before publishing.

Publishing saves the prepared machine, so new tasks start with everything installed. If the
repository's dependencies change, edit the environment and republish. Blender and basisu matter
most to Agent 4; if either fails in the setup report, the other agents are unaffected, and
basisu needs an ordinary x86-64 processor.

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

Live site: https://beyond-the-known-smoky.vercel.app (Vercel, deploys from `main`, D-047). The old Azure Static Web Apps site,
https://zealous-ground-02a972e10.6.azurestaticapps.net, is a fallback while Azure is down.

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
