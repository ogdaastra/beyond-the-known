# src/core

The engine kernel every module depends on: `GameLoop` (fixed 60 Hz + interpolated render),
`TypedEventBus`, `SimulationClock`, `PerfMonitor`. `content/` parses content JSON and provides
`ContentService`. Everything depends on the loop and the bus, so
record any change to them in docs/project/DECISIONS.md.
