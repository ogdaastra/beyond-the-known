# Notes

What the next session needs to know and cannot see from the code or from [features.json](features.json).
Free of story. Keep it under a page: delete a line when it stops being true.

## Waiting on people

- **Director:** play the live game from New game and say what is enjoyable, dull or confusing. With
  `?debug` on, note the frame rate at the start, under water and at the revelation, on Low and Medium.
  This settles M2, `laptop-frame-rate` and later `expedition-verdict`.
- **Testers:** someone who has never seen the game, playing alone, for `first-journey-length`. The
  director arranges them.

## Known problems

- Prices, handling, charge and power were tuned without a person playing. Expect to change them after
  the first real play-test.
- A habitat has one floor level, however uneven the ground is.
- Gathering sites, sleds and vehicles exist in the first two regions only.
- Animal life is in the sea of the first two regions. The land and the air are still almost empty.
- Animal sounds were checked by spectrum and level, not by ear.

## Lessons

- Use the ordinary title route to check the clear field view (D-059). A fresh diagnostic profile
  shows directions and sound captions to make their events visible during a route check.

- The debug panel limits one frame to 250 ms, so its p95 is not a measurement on a slow machine.
- A script plays the first journey in five to six minutes. That says nothing about a person.
- On 19 December the director found the game full of systems and empty of experience. Finishing
  something the player can enjoy beats starting another system.
- Never settle a merge conflict with a blanket `-X ours` or `-X theirs`. It dropped finished work
  here once. `src/main.ts` is the file that conflicts most.
