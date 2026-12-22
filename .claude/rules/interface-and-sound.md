---
paths:
  - 'src/ui/**'
  - 'src/audio/**'
  - 'src/expedition/*.css'
  - 'src/expedition/*-menu.ts'
  - 'src/expedition/*-screen.ts'
---

# Interface and sound

- Look at every new or changed screen at 320×180, 640×360 and a normal desktop size, with text at
  100% and 150%. Overlaps at the small sizes have been the most common bug here.
- One investigation line is on screen at a time. It says what to look into, never the answer.
- Every meaningful sound has a caption. No cue relies on colour or on sound alone.
- Menus work from the keyboard, keys can be rebound, reduced motion is respected and the game can be
  paused anywhere.
- When an action is refused, say why in plain words.
- Prefer a reading on an instrument the player holds or sits at to another HUD element.
