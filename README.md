# Knott 04.3.1 — Compact tables

Maintenance update for Knott 04.3 / core asset version 0.6.0-rc.5. The same package applies to the current Boardgame Shelf copy, including its 01.4 cleanup fix, when the listed original files match.

**Data migration: none.** The update changes the Workbench and its guides. Full field values remain intact. Your site data, configuration, theme, saved weaves, homepage and repository documents are not replaced.

## What changes

- Long values stay on one line and scroll inside their column. This includes URLs, notes, tags and the Fields table's keys.
- Record names and headings use ellipsis. Inspect/Edit still opens the complete record or field.
- Only overflowing values become keyboard-focusable. Interacting with them does not unexpectedly open the detail pane.
- Table view remains horizontally scrollable on small screens. List view and the editor keep their existing behavior.
- Changed Workbench assets have patch-specific URLs, without changing the shared core module or draft-storage location.
- Documentation gains **Updating Knott** and a separate **Knott 04.3.1 changes** entry, leaving your application's changelog intact.

## Install

This is a **checked package**, not a TAR to extract over your site. It unpacks into its own staging folder. The preview lists every target file before you apply it.

Use Node 24 or newer. Save open forms. Keep or export pending browser drafts; do not clear browser storage. Preserve your current code in Git before installation. If you are not using Git, make a separate copy of the project first.

Extract the downloaded archive outside the project:

```bash
tar -xf ~/Downloads/knott-04.3.1-compact-tables-update.tar -C ~/Downloads
```

From the root of **boardgame-shelf**, or from the root of your **Knott** repository:

```bash
git status --short
node ~/Downloads/knott-04.3.1-compact-tables/update.mjs --root "$PWD"
```

If the preview reports a conflict, no project file has changed. It names the edited or incompatible file. Review that file against the replacement under the package's `files/` folder. The installer has no force option; do not edit hashes to bypass its checks.

When the preview is correct:

```bash
node ~/Downloads/knott-04.3.1-compact-tables/update.mjs --root "$PWD" --apply
npm run check
git diff --stat
git diff
git status --short
```

The installer does not make Git commits, contact GitHub, ask for a token or build the site. Run the same commands from the other repository to apply the same patch there. A second apply is harmless: matching files are reported as already installed.

### Check it locally

Open the existing Workbench URL once with `?v=04.3.1`, such as `/boardgames/knott/?v=04.3.1`. This requests current HTML while preserving the same project location and saved drafts. Try a long cover URL, a long category value and a multiline note. Scroll within a value, then use the record's name to open its full editor. Check Table/List switching and a narrow window.

Open Documentation and choose **Updating Knott**. If its menu is cached, use `/boardgames/docs/?guide=updating-knott&v=04.3.1`, adapting the project prefix to your own URL.

The tests use a simulated DOM for the Workbench. Actual scrollbar appearance and native touch behavior still need checking in your browser; thin native scrollbars follow your operating system. Their presence can add a little row height while values remain single-line.

### Commit and deploy

Stage the explicit update files after reviewing them:

```bash
git add knott/index.html knott/workbench/records.js \
  knott/workbench/workbench.js knott/workbench/styles/workbench.css \
  knott/tests/workbench.test.js knott/tests/asset-loading.test.js \
  knott/tests/docs.test.js docs/index.html docs/guide.js \
  docs/updating-knott.md knott/updates/04.3.1.md
git diff --cached --stat
git commit -m "Apply Knott 04.3.1 compact tables update"
```

Push when ready to deploy, incorporating newer remote content commits first. `npm run check` builds an isolated fixture and does not change your generated website. If your server serves `dist/`, rebuild the real site using its actual base URL as described in your Publishing guide.

Rollback is a normal `git revert` of this patch commit. No reverse data migration is required.

## Package contents and limits

The manifest lists **11 installed files: nine replacements and two additions**. Every other project file is preserved. This includes root README, CONTRIBUTING, CHANGELOG and package metadata; all YAML and themes; `knott/project.js`; the Boardgames publisher enhancement; and application-specific tests and cleanup scripts.

`update.json` contains expected original and replacement SHA-256 hashes. The runner checks the full package, target paths and installed file baselines before writing. It refuses unexpected files, symlinks within target paths, modified originals and colliding additions. It resolves the explicit project root, including a directory alias, independently of the current working directory.

Writes are staged as complete files. A normal write failure triggers a rollback attempt; unexpected intervening edits are retained and reported. This is not a multi-file crash/power-loss transaction. The installer retains no permanent backup; keep your pre-update commit or project copy until verification is complete. Hash checks protect file integrity and local changes, not the identity of the package publisher.

The root package and release metadata remain site-owned. The shared core asset version remains 0.6.0-rc.5, while changed assets carry `patch=04.3.1`. The installed maintenance increment is recorded in `knott/updates/04.3.1.md`.

## Data migrations

This maintenance installer requires `dataMigration: null`. It refuses an update that declares a migration. It does not infer conversions, modify YAML, or run arbitrary migration scripts.

The installed **Updating Knott** guide sets out the required process for a future saved-format change: compatibility declaration, preservation of disk files and browser drafts, a conversion preview, validation of the actual project, a combined code/data update, and a documented rollback. A format migration must be shipped with its own implementation and instructions. There is currently no general migration screen or automatic release updater in Workbench.

## Package checks

The archive includes the installer's isolated tests. They use temporary fixtures and do not need a copy of your site:

```bash
node --test ~/Downloads/knott-04.3.1-compact-tables/update.test.mjs
```

See `verification.json` for this package's recorded checks. The public Knott and Boardgame Shelf test suites are run separately using `npm run check` in their respective projects.
