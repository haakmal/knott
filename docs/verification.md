# 03B.1.1 verification

Tested on Node 24.22.3. The full suite has **100 passing tests**.

The two additional tests cover the actual cause of the reported repository error: an ordinary fetch function that requires its global receiver. The first test failed before the fix with the exact Window-interface message, then passed for connection, reads, commits and publication-status checks after the fix. The second verifies that an explicitly supplied fetcher keeps its own binding.

These are simulated browser-receiver/API tests, not a claim of live browser or authenticated GitHub verification. The previous release checks are retained below.

## 03B.1 verification

Tested on Node 24.22.3. The complete automated suite has **98 passing tests**.

## Coverage

- Core: typed YAML, validation, references, CRUD, draft persistence, competing browser edits, schema edits and configuration.
- Pages: stable slugs, complete static HTML, field selection, escaped Markdown/HTML, safe links/images, references, base paths, canonical metadata and sitemap output.
- Publisher: route collisions, failed-build preservation, stale-page removal, output-directory protection, source/output symlinks and build locking.
- Workbench controller: existing navigation, editing, appearance/help, new content controls, page settings, reviewed-draft protection and publishing-branch checks.
- Git/status: conflict-safe simulated writes, exact-commit workflow matching, verified deployment-job success, bounded polling and permission-failure fallback.

Developer test data is isolated from the actual collection. The deployed workflow validates current content through the publisher; it does not run sample-data expectations against a user's collection.

## Release checks

The 03B migration was applied to a copy containing a personal Azul note, a schema extension, an extra unlisted YAML file and a manifest comment. Data, schemas and saved weaves retained their exact hashes. The comment and project name survived; the note appeared in generated HTML. The development suite also passed against the migrated project with those changes.

Checks also covered a dry run, repeat installation, customised homepage conflict, an existing destination, a backup-directory symlink and a pre-existing installer lock. Conflict cases left original files unchanged.

The default build produces eight pages: the homepage, the Games index and six game pages. A local scan resolved 109 HTML links/module imports; 47 HTTP checks covered pages, modules, YAML, styles and icons. `/games/azul/` returned its HTML content directly.

## Limits

The GitHub tests use simulated API responses. No authenticated repository commit or Pages deployment was performed.

The workbench tests use a DOM/controller harness. A real-browser launch was attempted, but the installed Chromium launcher had no browser binary. Layout, keyboard focus and visual rendering still need testing in a normal browser.
