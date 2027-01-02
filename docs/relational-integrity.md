# Alpha.4.9 — Fabric publication and relational integrity

Development checkpoint; use fictional data and isolated local origins. No live deployment changes. Record-free publication is still the default. No new Field or Weave type, registry, workspace or data migration.

## A. Selective publication acceptance

1. In the existing local device context, retain Formation profiles and Formation entries from alpha.4.7–4.8.1. Ensure the saved Fabric contains at least one supported composed/interaction Page, with a contextual create Input and a Counter or grouped Filtered list. Save all definitions. Create a distinctive fictional private entry that must not be exported.
2. Settings → Storage → Export backup. Store the JSON outside the checkout, e.g. `$HOME/Knott-Tests/private/source.json`. Do not use real personal records. The backup contains every value; do not commit it.
3. In the checkout, inspect the backup summary, then the source String. Substitute the actual String key shown in the summary. `--string` prints complete private records to the terminal.

```sh
PRIVATE="$HOME/Knott-Tests/private"
mkdir -p "$PRIVATE"
chmod 700 "$PRIVATE"
node knott/applications.mjs inspect-backup "$PRIVATE/source.json"
node knott/applications.mjs inspect-backup "$PRIVATE/source.json" --string formation-profiles
```

4. Create `selection.json` in the private directory. Use exact String keys and stored `id` values from inspection, not the labels. Example only:

```json
[
  {"string":"formation-profiles","id":"profile-a"}
]
```

If the source Knot references another record, explicitly include that record too, e.g. `{"string":"categories","id":"sample-category"}`. No implicit dependency expansion. Selected Knots are copied whole, including private values, not filtered by presentation or Field visibility. Unselected Knots and provenance are excluded; literal schema defaults and saved Weave definitions remain included and must also be reviewed. Media/assets are not copied by this neutral runtime publication.

5. Create and inspect the selected export (choose unused filenames):

```sh
node knott/applications.mjs select-fabric "$PRIVATE/source.json" "$PRIVATE/selection.json" "$PRIVATE/selected.json"
node knott/applications.mjs inspect-backup "$PRIVATE/selected.json"
node knott/applications.mjs inspect-backup "$PRIVATE/selected.json" --string formation-profiles
node knott/applications.mjs review-fabric "$PRIVATE/selected.json" 'Formation Journal'
```

The review lists the exact selected String/Knot identities and count. Open the private selected JSON to verify all its data and definitions. Missing, invalid or duplicate selections refuse; a selection missing a required Reference dependency refuses without writing an output file. No unselected source data or provenance should be present. The original Storage action continues exporting no records.

6. Copy the review token and publish to a new directory outside Knott (parent must exist):

```sh
node knott/applications.mjs publish-fabric "$PRIVATE/selected.json" 'Formation Journal' "$HOME/Knott-Tests/FormationJournal" --review 'PASTE_REVIEW_TOKEN'
node knott/applications.mjs verify "$HOME/Knott-Tests/FormationJournal"
cd "$HOME/Knott-Tests/FormationJournal"
npm run dev -- --port 8801
```

Use a new unused port if 8801 has ever held another test app. Open `http://localhost:8801/knott/apps/fabric/`. The chosen profile is available in the Input; the source journal is empty unless intentionally selected. Create a new entry. Open Knott and confirm the same application's dataset contains the new entry, not the source's private journal. Refresh, check persistence, prepare offline access while online, stop the server and reload/record a fictional entry if the browser supports Web Locks. Remove the test shell when finished; do not clear site data. The initial seed is served on loopback and is not cached. Never expose the directory remotely or commit private JSON. Published packages are independent, not in-place updates.

## B. Relational removal acceptance

In the source local device context, create two Formation entries sharing one sequence. Open one in Workbench → record menu → Delete. Review and cancel; both remain. Remove the first entry, then review the last entry: confirmation states the sequence will no longer exist. Confirm and verify the highest value is available again; other groups do not renumber. Try deleting a Formation profile referenced by surviving entries. Confirmation identifies inbound stored References (direct, Structured list or recorded Formation child), and current validation refuses the deletion. No automatic Reference removal, cascade or historical rewrite. In a Git-backed repository the existing single and bulk deletion interactions provide the same warning; deletions remain staged. This is a read-only dependency preview, not a proof of an immutable whole-project review; adapters revalidate at write time. It does not enumerate every derived Weave, Markdown link or external site URL. Warning-only deletion of dangling References remains deferred.

## C. Independent sequence recovery

The normal sync engine still refuses semantic conflicts. This private terminal workflow requires three complete exported backups with identical project identity, schemas, configuration and saved definitions: an actual common ancestor, local branch, incoming branch. The ancestor must be retained before divergence; it is not inferred or authenticated from a sync receipt. Do not use arbitrary older backups. Only independently allocated groups, with new member Knot identities absent from the ancestor and the opposite branch, are eligible. The workflow refuses ordinary same-record conflicts, established/shared grouping collisions, incompatible definition changes or unrelated invalid records. It does not alter or reconnect a live paired device.

For deterministic automated acceptance, run `node --test knott/tests/relational-integrity.test.js`. It creates two separate simulated IndexedDB adapters from the same fictional baseline, allocates colliding groups, verifies ordinary reconciliation refusal, tests both recovery choices and verifies a different retained Formation can only be separated. No actual health or game data used.

For a terminal recovery, place `base.json`, `local.json`, `incoming.json` outside the checkout. Each must be a complete backup of the same project, with base the actual common ancestor. Keep untouched originals. From the checkout:

```sh
PRIVATE="$HOME/Knott-Tests/private"
node knott/applications.mjs review-sequences "$PRIVATE/base.json" "$PRIVATE/local.json" "$PRIVATE/incoming.json"
```

Review output lists each conflict ID, String, Field, scope, displayed number, member IDs on each branch, whether combining is compatible in isolation and the proposed separation number. Make a private `decisions.json` with exactly one `{ "id": <exact conflict id string>, "action": "separate" }` or `"combine"` for every conflict. Use the exact JSON string from review, including escaped quotes. Separation retains local numbering and assigns the incoming group the next value in scope. Combination retains the local group identity and number, and changes all incoming members to it. All Formation values and snapshots remain untouched; the normal three-way merger still applies unrelated non-conflicting record changes. The entire result is validated; compatible individual choices can still fail together. No output file on failure. Token binds the exact three input backups. Choose a new output file:

```sh
node knott/applications.mjs resolve-sequences "$PRIVATE/base.json" "$PRIVATE/local.json" "$PRIVATE/incoming.json" "$PRIVATE/decisions.json" "$PRIVATE/recovered.json" --review 'PASTE_REVIEW_TOKEN'
node knott/applications.mjs inspect-backup "$PRIVATE/recovered.json"
```

Inspect the recovered backup, compare all affected entries and retain originals. It is a recovery candidate, not a new sync receipt. There is no automatic adoption into a paired device, server replacement or live conflict UI; use the established separate-dataset recovery tooling only in an isolated test, and do not overwrite a live database.

## Remaining gates

Warning-only direct Reference deletion and its representation across all persistence adapters; authenticated connected application authoring and definition distribution; live reviewed sequence reconciliation; production publication and themes; contextual Chain writes; general Input initialization; cross-Fabric acceptance. No public release/catalogue update.
