# Project context — application Fabrics

Development checkpoints 1.6.0-alpha.1–2. An application is a deployment of a Fabric, not an additional editor or a new kind of information project. Workbench, Loom and Fabric remain the authoring environment. Theme contracts expose presentation capabilities; Pages and saved Weave placements remain the composition model. Settings and Publishing will eventually govern delivery and persistence separately.

## Audit of existing boundaries

| Area | Reusable implementation | Repository-specific dependency / next step |
| --- | --- | --- |
| Record operations | `core/record-adapter.js`, `core/knott.js`, `core/device-record-adapter.js` | Repository writes stage YAML; device writes are durable transactions. Preserve validation, expected values, reference protection and events. |
| Workbench | `workbench/workbench.js`, `records.js`, `fields.js`, draft and bulk editors | The main controller owns the repository session, drafts, raw YAML writes, structural edits, local login and publish queue. A record adapter alone is not sufficient to mount the editor. Audit each write before substituting a context. Bulk operations need atomicity. |
| Loom | `workbench/loom.js`, `loom-chains.js`, runtime registry | Receives a client; reads/writes saved definition files via `readFile`/`stageFile`. Preview and action execution already use the same record model. Structural definition staging must become portable before device Loom is enabled. |
| Fabric | `workbench/fabric-pages.js`, `core/pages.js`, `core/theme-contract.js`, `core/fabric-regions.js` | Receives a client; edits existing Pages and manifest placements. Extend these mechanisms; no application-specific composition schema. Theme assets currently use reviewed repository paths. |
| Settings | `workbench/site-appearance.js`, `theme-configuration.js`, `configuration.js` | Theme contracts already declare layouts, settings, regions, roles and connections. Configuration edits repository files; do not expose raw project files to the device runtime. |
| Device runtime | `core/device-project.js`, `device-application.js` | Explicitly opened project with fixed config/schema and read-only saved definitions. Runtime can mount Weaves and Chains; authoring setters are deliberately absent. |
| Connected storage | `core/device-sync.js`, `server/storage.mjs` | Device project with optional replica, not a third authoring model. Exact definitions, snapshot CAS, reconciled records and credential checks must remain intact. Structural changes need a reviewed protocol, not an ordinary record sync. |
| Publishing | `core/publishing.js`, `core/site-publisher.js`, `publish.mjs` | Keep Git workflow and application deployment separate from private record storage. Future application publication will use existing Pages, theme contracts and an allowlisted shell. |
| Authoring access | `workbench/local-lock.js`, repository session | Existing local interface gate is not server authorisation. Future connected authoring requires explicit protected capabilities; do not expose a Git token or database to the theme. |

## Context contract

`core/project-context.js` describes an explicitly opened project. It does not open storage, resolve credentials, stage definitions, publish, switch modes or migrate. It does not represent a saved project schema. No browser preference switches the active dataset.

- `repositoryProjectContext({client, projectURL})`: preserves the exact existing repository client as `authoring`. The shared `records` boundary exposes record operations only, and identifies staged writes. Workbench uses the record boundary for its ordinary direct record calls. The exact existing authoring client is still passed to Loom and Fabric and used for structural operations.
- `await deviceProjectContext({project, projectKey})`: accepts the result of `openDeviceProject`, validates identity against its snapshot, exposes the same record boundary, read-only saved definitions, backup and explicit synchronisation. `authoring` is null. It is an opt-in development seam, tested against real adapter code and simulated IndexedDB. Alpha.1 introduced no device authoring UI; alpha.2 reuses the existing Workbench in the explicit fictional context described below.
- `capabilities`: an immutable statement of what the opened context supports, not an authentication decision or a permissions system. Synchronisation availability does not mean that a server is reachable, paired or authorised.
- `identity`: an explicit root URL (repository) or existing device key. No URL credentials, implicit fallback, new storage key or data copy. Device identity is scoped by the existing browser origin; do not compare a device key alone across origins.

Ordinary record consumers can use `context.records` without knowing where a record is stored. Existing editor controllers still require their complete repository client. Alpha.2 separates the ordinary Knot inspector commit from repository-specific staging; structural authoring remains unavailable until a safe transaction and definition protocol exist.

## UI contract

Storage remains in the existing Settings workspace and both authoring levels. Reuse `settings-form-section`, `settings-field-group`, `field`, `structure-actions`, existing button links, icons, muted hints and default focus states. No extra nav, new CSS, cards, bespoke styles or storage-mode toggle. Current project and Device applications are distinct groups. Actions link to the existing setup guide and local-only read-only backup inspector. No live database connection is implied. See [Settings](settings.md) and [Authoring UI](authoring-ui.md).

## Acceptance and sequence

1. Alpha.1: audit, context seam and Settings consistency; keep stable runtime and deployed Vitals unchanged.
2. Alpha.2: move existing editor operations to persistence-independent boundaries, with honest capability restrictions. Never silently write to Git from a device context.
3. Alpha.3: explicit compatible definition evolution with review, backup, cross-device protocol, conflict checks and recovery. No guessed migration or deletion.
4. Alpha.4: existing Fabric Pages, theme settings and publishing support installable delivery. Use theme-declared components rather than domain-specific Strings.
5. Alpha.5: apply Vitals as a theme; Entry, History and Settings are ordinary Pages. Add a new observation via Workbench, Loom and Fabric without modifying the theme's JavaScript for a supported presentation.

Stable Vitals 01.0 reference generation in alpha.1 and alpha.2 is permitted only when every generated file matches the published stable starter manifest. The generated version stays 1.5.0. If any runtime dependency diverges, generation stops; use the stable checkout. No Vitals deployment upgrade is required. Stable browser update discovery retains the 1.5.0 baseline; development increments use checked terminal overlays only.

## 1.6.0-alpha.2 — existing Workbench on device records

This checkpoint moves the ordinary Knot inspector's save operation into `workbench/knot-edit.js`. Both modes use the same record fields, table/list views, search, sorting, reference selection and editing buffer. The repository path still stages an entire YAML collection with its expected file content and opened record; editorial drafts, Mark ready and Git publication remain unchanged. The device path uses the existing adapter's single-record transaction, validates the opened schema, checks all opened and declared field values in the transaction, and patches only changed properties. Newly introduced unrelated metadata is preserved. A missing stored property is not silently converted to null or discarded: property removal through Source is refused in this checkpoint. Form clearing continues to use the existing field value semantics.

### Local acceptance context

Run `npm run dev`, then open `http://localhost:8000/knott/?context=device-test`. This selects only the fixed fictional Observations/Categories fixture, stored under `knott:device:v1:knott-1.6-alpha2-workbench-fixture` at the current browser origin. It does not open the repository client, read Git credentials, contact a server or use Vitals records. The fixture is loopback-only, supplied from the local development tests directory, and excluded from the normal published module graph. Opening this context on a non-loopback host fails closed; there is no fallback to the repository or another device key. Return to `/knott/` without the query to use ordinary repository Workbench. Browser storage is independent by origin; retain the same development port for reload tests.

Use the existing Knot browser, form and Source inspector to create and correct fictional records, switch Strings, search and sort. Save is a direct transaction; no Save draft or Mark ready, no publication queue. Unfinished edits are held in the inspector, and the existing close/switch/unload guard prevents accidental loss. Ctrl/Cmd+S uses the appropriate context save operation. Local Preferences and Accessibility remain available using the existing controls; Storage identifies the fictional device and exports its snapshot. The fixture is not an authentication mechanism or a route into a live connected application. It cannot select arbitrary keys. No real data, homelab deployment or server authorisation changes are required.

To test a stale edit, open the same existing fictional Knot in two tabs at the same origin. Change and Save in the first tab, then edit and attempt Save in the second. The second must reject the stale values and retain the input. Reopen or reload after discarding the unfinished edit to see the saved version. There is no live cross-tab refresh guarantee. Export a backup from Storage and inspect it through the existing backup inspector if desired.

### Remaining boundaries

The context still exposes no structural authoring or writable saved definitions. Fields, Columns editing, String creation/removal, Quick Add, record deletion, bulk editing, Loom and Fabric are not enabled in the device test. The existing repository operations remain available in the ordinary project. Do not implement portable bulk by looping individual writes; atomic multi-record operations and reviewed definition changes need a distinct subsequent checkpoint. Do not interpret the isolated fixture as a production authoring backend. Protected connected authoring, cross-device definition compatibility and deployment are future work. No stable Vitals runtime changes: the generator continues to verify the exact 74-file stable reference before writing a starter.
