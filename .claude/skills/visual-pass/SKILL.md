---
name: visual-pass
description: Improve how something looks in the game in two rounds, by looking at screenshots and fixing the worst thing first. Use for new places, models, effects, lighting or screens, and whenever something looks plain, flat or unfinished.
---

# Visual pass

The first version that renders is a draft. Most of the quality comes from looking at it and changing it.

## Round one

1. Read the parts of `docs/design/ART_DIRECTION.md` that apply. Study the matching sections of
   `docs/design/REFERENCES.md` one image at a time for how scale, light and composition work. Don't
   copy them.
2. Capture the view as it is now, at the height and place a player would stand.
3. Build the improvement, capture the same view again and zoom in.
4. Name the worst thing in the picture and fix it. Repeat until nothing obvious is left.

Look at the near detail, the middle distance and the skyline separately. Check it by day, at night and
under water if it can be seen that way, and on Low as well as High.

## Round two

Start again as someone who did not make it and does not want to be kind. From fresh screenshots, ask:

- Would a player stop here? Does the eye know where to go?
- Can you tell how big it is?
- Does everything touch the ground and belong to the place?
- What still gives it away as made quickly?

Fix those things too. Two rounds are enough for most work. A landmark or a story moment deserves more.

## What usually gives it away

Untextured boxes and cylinders, one flat colour over a large surface, evenly spaced or identical plants,
evenly lit scenes with no dark, fog hiding an empty distance, glowing blue lines on everything, floating
or half-buried props, visible terrain seams, and text laid over the view when an instrument could say it.

## Finish

Keep one before and one after from the same spot for the pull request. Give draws and triangles for both.
Say what is still weak.
