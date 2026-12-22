# src/audio

The browser uses WebAudio as the AudioService and a loop system. The first key or
pointer gesture creates the context and applies the saved master volume. The silent
createNullAudio service remains available to tests and tools.

The v0 registry synthesises original cues. Recording a discovery plays
`journal_entry`. Emit `audio:cue` with `range_pulse` and a world position in metres for
a positional sound, or null for centred audio. The listener follows the camera while
spatial voices exist. Call setAmbience with `range_hum` to start a quiet loop on the
ambience bus, or null to fade it out. At startup and on region entry the authored ambience selects the bed.
The basin and shelf default to quiet air and water tones. Unknown beds fade to silence. Ambience requested while
locked starts after unlock. One-shot requests while locked and unknown cues are ignored.

Camera medium changes fade the ambience low-pass filter and an independent underwater
loop. Surface and entry use rising and falling tones. A low pulse marks three metres of
camera depth and resets above 2.5 m. The depth sample runs at most four times a second
while submerged and unpaused. This cue has no gameplay effect.

Sound captions use the HUD live region and the current Settings preference, including
when muted or locked. Discoveries already have an equivalent text notification.

The WebAudio instance registered in main.ts listens for player:dive-changed.
Low breath, assisted ascent, recovery and full breath each sound once on transition.
Depth and reserve updates within a phase stay silent. Camera entry and exit keep
their own cues. Gameplay warnings remain visible with sound captions disabled.

## Coastal layers

The main game supplies three CC0 Ogg Vorbis URLs to WebAudio. A gesture unlocks
loading in either coastal region. The existing air and current tones sit underneath
and remain available if a recording fails. Leaving the bed aborts pending reads,
discards late decodes and fades the loops. Master volume applies to all layers.

A shared 4 Hz sample checks for real water at the camera and, on dry land, in
eight directions at 4, 12 and 24 metres. Nearby water brings up surf and lowers
wind. Above a high bank both distance and elevation matter. Below the surface,
the low-pass filter closes, wind drops away and a deeper recording takes over
from the waves over the first 12 metres. No new gameplay cues or captions.

The [credits](../../assets/CREDITS.md) link the original recordings. Air combines
Wind and Wind2 at a lower pitch. Surf uses beach clips 1, 4, 3 and 2 in stereo.
Deep uses a mono excerpt of the ocean rumble starting at 18 seconds. All three
have one-second equal-power wrap crossfades and different lengths (14, 13 and
19 seconds) so the layers drift relative to each other.

## Dive recordings

The default game loads three short CC0 clips on the first gesture. The camera
crossing into water plays bubbles, crossing out plays a splash and entering
recovery plays one inhalation 400 ms later, clear of the splash. These
one-shots use the master bus, outside the ambience filter. The original tones
and captions remain available independently for each pending or unavailable
file. Nothing replays after a late decode.

The [sources](../../assets/CREDITS.md) were trimmed at 6.48 s, 0.085 s and
0.19 s respectively, filtered and faded at both ends. The bubble and splash
clips play at 90% and 82% of source speed. All are mono 32 kHz Vorbis.

## Shelf dives

In the second region the coast recordings continue over a lower fundamental.
While submerged, the existing 4 Hz sample checks for a solid ceiling within
eight metres. Entering cover plays Joseph Sardin's CC0 bubbles at 52% speed
once, with a caption. Open water rearms the echo. The synthesised fallback
works without the clip. The [credits](../../assets/CREDITS.md) list all sources.

## Second-region score

Active controls layer the existing CC0 splash at 175% speed over the positional
current. A solved event voices a quiet open fifth and octave over the shelf bed
(69, 103.5 and 138 Hz), with staggered attacks and a six-and-a-half-second tail.
This original three-note score is dedicated to CC0 1.0. The pitches stay below
the underwater cutoff. The voices share the master volume and captions setting.
No polling or saved flags are needed. Restoring a save does not replay the music.

## Regional crossings

The coastal regions share running recordings. On a boundary crossing only
the fundamental changes, with a 1.2 second crossfade in Web Audio. The caption
follows Settings and names the arriving region. The first gesture introduces the wind.
Changing to an unrelated ambience or disposing still releases all three loops.

## Story music

The first gesture loads two [CC0 excerpts](../../assets/CREDITS.md).
The piano is the first 30 seconds of Kimiko Ishizaka's recording of Bach's Aria
at 32 kHz. Kevin MacLeod's sustained texture is 41–67 seconds at 24 kHz.
Both are mono Vorbis with a high-pass filter and a two-second tail fade.

The Web Audio clock schedules offsets, speeds, fades and staggered entrances.
The opening, arrival, three reader modes and final staging have distinct phrases.
Replacing a cue fades its voices and discards late decodes. The long phrase
has priority over ordinary cues and duplicate staging signals. Restore clears it.
Only the score uses Music volume. Master volume still applies to everything.

## Exposure and close sounds

The existing quarter-second coast sample tracks exposed ground. The CC0 wind
rises and runs faster on the rim and high crossing. Deeper shelves slow and
strengthen the CC0 rumble while waves recede. The same three loops continue
through all four regions. Captions mark the changes without repeating on slopes.

The chord is captioned as one sound. The reader and opening caption their own
notes inline. Shore, current and deep rumble captions follow the mix.

The nearest visible swimmer within ten metres sounds on the twelve-second crest.
The positional call uses 2.8 seconds of the credited piano from 10.05 seconds,
band-limited, faded and played at 58 percent speed. It falls back to a tone.

A field recording can carry a three-note motif. The Music bus schedules three
sine tones on the audio clock alongside the existing phrase. A new recording,
restore or shutdown fades both together. The tones work while the excerpts
are still decoding and replay from the same three degrees in the content.

## Weather

`RainVoice` is filtered noise on the ambience bus: open rain, or a duller drumming with a roof
overhead. Storm wind adds to the exposure mix above. Thunder is made in `weather-sounds.ts`, nearer
and sharper or further and longer. Rain, thunder and the change of a roof are captioned once each.

## The explorer

`body-sounds.ts` holds what somebody hears of themselves: the suit creaking under depth, shaking
breath, a pulse, the suit sealing. `SurvivalSystem` repeats each for as long as its cause lasts,
with the `_on` cue after the first, so only the first of a run has a caption. A hot vent seethes
the same way from where it stands (`vent_seethe`).

## Animals

`wildlife-sounds.ts` makes every call in the sea. Each has a captioned cue and an `_on` cue without a
caption, so a repeated call is heard and not written again. `carry` is how far a call reaches before
it starts to fade, which is how the largest animal is heard long before it can be seen.
Long sounds are worked out ahead of need, two milliseconds a frame, so the first call never stalls.
