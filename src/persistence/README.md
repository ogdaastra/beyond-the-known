# src/persistence (Agent 6)

`Persistence` serialises slot operations behind `PersistenceService`. IndexedDB stores JSON
envelopes in `beyond-the-known/slots`. Writes compare the last loaded or saved revision in a
read/write transaction and resolve on commit. Reload after a cross-tab conflict.
`MemoryPersistence` uses the same code with an isolated in-memory store for tests.

Register providers before initial load. Import validates migrations and sections before
writing. Call `load` to apply a stored save. Absent providers' sections survive the next save.

The M1 Saves panel manages `slot_1`. It restores on boot, handles `save:requested`, saves
every two minutes during play and attempts a save when hidden. It disables writes after
a failed restore. Export downloads the last committed save. Save now before exporting
to include the latest changes. Import requires explicit confirmation.

Default play uses `main_slot_1`. The range (`?range` or `?content=mock`) retains `slot_1`
and its M1 saves. After validating every section, load prepares the saved player's
terrain before applying the restore. Imports go through the same path.

### Local saves at the title

The default game starts on the original `main_slot_1`. Manage saves offers two
more slots. It remembers names and the last selection in localStorage on this
device. Names stay with the slots when progress is deleted or exported.
Choosing another slot changes the destination for continue, restart, autosave
and file transfers together. Browsing other slots never restores their settings.

Copy takes the displayed snapshot, validates it and writes it only if the
destination is still empty in the transaction. Delete compares the revision
in that same transaction. A stale tab must reload before it can overwrite or
delete newer progress. Neither operation mutates the save format.
