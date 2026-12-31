## 1.5.0 — Responsive applications — 2026-12-31

- Contextual structured-list Inputs support eligible Reference choices, with clear controller-change and validation behaviour.
- Relational Aggregates, typed Chain outputs and participation calculations support nested references and deduplicated participation.
- Durable record events and explicitly activated client-session Watchers support consequential Chains without replay on refresh, import or sync.
- Reviewed standalone application generation pins a runtime and offline shell. Vitals demonstrates local-first recording, history, trends, reports and recovery.
- Optional protected SQLite replicas support independent record reconciliation, exact shared-baseline checks, revision CAS and revocable browser credentials. Foreground auto-sync is opt-in; no unattended jobs or last-writer-wins conflict resolution.
- Settings > Storage provides application setup and local read-only backup inspection; CLI lists, generates, verifies and inspects reviewed applications.
- Consolidates seven alpha increments and RC1. No project-data migration. Existing theme/source records and deployed standalone apps are retained. The public upgrade from 1.4.1 is a checked terminal TAR; discovery does not offer browser installation for this boundary.

## 1.4.1 — Reviewed browser updates

- Restore the browser installation route from stable 1.4.0 using a legacy-compatible format 1 package.
- Add format 2 release packages with decoded-byte SHA-256 checks for explicitly scoped PNG icons, and text support for shipped web manifests and server modules.
- Install mixed byte/text packages through the existing GitHub transport with a reviewed immutable tree, explicit base64 blobs, a single commit and non-force branch update. Ordinary text publication is unchanged.
- Retain package/file limits, contiguous release chains, conflict blocking, protected project paths and no-migration policy.
- Provide a verified browser-package generator and catalogue merge helper. Update versioned asset references and release tests.
- No changes to the persistence runtime, device databases, saved data, themes, UI styling or deployment configuration. Older installations still require the checked 1.4.0 terminal checkpoint.

## 1.4.0 — Persistence

- Retain repository-backed authoring and publication, independent of Basic and Advanced experience.
- Introduce explicit device application initialization, with a common record adapter, transactional IndexedDB, shared Weaves, Chains and reactive Aggregates.
- Record origin and revisions separately from user Fields, and confirm device saves only after committed transactions.
- Portable JSON backups, non-destructive restoration and optional scoped offline application caching.
- Optional self-hosted Node/SQLite replication, single installation access token, explicit synchronisation, conflict protection and recovery from lost acknowledgements. No accounts or Knott cloud service.
- Storage information in Settings, stable asset URLs, revised experience comparison and accent-aware progress feedback.
- Updated branded README, Handbook, persistence architecture and UI review ledger.
- Checked terminal installer from 1.3.0; server files, manifest and PNGs are outside the existing text-only browser updater. No project data migration or theme update.

## 1.3.0 — Authoring experience

- Basic and Advanced local authoring levels across Workbench, Loom, Fabric and Settings.
- Two selectable comparison columns in Experience; visible and hidden capabilities derive from the shared registry. Native radio selection, current selection text, narrow-screen stacking and existing theme tokens.
- Preserve advanced objects, connections, unpublished edits and project data when switching levels. No change to runtime or published functionality.
- Common authoring tools and essential operational settings remain accessible in Basic; specialised editing is Advanced.
- Updated Handbook, UI contract and branded project README. No data migration or theme update.

# Knott 1.2.1 — Authoring interface refinements

A compatible interface-only update from 1.2.0. No data migration.

- Fabric uses a shared toolbar and a single editing pane at widths up to 900px, with native Page and Thread pickers. Desktop retains the Page and Thread lists.
- Navigation uses the full workspace and keeps its live menu preview sticky above the link editor.
- Native grouped pickers organise Weaves by type, Pages by type, and Threads by source or origin where appropriate. The same Weave type vocabulary and icons are used in Loom, Chain stages and Fabric placements.
- Fabric uses a distinct layered icon; Pages, Navigation and Threads have their own symbols, including Lucide Spool. Save, discard, delete and restore controls follow the existing icon conventions.
- Section headings and Field labels have a clearer hierarchy; long names wrap or truncate within their controls rather than overlapping adjacent rows.

Existing data, themes, saved component identifiers, statistics and publishing behaviour are unchanged. Native select menus use text group headings rather than custom option icons, which are not consistently supported by browsers.

# Knott 1.2.1 — Authoring interface refinements

A compatible interface-only update from 1.2.0. No data migration.

- Fabric uses a shared toolbar and a single editing pane at widths up to 900px, with native Page and Thread pickers. Desktop retains the Page and Thread lists.
- Navigation uses the full workspace and keeps its live menu preview sticky above the link editor.
- Native grouped pickers organise Weaves by type, Pages by type, and Threads by source or origin where appropriate. The same Weave type vocabulary and icons are used in Loom, Chain stages and Fabric placements.
- Fabric uses a distinct layered icon; Pages, Navigation and Threads have their own symbols, including Lucide Spool. Save, discard, delete and restore controls follow the existing icon conventions.
- Section headings and Field labels have a clearer hierarchy; long names wrap or truncate within their controls rather than overlapping adjacent rows.

Existing data, themes, saved component identifiers, statistics and publishing behaviour are unchanged. Native select menus use text group headings rather than custom option icons, which are not consistently supported by browsers.

# Knott 1.2.0 — Aggregate Weaves

A backward-compatible minor release consolidating the four local aggregation checkpoints into a single upgrade from 1.1.0. No data migration.

- Read-only Count, Distinct count, Sum, Mean, Median, Minimum and Maximum; typed grouping and stable reference identities.
- Aggregate authoring in Loom, with independent calculation and presentation. Value, Table, Bar, Line and Donut, with accessible data tables and compatibility checks.
- Calendar day, Monday-start week, month, quarter and year intervals. Missing periods are not zero-filled.
- Reactive saved Thread and Page Thread connections, sharing source reads with connected Weaves; fixed conditions and local Aggregate conditions remain intact.
- Relational calculations through existing inverse Relation Fields, including source Knots with no related records, and with/without coverage. Headless calculated values keyed by Knot ID.
- Updated Handbook, terminology and Aggregate reference, with branded main-repository README supplied separately.

Existing Counters, Weaves, Chains, Pages, source records, themes and project configuration are preserved. Aggregates do not write calculated values to YAML. No arbitrary joins, independent related-side visitor Threads, date-valued summaries, calculated schema Fields or Aggregate Chain stages. Themes can style the generic renderer or consume its read-only results; Boardgame Shelf's dedicated statistics layout is a separate theme release.

See [Aggregate Weaves](../../docs/aggregate.md), [Loom handbook](../../docs/handbook/weaves.md) and [stable releases](../../docs/stable-releases.md).

# Knott 1.1.0 — Fabric Pages

The first compatible minor release of Knott. Consolidates the four local Fabric checkpoints into one stable upgrade from 1.0.0, without data migration.

- Fabric joins Workbench and Loom in the main navigation; Settings moves to the site menu.
- Independent Collection, Content, Composed and Interaction Pages, with stable identities, validated routes and source protection.
- Page-specific ordered Weave and Chain placements, theme-declared compatible layouts and read-only content/placement preview.
- Managed site navigation with stable Page and String destinations, Home and HTTP(S) links, active link semantics and explicit theme opt-in.
- Reusable saved Threads and Page-local collection context. Connected Weaves use the fixed baseline plus visitor filters; clearing visitor filters cannot widen the baseline.
- Updated handbook, terminology and release documentation; branded main-repository README supplied separately.

Existing homepage, generated String and Knot routes, project manifest, content, themes, saved interactions and local preferences are preserved. No public alpha entries. Neutral Page layouts work without a theme update; integrated theme menus and layouts require opt-in. Preview does not execute live components. One saved Thread per eligible Page; no arbitrary cross-String joins, nested menus or automatic Chain graph rewriting.

See [Fabric handbook](../../docs/handbook/fabric.md) and [stable release policy](../../docs/stable-releases.md).

# Knott 1.0.0

First stable product release after the 04.x development generation. Includes the complete Workbench, Loom, Fabric and Settings system established in 04.20.11, with no data migration. Adds a stable numeric release series, a legacy updater bridge, refreshed handbook, Chain and Settings guides, and a new main-repository README. Project-specific README files, package metadata, themes, content, saved interactions and browser preferences are not replaced by core updates.

- Direct checked upgrade from 04.20.11.
- Existing browser installations use compatibility bridge 04.20.12, then 1.0.0. Only v1.0.0 needs a public GitHub Release; the bridge is a compatibility asset.
- Freeze the legacy catalogue after the bridge; use catalogue-v1.json for future stable releases.
- Node 24 remains the supported local development target. Verification here: 623 automated tests on Node 22.16.0; isolated prefix build of eight pages and six knots; 130 focused bridge tests. Real-browser and live-repository deployment are not certified.

# Knott maintenance changelog

## 04.3.1 — Compact tables and checked updates

9 December 2026. Applies to 04.3 / core asset version 0.6.0-rc.5 when the listed original files match. The same patch supports the current Boardgame Shelf installation. This is a Workbench maintenance increment, not a data-format release.

### Changed

- Table headings and record/field names remain on one line with ellipsis. Complete names remain available in their titles and Inspect/Edit actions.
- Other table values scroll horizontally inside their existing column width. URLs, multiline notes and category lists retain their complete text; nothing is shortened in YAML.
- Only overflowing values enter the keyboard tab order, with a clear focus outline and a descriptive label. Their width is rechecked when the table resizes. Previous observers are disconnected when the view changes.
- Interacting with an overflowing value does not open its record accidentally. Short values and the primary Inspect/Edit buttons retain their opening action.
- The selected Table view remains a real horizontally scrollable table on small screens. List view and the detail editor retain their existing layout.
- Changed Workbench assets use a patch query, preserving one shared core client and the existing draft-storage location.
- Documentation now includes **Updating Knott**, covering independent repositories, file ownership, the current installer and requirements for future data migrations.
- Cache regression checks use the Knott asset version independently of a site's own package version.

### Update delivery

This release uses a staged TAR with a manifest and dependency-free Node preview/apply command. It validates all listed original and replacement hashes before changing files, skips already-installed files and stops on local conflicts. Unlisted files are preserved. It does not download releases or make Git commits.

The update records its notes here so an application's own root changelog stays intact. See [Updating Knott](../../docs/updating-knott.md) for installation, verification and Git steps.

### Data and compatibility

**No data migration is required.** This package declares `dataMigration: null`; its installer refuses migration-bearing packages. Schemas, records, field keys, page routes, saved weave settings, drafts and API behavior do not change. Boardgames theme files and its publisher enhancement are not update targets.

The core package/asset version remains 0.6.0-rc.5, with `patch=04.3.1` on changed Workbench assets. Site package metadata and root release metadata are preserved; this file identifies the installed maintenance increment. There is no Workbench update or migration screen in this increment.

### Verification limits

Regression tests check the full values, click behavior, overflow focusability, resize handling, observer cleanup and asset URLs. They use a DOM harness and do not establish rendered row heights or native touch/scrollbar behavior in a browser. Native scrollbar sizing is platform-dependent.

For this code-only patch, revert its update commit to roll back. No content conversion or browser-storage reset is needed.
