# Setup and running costs

For the creative director. Free of story. You need one coding account, one cloud environment and a
browser. Prompts to paste are on the launch kit page, which is built from [prompts/](prompts/).

## The cloud environment

In claude.ai/code, open the environment settings and create one environment, or edit the one you have:

- **Repository:** `beyond-the-known`
- **Network:** unrestricted, or limited with package managers allowed plus the asset hosts in
  [ASSET_SOURCES.md](ASSET_SOURCES.md) and `beyond-the-known-smoky.vercel.app`
- **Setup script:**

```bash
if [ -d beyond-the-known ]; then bash beyond-the-known/tools/cloud/setup.sh --all; fi
```

The script installs the packages, Blender, the texture tool and ffmpeg. It never stops a session from
starting: if a step fails, the session sees a warning and can run it by hand.

## Each session

- Run **one session at a time** on this repository.
- Start at **medium effort**. Raise it for one hard problem, such as the moving interior, not for
  everything.
- Paste a prompt from the launch kit, or just say what you want. What you ask for comes first.

## Playing

- The live game is https://beyond-the-known-smoky.vercel.app, and it updates a few minutes after each
  merge. Chrome, Edge and Firefox work.
- Add `?debug` to the address, or press F3, to see the frame rate. Cloud sessions have no graphics card,
  so your numbers are the only real ones.
- `docs/lore/` and `content/` hold spoilers. In `docs/lore/` only README, CANON_RULES, DIRECTION,
  BLIND_TEST_TEMPLATE and CONTENT_HEALTH are safe for you.

To run it on your own computer you need Git and Node.js 22.12 or newer:

```bash
git clone https://github.com/ogdaastra/beyond-the-known.git
cd beyond-the-known
npm ci
npm run dev
```

Then open http://localhost:5173.

## Hosting

Vercel's free Hobby plan builds and deploys every push to `main` (D-047). Preview deployments need a
Vercel login.

Azure Static Web Apps is the fallback, at https://zealous-ground-02a972e10.6.azurestaticapps.net.
`.github/workflows/deploy.yml` uploads there after CI passes on `main`. It uses the repository secret
`AZURE_STATIC_WEB_APPS_API_TOKEN_ZEALOUS_GROUND_02A972E10`, or `AZURE_STATIC_WEB_APPS_API_TOKEN` if the
app is ever recreated, and skips itself when neither exists. If Azure adds a workflow of its own named
`azure-static-web-apps-*.yml`, delete it: it cannot build this project and breaks the formatting check.

## Keeping it at £0

- The repository is public, so GitHub Actions minutes are free.
- Both hosts are on free plans. Past a limit, Vercel usually stops that feature until 30 days have
  passed, and a paused team does not resume by itself ([Hobby plan](https://vercel.com/docs/plans/hobby)).
  Do not upgrade either host or add a card.
- No Git LFS, and no paid service, asset or API anywhere (D-010).
