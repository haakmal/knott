# 03B.2.1 verification

Tested on Node 24.22.3. The full suite has **133 passing tests**, including 28 workbench controller checks.

The wide-schema regression now verifies that Table contains every column and complete values beyond seven fields. A mobile-width regression checks that Table/List selection and the inspector's column selection are preserved. Table markup includes column headers and a named, keyboard-focusable scroll region.

The CSS removes both responsive table-to-list transformations, gives the scroll region a visible focus outline and constrains it to the data pane. The shared menu alignment rule, brighter status tokens and bottom toast position were reviewed. No new timing code or dependencies were introduced.

The update is applied to the delivered 03B.2 archive and compared with the full release. Protected content, configuration and frontend files remain byte-for-byte unchanged. The updated project builds successfully, including the workbench assets.

These automated tests use a DOM/controller harness, not a browser renderer. Actual layout, touch scrolling and visual colour checks remain for a normal browser; no live GitHub write or deployment was performed here.

## 03B.2 verification

Tested on Node 24.22.3. The complete automated suite has **132 passing tests**. It includes 27 workbench controller checks, 11 string-removal checks, eight deterministic toast checks and four form-rendering checks, alongside the existing data, Git, page and publisher coverage.

## New coverage

- Notifications: ten seconds of unpaused time, remaining-time resume, overlapping hover and keyboard focus, explicit dismissal, replacement without stacking, literal message text, close focus handling and reduced-motion fallback. Escape is contained within the notification.
- Navigation: collection-first controls, Knots/Fields, contextual Presentation without losing schema drafts, and one error notification that survives typing.
- Connection: successful connection, disconnect and invalid credentials update the visible state. These are simulated Git responses; Connected describes the retained session connection, not continuous network health or deployment status.
- Forms: checkbox grouping preserves schema order, labels and help are associated with their controls, and reference labels retain zero and false.
- Removal: dependencies include saved local schema and weave changes; failed removal stages nothing. Retained YAML and saved drafts survive removal, reload and export. Tests cover homepage fallback, the last collection, storage failure and another-tab changes.

## Release checks

An integration check built a one-string site, removed the final string through the API, wrote its manifest draft and rebuilt. Eight generated pages became one empty homepage. Workbench assets remained available, stale game routes disappeared and source YAML bytes stayed unchanged. A new collection and record could then be created against that empty published project.

The update is compared with the delivered 03B.1.1 archive. It contains no manifest, collection, schema, saved-weave or frontend-theme files. The complete release and the applied overlay are checked separately for matching system files and usable publisher assets.

## Limits

The tests use a DOM/controller harness and simulated Git responses. There is no working browser binary in this environment, so the layout and animated border still need a visual check in a normal browser. No live authenticated GitHub commit or deployment was performed. Declared schema references and saved weave sources can be checked before removal; handwritten JavaScript may have its own dependencies.

The previous verification records are retained below.

## 03B.1.1 verification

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
