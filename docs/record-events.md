# Record events — 1.5.0-alpha.3

This development checkpoint separates successful record mutations from reactive invalidations. It does not run Watchers. Existing subscriptions remain unchanged; they still notify mounted Threads, Aggregates and authoring views of changes, refreshes and other invalidations.

## Observe explicit record changes

```js
const stop = client.subscribeRecordEvents(event => {
  // Inspect only in a disposable development project.
  // Do not send personal records to a console, network or external service.
  renderLocalDiagnostic(event.type, event.changedFields);
});
// At teardown:
stop();
```

The repository client, its opt-in record adapter, and the direct device client expose the optional subscription. Adapter contract version 1 remains compatible; adapters without the optional method do not support record events. Events are prepared only if an observer is registered and delivered to current subscribers in the originating client session. They are not a persistent log, a cross-tab broadcast or an execution queue. They are not saved in the YAML, IndexedDB snapshot, backup, server replica or cache.

| Property | Meaning |
| --- | --- |
| version | Event envelope version (1) |
| eventId / operationId | Unique delivery identity and grouping identity for one write; not a durable idempotency receipt |
| index / size | Zero-based position and number of changes within the operation |
| string / id | Stable String and Knot identity |
| type | created, updated or removed |
| before / after | Detached record snapshots; null for an absent record |
| changedFields | Sorted top-level Field keys, excluding id; nested changes identify their containing Field |
| origin | source and optional origin identifier of the initiating operation |
| writeMode | staged (local repository draft), direct (committed device transaction) |
| revision | Committed device snapshot revision or null in repository mode |
| occurredAt | UTC device-clock timestamp assigned at delivery, not a user-entered observation time |

Origin sources are api, fabric, workbench and import (import suppresses delivery). Input Weaves supply their saved ID; Chain Actions supply chain/stage ID when available. Workbench marks ready, quick add, and removes identify the relevant operation. External custom code may supply `{provenance:{source:'api',origin:'example'}}` to add, update and remove; managed collection stageFile also accepts provenance and its existing expected source. These labels are not authenticated identities. Device provenance remains unchanged in storage; repository events add no stored provenance metadata.

## Transaction boundary

Events are prepared from the actual validated before/after values, then delivered after persistence. Repository events require successful durable browser staging, not Git publication. Device events require the successful revision-checked transaction; retries that fail do not deliver. Managed collection staging emits a grouped batch for created, updated and removed records, not one event per Field. Reordering records and no-op updates do not emit events. Each listener receives detached copies. Listener exceptions or rejected promises cannot invalidate a completed write. The callback is not awaited; do not use this interface as a guaranteed action runner.

No events on read, refresh, preview, unsaved editorial drafts, schema/manifest edits, String removal/creation, explicit imports, reset, external draft adoption, publication acknowledgement, snapshot synchronisation, seed or restore. The old reactive subscriptions still work. Changes introduced outside the record mutation API are not replayed. No event for a repository write that only survives in volatile memory. No universal interception of arbitrary user code or raw Git changes.

## Synthetic Vitals check

Open `/knott/tests/event-vitals.html`. Record a fictional observation, inspect one created event, correct the last sample, inspect the updated event and changedFields, refresh (no new event), remove a sample (removed event), and reload (records persist but the event view starts empty). Clear event view does not remove observations. Remove fictional test dataset only affects the dedicated alpha.3 database. Keep previous fixture databases intact. No personal information or live server is needed.

## Next: consequential Chains

The agreed direction is intentional engagement first, consequential activity second, and optional autonomous activity later. Prefer derived views over duplicate records. Alpha.4 must define an explicit Watcher stage, condition matching, execution ownership, failure/recursion protection and bounded idempotency before enabling writes. The current event delivery is session-local and best effort after commit; it is not sufficient by itself for reliable background jobs or multi-record atomicity. Necessary associated values belong in the same original record. Follow-up writes need separate outcome review. The SQLite replica is not an automation engine; importing or synchronising snapshots must not retrigger already performed actions.
