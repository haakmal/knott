# Knott 1.6 alpha — clean acceptance run

**Baseline:** 1.6.0-alpha.4.10. This guide covers alpha.1–4.3 in sections 0–8, and alpha.4.4–4.9 through the linked cross-Fabric guide. Run both before Vitals. All data is fictional. The theme is neutral; Vitals is not deployed or upgraded. Connected structural evolution is a separate fixture, not connected authoring of the published application.

## 0 — Prepare an isolated environment

Use Node 24 and a recent browser with IndexedDB, Web Locks and service workers. Use a new browser profile for the main run. For the connected exercise, use two separate profiles (or different browsers). Two ordinary tabs share IndexedDB and are not two devices. Keep origins exact (`localhost` is not `127.0.0.1`). Suggested ports:

| Context | Origin | Data |
|---|---|---|
| Clean source Workbench, local device authoring, local application fixture | http://localhost:8800 | Fictional browser records / repository drafts, separate contexts |
| Independently published Fabric | http://localhost:8801 | Fresh application project in IndexedDB |
| Connected structural test | http://127.0.0.1:8792 | Two browser databases and a new private SQLite fixture |

Use unused ports. If any have been used for earlier tests in the selected browser profile, choose a new unused port/profile and consistently substitute the URLs. Do not use your current 8000 origin, existing Vitals URL, old fixture database or homelab. Do not clear site data. Stop only the particular test server when instructed.

Download `knott-1.6.0-alpha.4.10-clean-starter.tar` and `SHA256SUMS.txt` from the alpha.4.10 Library folder. On Linux verify the archive from Downloads with `grep '  knott-1.6.0-alpha.4.10-clean-starter.tar$' SHA256SUMS.txt | sha256sum -c -`; on macOS replace `sha256sum -c -` with `shasum -a 256 -c -`. Use a new folder:

```sh
mkdir -p "$HOME/Knott-Tests"
test ! -e "$HOME/Knott-Tests/Knott-1.6-alpha410-clean" && tar -xf "$HOME/Downloads/knott-1.6.0-alpha.4.10-clean-starter.tar" -C "$HOME/Knott-Tests"
cd "$HOME/Knott-Tests/Knott-1.6-alpha410-clean"
cat knott/version.json
nvm use
node -v
npm run check
```

If `nvm use` reports Node 24 missing, run `nvm install` from this directory then `nvm use`. No npm dependencies are required. If the folder already exists, stop; choose a new parent folder rather than overlaying it. Confirm version alpha.4.10 and every automated test passes. `npm run check` also builds an isolated project-prefix site, not your live collection.

Optional local Git baseline (no remote, no public release):

```sh
git init -b main
git add .
git commit -m "Clean Knott 1.6 alpha acceptance baseline"
```

Run:

```sh
npm run dev -- --port 8800
```

Keep this terminal open. A browser used for the test must be on the same computer.

## 1 — Repository context and interface (alpha.1)

Open http://localhost:8800/knott/ without any query. This clean starter is based on the illustrative Recipe Book project; that is just the ordinary repository test, not the application theme.

1. Confirm the status bar reports Knott 1.6.0-alpha.4.10. Browse Recipes and Ingredients; switch Table/List, search, sort, inspect Fields and a Knot's Source.
2. Change a harmless recipe title to `Fictional draft test`. Save draft. Reload and reopen; the unfinished edit is still a browser draft. Mark ready, then confirm that a pending change exists. Do not connect GitHub or commit/publish through Workbench. In Settings > Repository use Discard saved drafts after reviewing the confirmation (and discard the test unfinished draft if still present). Verify the original recipe title returns. `git status --short` in another terminal should still be clean if you made the baseline commit.
3. Open Loom, inspect an existing Weave and preview; open Fabric and Settings. Verify the ordinary repository editors and publication controls are still available. Storage should report Repository with setup/backup inspection actions. Verify opening it stages no changes.
4. Test Settings spacing, grouped sections, controls and focus; light/dark, comfortable/compact, Basic/Advanced, and narrow responsive layout. Settings > Preferences/Accessibility apply locally; return to settings you prefer.
5. Optional actual source build: in another terminal in the clean directory run `npm run publish:site -- --base-url http://localhost:8800/`. Confirm the build produces recipe pages. `dist` is output, not a source editor. No GitHub publication is needed.

**Pass:** same authoring workflow, no unintended source changes or new visual system.

## 2 — Direct persistent Workbench (alpha.2)

Open http://localhost:8800/knott/?context=device-test in the main test profile. Confirm `Device · Fictional test`. This fixture begins with one Observations Knot (Fictional sample, value 10) and one Categories Knot (Sample category). Repository data is not imported.

Create the following Observations Knot:

| Field | Value |
|---|---|
| Title | Second sample |
| Date | 2026-12-31 (or your chosen fixed test date) |
| Value | 20 |
| Category | Sample category |
| Notes | Fictional direct save |

1. Select **Save**, not Mark ready. Reload and verify exactly two observations with values 10 and 20. Search, sort and switch Table/List, Strings and Source/Form; test Reference selection.
2. Open Second sample, change its Value to 99 without saving; try closing the inspector and cancel the prompt. Verify the unsaved 99 remains in the form and the stored value remains 20. Discard the unfinished edit.
3. Open two ordinary tabs of this same profile at the device URL. In both open Second sample; change Tab A to 21 and Tab B to 22. Save A, then B. B must refuse and retain the unfinished 22. Discard B's edit, reload and verify the stored value 21. Close B.
4. Settings > Storage: export full backup and keep it outside the repository. Verify Preferences, Accessibility, light/dark and density. No Git controls, drafts or repository access should be exposed for direct editing.
5. Return to ordinary `/knott/` and verify the Recipe Book records are unaffected.

**Pass:** two persisted fictional observations (10, 21); no pending Git files. Old forms cannot overwrite newer saved records.

## 3 — Additive local structural evolution (alpha.3)

Return to the device URL. Export a backup before structural changes.

1. String actions > New string. Name `Measurements`, key `measurements`. Create string, cancel the first review and verify the form remains; repeat and confirm. The project reopens. The String initially has a required Title Field.
2. Select Measurements > Fields > New field. Label `Value`, key `value`, type Number, Required Yes. Review and save. Reopen and select Measurements again. Create `Reading A` with value 25. Save, reload and verify it persists.
3. Return to Observations > Fields > New field. Label `Context`, key `context`, type Text, optional. Existing populated String must not offer a required new Field. Cancel the first review, then confirm. Reload and inspect the original observations: 10 and 21 remain, new Context is empty, reference values retained.
4. Stale schema test: keep an unsaved edit of Second sample open in Tab B. In Tab A append optional Text Field `location` (Location) to Observations; review and confirm. Return to B and attempt Save. It must refuse, retaining unfinished input. Discard only that input and reopen to see the new Field. Do not delete the database. Close B.
5. In the Measurements schema, optionally append an optional Reference Field `category` pointing to Categories. Choose valid Reference target/Field in the existing editor. Existing Reading A remains intact. Avoid configuring a default that refers to a particular record; the published package will be empty.
6. Export another full backup. Inspect it locally through the normal repository Storage > Inspect application backup or terminal `node knott/applications.mjs inspect-backup /absolute/path/to/backup.json`. No write. Check three Strings (Observations, Categories, Measurements) and three observation/measurement Knots plus the Category Knot. Earlier backups are still available. Backup restores are seed-only APIs; no overwrite/restore UI is promised here.

**Pass:** existing records, IDs and reference information preserved; new String and Field available without editing files.

## 4 — Saved operations in Loom (alpha.4)

Using the same device project, switch to Loom. Use **Advanced** to expose all supported authoring choices. Create and save these Weaves (names can differ; keep them identifiable):

| Name | Type | Source | Configuration |
|---|---|---|---|
| Measurement count | Counter | Measurements | No conditions |
| Record measurement | Input | Measurements | Control Form, Action Add knot, include required Title and Value (optional fields as desired) |
| Measurement log | Filtered list | Measurements | No conditions, primary Title, display Value if available |
| Observation count | Counter | Observations | No conditions |

Preview only; the Input preview must not create a real record. Measurement count should be 1. Save each definition, reload and confirm all persist. In Workbench create Reading B with value 30. Return to Loom: Measurement count becomes 2. Use Observations Counter (2) as another independent source.

In Advanced, open Chains, create `Measurement chain`; Add stage > Add saved Weave and choose saved Measurement count (a read stage). Save and preview; verify a read result, no new record. Reload and verify the Chain persists. If you test write stages, use only fictional records and explicitly confirm writes. Watcher Chains are not supported in the local application runtime; do not place one in the application.

Concurrent Weave test: in two ordinary tabs open Measurement count. Rename in A to `Total measurements`, save; rename in B to `Stale count`, attempt Save. B must refuse and retain the form. Discard B's input and reopen. Keep the saved `Total measurements` definition. Close B.

Make an unsaved change in Loom, switch to Workbench, attempt to create a new String or append another Field. Save must be blocked while Loom has unfinished changes. Resolve/discard the unfinished changes; cancel the structural form if not needed. Export full backup. No repo drafts or new record events from definition-only changes.

**Pass:** authored Weaves and Chain survive reload, use user-authored Strings and cannot silently overwrite newer definitions.

## 5 — Composition through Fabric (alpha.4.1)

Open Fabric on the same device. Create the following Pages, selecting Neutral (no installed theme layout):

| Page | Path | Type | Main content |
|---|---|---|---|
| Entry | entry | Composed | Record measurement, Total measurements, in this order |
| History | history | Composed | Measurement log, Total measurements |
| Summary | summary | Interaction | Measurement chain (one main component) |

For each New Page, specify title and path, choose the Page type, then select a saved Weave/Chain in the component picker and Add. Use existing reorder buttons and Preview, then Edit > Save Page. Cancel the first review, confirm on the second. Each successful configuration save reopens the project; return to Fabric, select the saved Page and verify ordered placements. Interaction Pages accept exactly one main placement.

Fabric > Navigation: create managed navigation, add Page destinations Entry, History, Summary, ordered as above; Save Navigation, confirm and reopen. If no navigation is configured, saved Page order is used. Do not add external or String destinations for this publication.

In Advanced, Fabric > Threads > New Thread. Name `Larger measurements`, source Measurements, condition Value greater than or equal to 25. Save Threads and reopen. Choose History and assign Larger measurements as its Page Thread; use the component's Use Page Thread checkbox for the compatible Measurement log (leave Total measurements unconnected for an all-record count). Save/reopen and inspect Preview. Counter connection is optional. Add a low-value test record later to distinguish the filter.

Protection: leave an unsaved Knot edit in Workbench and attempt a Page save; it must be blocked. Resolve the Knot edit then retry. Leave an unsaved Fabric form and try a Workbench structural change; this must also be blocked. Resolve both forms. Test stale Page configuration by opening the same Page in two tabs, saving in A and trying to save in B; B must reject without losing its form. Restore the intended title/order and close B. Export backup.

**Pass:** existing Pages, Threads, navigation and saved definitions persist. No record writes from composition changes.

## 6 — Application using the same dataset (alpha.4.2)

Settings > Storage > Open application Fabric, or http://localhost:8800/knott/tests/device-fabric/ . This is the same browser dataset; there is no package copy yet.

1. Entry shows the two authored components. Record `Reading C` = 40 and save. Counter changes from 2 to 3. History lists the reading; Summary runs the authored read-only Chain. Page navigation may prompt conservatively after any form/button interaction, even after a successful save. Complete the recording before leaving.
2. Record `Reading D` = 5. All-record Counter is 4; connected Measurement log in History excludes the 5 if its Page Thread was configured. Reload and verify the record count. Use Open Knott (reload Workbench if it was already open), select Measurements, see 25, 30, 40, 5. No Git changes.
3. Leave the application open. In another tab rename Total measurements to `All measurements` in Loom and Save. Attempt a recording with the stale app; it must refuse and ask to reopen. Reload app, verify updated definition, record only if desired. The app needs Web Locks for writes; if unavailable, use a compatible browser. If there was a legitimate partial save, inspect Workbench before retrying.
4. Offline: with server running, select Prepare offline access. Wait until `Offline shell ready`; reopen the exact app address if necessary. Optional browser Install/Add to Home Screen. Stop only the 8800 server (Ctrl+C). Reload the exact application URL and navigate. Save `Reading offline` = 35, reload, verify persistence. Restart `npm run dev -- --port 8800`. Use Open Knott and verify the offline Knot. Authoring itself is not cached. Remove offline shell and close the test app; keep IndexedDB.

**Pass:** Input writes to existing dataset, all-record Counter updates, authored Pages work offline, stale definitions refuse, authoring sees new records.

## 7 — Independent application publication (alpha.4.3)

Keep 8800 running. Resolve unfinished edits. In the device context Settings > Storage, Export backup, then **Export application definitions**. The latter produces `knott-fabric.definitions.json` (browser may append a number to its filename). Save it outside the repository. It excludes all Knots, provenance and unsaved edits, but definition literals, Field defaults and labels may themselves contain private information: inspect before sharing. Use only fictional data. Ensure there is at least one compatible composed/interaction Page; no source Content/Collection Pages, installed theme layout, external/String navigation or placed Watcher Chain.

From a terminal at the clean Knott root:

```sh
DEFS="$HOME/Downloads/knott-fabric.definitions.json"
node knott/applications.mjs inspect-backup "$DEFS"
node knott/applications.mjs review-fabric "$DEFS" "Measurement Journal"
```

The first summary should report zero records in every String; the second shows Pages, navigation, local-device storage, `records: 0` and a `reviewToken`. Use the actual downloaded filename if it differs. Copy the review token exactly:

```sh
node knott/applications.mjs publish-fabric "$DEFS" "Measurement Journal" "$HOME/Knott-Tests/Measurement-Journal" --review 'PASTE_REVIEW_TOKEN'
node knott/applications.mjs verify "$HOME/Knott-Tests/Measurement-Journal"
```

Expect `valid: true` and no modified manifest entries. If output already exists, stop; never overwrite. A changed file or name invalidates review. A full record backup refuses publication. This is a new local publication, not an in-place migration, and its manifest compares package bytes (not a remote signature).

In a second terminal:

```sh
cd "$HOME/Knott-Tests/Measurement-Journal"
node -v
npm run dev -- --port 8801
```

Open http://localhost:8801/knott/apps/fabric/ in the same main browser profile. This is a distinct origin and a generated project key. First launch requires the server; it seeds the definitions once. All original source recordings are absent. All Strings, Fields, Weaves, Chain, Pages and Navigation are present. Measurement Counter should be zero.

1. Record `Published reading` = 50 and verify Counter 1. (If a required Reference Field was configured, first Open Knott and author the target Knot. No initial reference records were copied.) Reload app: record persists.
2. Select Open Knott. Confirm `Device · Application`, no repository controls, same Strings/Fields, the new Knot with value 50. In Workbench create one more Measurement (`Authored reading` = 60); reload app and verify count 2. Use Loom and Fabric in this published application and confirm earlier definitions/placements are editable. Settings > Storage has application link and backup/export actions using existing layout. Check theme, density, narrow view and keyboard focus.
3. Extend the **published application**: Workbench New string `Notes` (`notes`); default Title, optional Text Area Field `note`. Save each change/reopen. Add an Input Weave `Record note` and Counter `Note count` using Notes; in Fabric add both to Entry or a new Composed Page and add Navigation if needed. Reopen the application, record a fictional note, verify Note count and open Workbench to inspect it. No source-code change or republish is needed for this local project. The original 8800 source does NOT acquire Notes or the new application records.
4. In the published application select Prepare offline access; repeat the stop/reload/record/restart test using only the 8801 service. Original 8800 source remains accessible. Reopen at the same origin to verify saved changes survive; the package's seed must never reset the project. Remove offline shell when finished. Verify `node knott/applications.mjs verify ...` again from the source checkout: browser edits don't change package files.
5. Export a full backup from published Workbench to a private location outside the source/package. The full backup includes recorded data, definitions and configuration. Export application definitions again if you want a *new empty publication*; not an update to the existing application. Do not use package export as data backup.

**Pass:** independent empty publication, same authoring tools and data within it, no changes to source, no record loss on reopening. This is loopback-only, not a protected remote service. Do not reverse-proxy or transfer to homelab.

## 8 — Connected structural evolution (alpha.3.1)

This exercise is separate because the new published Fabric is not yet connected. Use two independent fresh profiles/browser datasets. Do not pair the 8800/8801 project with this server. Open a third terminal at the clean Knott root, use Node 24:

```sh
DATA="$HOME/.local/share/knott-1.6-clean-connected-$(date +%Y%m%d-%H%M%S)"
mkdir -m 700 -p "$DATA"
(umask 077; node -e 'console.log(require("node:crypto").randomBytes(32).toString("hex"))' > "$DATA/token")
export KNOTT_STORAGE_TOKEN="$(cat "$DATA/token")"
printf 'Test directory: %s\n' "$DATA"
node knott/server/structure-test.mjs serve --db "$DATA/fictional.sqlite" --port 8792
```

Keep this terminal and its `$DATA` variable for all subsequent commands. In both independent browsers open http://127.0.0.1:8792/knott/tests/connected-structure/ . Enter the same fictional token (from the private file; use another terminal to `cat` the printed directory's `token` file). Do not enter a real Vitals token. This fixture is one-shot; fresh SQLite directory AND fresh browser origin/profile are required to repeat.

| Step | Browser | Action | Expected |
|---|---|---|---|
| 1 | A | Synchronise empty project | Paired |
| 2 | A | Save Sample 10, Synchronise | Server has 10 |
| 3 | B | Adopt into unused device | B receives 10 |
| 4 | B | Save 20, do NOT synchronise | B has 10,20 |
| 5 | A | Save 30, Synchronise | A/server have 10,30 |
| 6 | Both | Export backup | Independent snapshots |

Stop only the 8792 service with Ctrl+C; keep both browser pages open. Review server change:

```sh
node knott/server/structure-test.mjs review --db "$DATA/fictional.sqlite"
```

Expect new String `additional`, optional Field `samples.context`, retained 2 Knots and a `reviewToken`. Copy token and apply:

```sh
node knott/server/structure-test.mjs apply --db "$DATA/fictional.sqlite" --review 'PASTE_REVIEW_TOKEN'
node knott/server/structure-test.mjs serve --db "$DATA/fictional.sqlite" --port 8792
```

Confirm the private pre-change backup path printed by apply; automated tests verify server identity preservation. Stop service before review/apply; do not remove an active lock manually.

- A: ordinary Synchronise should refuse differing definitions. Review server definitions, Apply and reopen. Select Additional observations; save 40, Synchronise.
- B: Review server definitions. Expect 2 local, 3 server, 4 reconciled Knots. Cancel first; 10 and 20 remain. Review again, Apply and reopen, Synchronise. A: Synchronise.
- Both should now show Samples 10, 20, 30 and Additional observations 40 (order may differ), 2 Strings, 4 Knots. Inspect both Strings using selector. Add another Samples record with Context `After extension`; sync A then B and confirm Context arrives.
- Optional same-record conflict requires a fresh fixture or two independently modified copies of the same existing record through test APIs (this browser fixture only creates records). Automated connected-structure and device-sync tests cover conflicting record edits, pending receipts, invalid/review-stale changes, server identity and failed transactions. Do not manually edit SQLite or IndexedDB to manufacture a conflict.

**Pass:** older offline record 20 survives, new record 40 and extended definitions arrive, and no real data is involved. New-device pairing against an already evolved server and distributed saved Weave/Fabric authority are NOT covered by this fixture.

## 9 — Contextual Fields, Loom and cross-Fabric acceptance (alpha.4.4–4.10)

Continue with [Cross-Fabric acceptance](cross-fabric-acceptance.md). Use its separate fresh origins 8802–8807 and build the game journal, preparation journal and neutral observation journal from scratch. Keep the earlier 8800/8801 data separate. This tests the new Field types, bindings, session continuity, Formation snapshots, contextual Input and read Weaves, selected-source publication, offline recording, relational warnings and backup recovery. Complete the three scenarios before closeout.

## 10 — Stable regression and closeout

From clean source root, verify `node knott/applications.mjs list` reports Vitals 01.0 / core 1.5.0. Optionally generate a separate untouched reference (new directory outside source):

```sh
node knott/applications.mjs create vitals "$HOME/Knott-Tests/Vitals-stable-reference"
node knott/applications.mjs verify "$HOME/Knott-Tests/Vitals-stable-reference"
```

Expect 74 verified files; do not deploy it. `npm run check` once more if desired. Stop each test service, remove offline shells while online, close test tabs, retain private backups. Do not clear site data. `git status --short` should show no unintended source edits (dist is ignored; if you saved a file into the repo move it outside). If any check fails, record version, exact origin, browser, test step, expected vs actual and console error; do not include private credentials or real health information. Keep isolated datasets for debugging.

| Gate | Acceptance evidence |
|---|---|
| 1.6 alpha.1 | repository parity, Storage UI consistency |
| alpha.2 | direct device record saves, stale and unfinished edits |
| alpha.3 | reviewed additive structure with preserved records |
| alpha.3.1 | two-device structural reconciliation with offline records |
| alpha.4 | durable saved Weaves and Chains, stale definition protection |
| alpha.4.1 | existing Fabric Page/Navigation/Thread composition |
| alpha.4.2 | shared live Input/Counter, local offline app, stale definition refusal |
| alpha.4.3 | reviewed definition-only publication, independent dataset, Open Knott and extension inside published app |
| alpha.4.4–4.10 | contextual Fields, Loom, selective publication and cross-Fabric guide |

### Limits before Vitals

This is a local neutral application checkpoint; not production Vitals. No theme-specific application component registry, connected definition distribution, live protected remote authoring, new-device pairing against evolved definitions, destructive schema migrations, atomic bulk writes or production Page routing are supplied. Local application authoring is reachable by any user/process with access to that browser/origin; loopback is not authentication. Keep devices and disk/backups private. No clinical interpretation. The Vitals theme can be prototyped on this architecture, but live migration requires the remaining security/connected/recovery gates.
