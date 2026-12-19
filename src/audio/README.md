# src/audio (Agent 6)

The browser uses WebAudio as the AudioService and a loop system. The first key or
pointer gesture creates the context and applies the saved master volume. The silent
createNullAudio service remains available to tests and tools.

The v0 registry synthesises original cues. Recording a discovery plays
`journal_entry`. Emit `audio:cue` with `range_pulse` and a world position in metres for
a positional sound, or null for centred audio. The listener follows the camera while
spatial voices exist. Call setAmbience with `range_hum` to start a quiet loop on the
ambience bus, or null to fade it out. At startup and on region entry the authored ambience selects the bed.
The basin defaults to a quiet synthesised air tone. Missing or unknown beds elsewhere fade to silence. Ambience requested while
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
