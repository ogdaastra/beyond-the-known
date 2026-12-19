# src/audio (Agent 6)

The browser uses WebAudio as the AudioService and a loop system. The first key or
pointer gesture creates the context and applies the saved master volume. The silent
createNullAudio service remains available to tests and tools.

The v0 registry synthesises three original cues. Recording a discovery plays
`journal_entry`. Emit `audio:cue` with `range_pulse` and a world position in metres for
a positional sound, or null for centred audio. The listener follows the camera while
spatial voices exist. Call setAmbience with `range_hum` to start a quiet loop on the
ambience bus, or null to fade it out. No bed plays by default. Ambience requested while
locked starts after unlock. One-shot requests while locked and unknown cues are ignored.
