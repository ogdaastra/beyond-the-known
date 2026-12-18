# src/persistence (Agent 6)

Implements `PersistenceService`. `save-envelope.ts` holds the format, migration and restore
logic (storage-independent); `memory-persistence.ts` is the M0 in-memory backend. IndexedDB
comes in M1 on the same envelope code.
