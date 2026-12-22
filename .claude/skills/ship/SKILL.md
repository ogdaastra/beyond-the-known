---
name: ship
description: Take finished work to the live game. Final checks, pull request, CI, squash merge and a look at the live site. Use when a feature is ready to go out or when a pull request of yours is waiting.
---

# Ship a feature

The outcome: the feature is live, you have seen it there, and the record says so.

## Before the pull request

- Read your own diff once as a reviewer would, looking for bugs, leftovers and spoilers.
- `npm run format`, then `npm run check`.
- For anything visible, have before and after screenshots from the same spot, size, quality and hour.
  Put them in `tests/evidence/`, with story text, titles and journal entries out of frame or masked.

## The pull request

- Fill in `.github/pull_request_template.md`. Lead with what the player will notice.
- Link screenshots by commit so they never change:
  `https://raw.githubusercontent.com/ogdaastra/beyond-the-known/<sha>/tests/evidence/<file>`.
- Start the title with `[contract]` if `src/contracts/` changed.
- Mark it ready for review when it is finished. CI does not run on drafts.

Start the next feature while CI runs. A full run takes about ten minutes.

## Merging

Merge only when all of this is true for the exact commit you are merging:

- all twelve CI checks and Vercel are green;
- it is not a draft and no review comment is waiting for an answer;
- it is up to date enough with `main` that nothing newer is being undone.

Squash it and pin the commit, so that a late push cannot slip in:

```bash
gh api -X PUT repos/ogdaastra/beyond-the-known/pulls/<n>/merge -f merge_method=squash -f sha=<head-sha>
```

If GitHub or the session refuses the merge, leave the pull request ready and tell the director which
one to merge. Don't look for a way round it.

## Afterwards

1. Wait for Vercel, then run `npx playwright test -c tests/live deployed.spec.ts` from an up-to-date
   `main`. It checks that the live version is the one you merged and that it starts cleanly.
2. Look at the feature itself on the live site with the `play-check` skill.
3. Set `passes` and `evidence` for the feature in `docs/project/features.json`, with your next pull
   request. If something is wrong live, fixing it is the next piece of work.
