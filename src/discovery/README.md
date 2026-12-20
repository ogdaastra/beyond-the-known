# src/discovery (Agent 5)

Implements `DiscoveryService`: records evidence, earns insights from journal connections and
puzzle solutions, and persists both in the `discovery` save section.
**Never let mechanisms check `hasInsight()`.** See docs/design/DESIGN_PILLARS.md, pillar 1.

Both parsing and restore validate stable IDs before replacing records. Unknown but
well-formed IDs survive content changes.

Journal submissions with at least two distinct recorded entries emit
`discovery:connection-attempted` after any new award. The count excludes duplicates.
Null gives no hint about a match. Ignore incomplete selections locally. Restoring
a save never replays attempts.

Observation, solution and exact-set connection awards all ignore retired content.
Existing awards survive restore. A second qualifying route never changes the first
record's source or timestamp.
