# src/core (Agent 1; `content/` is Agent 6's)

The engine kernel every module depends on: `GameLoop` (fixed 60 Hz + interpolated render),
`TypedEventBus`, `SimulationClock`, `PerfMonitor`. `content/` parses content JSON and provides
`ContentService`. Change the loop or bus only by proposal.
