# Knott 1.6.0-alpha.4.10 — cross-Fabric acceptance

**Purpose:** validate the entire contextual architecture, not three hardcoded apps. This guide follows `docs/acceptance-1.6.md` (alpha.1–4.3 and connected alpha.3.1). Everything is fictional. The three applications use the existing neutral Fabric, not the installed Boardgame Shelf, Recipe Book or Vitals themes. No real data, GitHub publication, remote exposure, production migration or existing test database is required. Use Node 24 and a recent browser with Web Locks, IndexedDB and service workers.

## 1. Prepare

From the alpha.4.10 clean root, run `npm run check`. The three additional integrated tests exercise representative repeating and single groups in the actual generated neutral runtime; the manual games exercise adds territories and cards and checks visual layout. Run the automated tests directly:

```sh
node --test --test-name-pattern='cross-Fabric acceptance' knott/tests/input-weaves.test.js
```

Start a fresh local source on port 8802 (choose a different unused port if needed). Use a fresh browser profile and a separate source origin for each domain: 8802 for games, 8806 for recipes, and 8807 for observations. Retain each exact origin throughout its exercise. Keep all JSON backups outside the checkout. New directories must not already exist. The source fixture begins with fictional Observations and Categories; do not delete them.

```sh
npm run dev -- --port 8802
```

Open http://localhost:8802/knott/?context=device-test . Set authoring level to Advanced via existing Settings. Save each reviewed additive String/Field change and reopen when prompted. Use lowercase keys below (underscores, not display labels). Configure source Fields before dependent Fields. For all three scenarios, work in the existing Workbench, Loom and Fabric; no manual YAML or application source edits.

### Foundation checks (alpha.4.4–4.5)

Follow `docs/field-bindings.md` sections Fictional acceptance test 1–5, then `docs/incrementing-fields.md` for the basic sequence tests. Those guides describe historical checkpoints; do not install older updates, and disregard their statements that contextual create Input is not yet supported. Their purpose is to verify ordinary bound Number/Select/list Fields, source edit refusal, zero and stale input, string-scoped sequences, independent Reference scope, reuse, deletion of highest and intermediate values, and reopening. For scoped sequences, keep the Reference and allocated session read-only on existing records. Use the current 8802 origin throughout.

## 2. Game journal — create the source in Workbench

Create `Journal games` (`journal_games`) with the default Title plus these Fields. This is a disposable source, not your existing Games or Plays collections.

| Label | Key | Type / configuration |
|---|---|---|
| Maximum players | `capacity` | Number, whole numbers, minimum 0 |
| Factions | `choices` | List |
| Play state formation | `definition` | Formation, Define within each Knot |

Create Risk Legacy with capacity 3 and fictional choices Faction A, Faction B, Faction C (one list item per line). Add repeatable grouping Players, maximum instances bound to Capacity (the Field label is Maximum players), no minimum. Child Fields: Player (`player`, Text required), Faction (`faction`, Select, options bound to Factions), Armies (`armies`, Number, minimum 0, whole numbers). Do not use a separate Players String. Add a repeatable Territories grouping with Territory (`territory`, Text), Controller (`controller`, Text), Army count (`count`, Number minimum 0). Add a repeatable Cards in hand grouping with Player (Text), Card (Text) and Quantity (Number, minimum 0). Add a single Round state grouping with Round (`round`, Number) and Notes (`notes`, Markdown). Optional groups may be empty; the single group has one instance. The labels and keys are authored, not prescribed by Knott. Use fictional labels/values, not a game rules engine. Save and reopen.

Create Arkham Horror with capacity 4, no required list values. Define a single grouping Investigator state containing Player (Text), Character (Text), Sanity (Number minimum 0), Completed (Boolean). Save. Risk Legacy retains its unrelated formation. Add a third source called `EXCLUDED PRIVATE GAME` with no formation, for the selective-publication test.

## 3. Game journal — recording String

Create `Play State` (`play_states`) with Title, followed by:

| Label | Key | Type / configuration |
|---|---|---|
| Game | `game` | Reference → Journal games; required |
| Session | `session` | Incrementing, required, scope Game, start 1, step 1, allow reuse |
| Checkpoint order | `ordinal` | Number, whole numbers, optional |
| State | `state` | Formation, required, source Game → Play state formation |

Date/time are not mandatory. Checkpoint order is an intentionally authored Field, not a built-in timestamp. No new Play collection is necessary for this journal; existing Plays elsewhere are untouched. If a Play later needs independent metadata it can still be modelled separately.

Workbench: create `A First`, choose Risk Legacy, new session, order 1; Load formation. Add two Players (Alex / Faction A / 0, Sam / Faction B / 4); add any fictional territory state (e.g. Territory A / Alex / 1) and card (Alex / Card A / 1), set Round 1. Save. Create `B First`, choose Arkham Horror; Load formation and confirm entirely different Fields. Enter Sanity 0 and Completed false, save. Reopen both. Check the Number, Select, repetition controls and historical snapshot. These are *source* entries, not the published journal. They must not appear in the selected publication.

## 4. Shared Loom and Fabric workflow (applies to all three domains)

In Loom create a create Form Input (Add knot) on the recording String, including Title, controlling Reference, Incrementing Field, Checkpoint order and State. In Advanced authoring set Continue sequence to Checkpoint order — latest first. Preview: complete a valid form, Check input, verify no new Knot.

Create and save the following Weaves (use the domain-specific names in Sections 2, 5, 6):

| Name (prefix with domain if needed) | Type | Configuration |
|---|---|---|
| Record state | Input | Form, Add knot, all five Fields, Continue sequence: Checkpoint order |
| Entry count | Counter | Count Knots |
| Group count | Counter | Count distinct Session/Batch/Period |
| History | Filtered list | Group by Session/Batch/Period |
| Total | Aggregate | Sum, explicit numerical Formation operand from first source Knot |
| Matching | Filtered list | Advanced Formation condition on that same operand, >= 3 |

Formation operands are discovered from recorded resolved snapshots, not from labels alone. Create the two source entries in Workbench before configuring Total and Matching. Select the first source's Players → Armies (or the corresponding group/measure below). Existing ordinary filters/Threads can be used as well. Do not bind a Weave to explicit selected record IDs if the intention is to show new journal records.

In Fabric create a neutral Composed Page with the six Weaves in Main content. Add a Navigation link. Save/review/reopen. Ensure any other source pages in this project are supported neutral Composed/Interaction Pages and all navigation is to existing Pages. For each domain, retain its own source authoring origin and use distinct Weave names. Preview and reopen local application through Settings > Storage. Check no new layout system or manual code is needed.

### Selective publication (repeat for each domain)

After saving a domain's Page and Weaves, export a **full backup** via Settings > Storage to a private directory. Select only its two source Knots (no journal entries). Export application definitions separately and inspect to confirm zero records. The selected export retains that source project's saved schemas, Weaves and Pages but only the chosen two source records. Test the current domain's Page. Author each domain on its separate fresh source origin (8802, 8806, 8807). Use a distinct unused output path and origin per app. Do not commit any private file.

```sh
PRIVATE="$HOME/Knott-Tests/cross-fabric-private"
mkdir -p "$PRIVATE"
chmod 700 "$PRIVATE"
# Save the browser backup to $PRIVATE/game-source.json first.
node knott/applications.mjs inspect-backup "$PRIVATE/game-source.json"
node knott/applications.mjs inspect-backup "$PRIVATE/game-source.json" --string journal_games
```

Use the exact printed IDs in `$PRIVATE/game-selection.json`:

```json
[{"string":"journal_games","id":"REPLACE_WITH_RISK_ID"},{"string":"journal_games","id":"REPLACE_WITH_ARKHAM_ID"}]
```

```sh
node knott/applications.mjs select-fabric "$PRIVATE/game-source.json" "$PRIVATE/game-selection.json" "$PRIVATE/game-selected.json"
node knott/applications.mjs inspect-backup "$PRIVATE/game-selected.json"
node knott/applications.mjs review-fabric "$PRIVATE/game-selected.json" 'Game Journal'
node knott/applications.mjs publish-fabric "$PRIVATE/game-selected.json" 'Game Journal' "$HOME/Knott-Tests/Game-Journal-410" --review 'PASTE_REVIEW_TOKEN'
node knott/applications.mjs verify "$HOME/Knott-Tests/Game-Journal-410"
```

Review all complete selected record values and definitions. Count = 2, journal count = 0; neither the private source nor original entries are present. If a source has required dependencies, include them explicitly; the tool refuses an incomplete selection. Seed and backup are private unencrypted JSON. Start in a second terminal:

```sh
cd "$HOME/Knott-Tests/Game-Journal-410"
npm run dev -- --port 8803
```

Open http://localhost:8803/knott/apps/fabric/ and choose the authored journal Page. Record the four test entries below using Input (not Workbench), clicking New entry after a save. Use actual next sequence numbers if not empty; if first launch is not empty, stop and use a new unused origin/destination. Open Knott in the published app when changing a source. Do not edit the package files. Reopen the application after any Loom/Fabric definition change.

| Entry | Source | Sequence | Order | Numerical values |
|---|---|---|---|---|
| First | first | New (1) | 1 | 0, 4 (two repeated instances) |
| Continued | first | Reuse 1 | 2 | Copied 0, 4; edit 4 to 2 |
| New group | first | New (2) | 1 | None (empty repeatable group) |
| Other | second | New (1) | 1 | 0 in its different group, Boolean false |

Fill other required values. Between First and Continued, change the *published application's* source capacity to 1 and remove the first Select option. Existing entry retains both instances and old options. Continued inherits its original formation and auto-copies the uniquely latest compatible values; new group loads the revised formation and starts empty. Original First unchanged. New group's capacity = 1. Other uses the second formation independently. Verify Entry count 4, Group count 3, Sum 6 (four numerical instances 0,4,0,2), Matching returns First only, History groups 2+1+1. Mean = 1.5, median = 1, min = 0, max = 4. The other numerical Field does not contribute. A missing measure is not zero. If applying condition >=3 to the Aggregate, the whole matching Knot contributes 0 and 4 (sum 4), not only matching instances. Test duplicate highest order after verifying totals; automatic continuation requires manual selection. New sequence never inherits old values. Save and reload; export backup. Verify original source retains its own records and definitions.

## 5. Recipe Book scenario — preparation batches

From the clean checkout start a new source server with `npm run dev -- --port 8806`; open http://localhost:8806/knott/?context=device-test in the test profile. Repeat Sections 2–4 with a new source `Recipe profiles` (`recipe_profiles`): Title, Capacity (`capacity`, Number min 0 whole), Methods (`choices`, List), Preparation formation (`definition`, Formation). Create Sourdough with capacity 3, Methods Mix, Fold, Rest. Repeatable group Dough readings: Stage (`stage`, Text required), Method (`method`, Select bound to Methods), Temperature (`temperature`, Number min 0). Bind group max to Capacity. Create Espresso with single Extraction group: Yield (`yield`, Number), Completed (Boolean). Add `EXCLUDED PRIVATE RECIPE`. Use synthetic numbers only; 0,4,2 are test readings, not recipe instructions. Optional additional ordinary Number target hydration and separate actual reading illustrate fixed/bound values; not required for totals.

Create `Preparations` (`preparations`) with Title, Recipe (`recipe`, Reference to recipe_profiles required), Batch (`batch`, Incrementing scoped to Recipe, reuse), Checkpoint order (`ordinal` Number optional), State (`state`, Formation source Recipe → Preparation formation required). Workbench create source entries for both definitions. Author Weaves per Section 4, select Sourdough → Dough readings → Temperature for Total/Matching; Group by Batch. Use names `Preparation journal` and `Preparation history`. Select only the two recipe source Knots, substituting filenames `recipe-source.json`, `recipe-selection.json`, `recipe-selected.json`, String key `recipe_profiles`, name `Preparation Journal`, destination `$HOME/Knott-Tests/Preparation-Journal-410`, port 8804. Same exact four-entry sequence and expected totals from Section 4. No game-specific information appears. Existing Recipe Book project remains unchanged.

## 6. Neutral observation scenario — protocols and periods

From the clean checkout start a new source server with `npm run dev -- --port 8807`; open http://localhost:8807/knott/?context=device-test. Create `Protocols` (`protocols`) with Title, Capacity (`capacity`, Number min 0 whole), Contexts (`choices`, List), Definition (`definition`, Formation). Protocol A capacity 3, Contexts Indoor, Outdoor. Repeatable Samples grouping with Sample (`sample`, Text required), Context (`context`, Select bound to Contexts), Value (`value`, Number min 0), max bound to Capacity. Protocol B single Activity group with Duration (`duration`, Number), Completed (Boolean). Add `EXCLUDED PRIVATE PROTOCOL`.

Create `Observation journal` (`observation_journal`) with Title, Protocol (`protocol`, Reference required), Period (`period`, Incrementing scoped to Protocol, reuse), Checkpoint order (`ordinal`, Number optional), State (`state`, Formation source Protocol → Definition required). Repeat Workbench entries, Weaves, Fabric and selected publication. Measure Protocol A → Samples → Value; Group by Period. Files `observation-source.json`, `observation-selection.json`, `observation-selected.json`; select from `protocols`; application `Observation Journal`, destination `$HOME/Knott-Tests/Observation-Journal-410`, port 8805. Same four-record totals. All readings fictional; no clinical interpretation. This is not Vitals. Demonstrates that the app skin is not prescribing its information types.

## 7. Relational and offline closeout

For each published application, use Prepare offline access while online; after Offline shell ready, stop *only* that application's server; reload same URL and navigate; record a fictional additional continuation. Reopen and verify it persists. Restart service, check Workbench sees the offline record, export backup. Remove offline shell while online before finishing. No native browser install is needed if unavailable. Keep the browser profile and origin; never clear site data. The first launch must be online, and Web Locks is required for app writes. Actual service worker and native UI testing are manual.

In a disposable source project, follow `docs/relational-integrity.md` Section B: remove a member of a group, then cancel and confirm removal of its last member; highest value becomes available again, intermediate gaps remain. Attempt to delete a referenced source; warning reports direct dependencies, existing validation refuses. This is intentionally **not** warning-only deletion. To exercise explicit selection dependencies and separate/combined recovery, run:

```sh
node --test knott/tests/relational-integrity.test.js
```

For a manual backup-based recovery use `docs/relational-integrity.md` Section C with real common-ancestor fictional backups, not guessed ancestry. Recovered backup is separate; no live sync repair. Use the independent connected structural exercise in `docs/acceptance-1.6.md` section 8, not these published apps. Finally check stable Vitals reference and closeout per the original guide. Never test with real Vitals records or token.

## 8. Record results and release gates

| Gate | Manual evidence |
|---|---|
| Existing UI | Fixed controls, disclosure hierarchy, density, keyboard focus, narrow screen |
| Game journal | Two contexts, saved play and separate new play; 4 entries / 3 groups / sum 6 |
| Recipe preparation | Different formations, same existing Weaves; 4 / 3 / 6 |
| Observation journal | Same runtime, 4 / 3 / 6; no clinical assumptions |
| Local publication | Two seed sources only; independent saved records, source unchanged |
| Historical integrity | Retained old limits/options, new sequence uses current formation |
| Offline | Explicit shell preparation, reload/record/reopen and remove |
| Relational | Deletion warnings, dangling references refused; recovery preserves originals |
| Connected | Existing isolated additive structure fixture only |

Record pass/fail, exact origin and browser, steps, expected and actual. This is an acceptance checkpoint, not a production release. Outstanding: warning-only direct Reference deletion, integrated live reviewed sequence reconciliation, connected application authoring and definition distribution, new-device pairing after structural evolution, atomic bulk operations, arbitrary Input copy-from-Knot, contextual Chain Actions, nested/indirect Formation traversal, per-instance aggregation conditions, and installed theme application layouts. Vitals theme can be prototyped locally after acceptance, but cannot replace the live server before security, migration and recovery gates are resolved. No changes to current Boardgame Shelf, Recipe Book or Vitals deployments are included.
