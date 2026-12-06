# Changelog

Each increment records the changes, compatibility notes and remaining limits here. Releases are supplied as TAR archives; overlays preserve the existing Git repository.

## 0.2.0 — Increment 02 / Working prototype (2026-12-06)

### Added

- Editable knots, local draft persistence, validation and explicit Git commit controls in the existing workbench.
- Form and YAML source editing, string creation and a visual field structure editor.
- Filter, Randomiser and Counter weaves with configuration, live preview, data inspection and HTML/JavaScript export in the Loom.
- Saved weave configurations that can be reopened independently of exported code.
- A board-game reference fabric using the shared API for selection, play logging and activity calculations.
- A GitHub adapter for atomic multi-file commits, preserving drafts when remote content changes.
- Short setup, workbench, API, update and project-decision documentation.

### Changed

- Added locally included YAML parsing for ordinary block YAML. Existing Increment 01 JSON-compatible YAML remains readable.
- Full starter files now use block YAML; the update archive leaves existing project configuration, schemas and data untouched.
- Extended the read-only API with validated writes and change subscriptions.
- Kept the workbench and fabric styles independent, with a monochrome default and theme variables.

### Verification

- 34 automated checks pass for YAML, validation, drafts, references, concurrent local edits, Git conflicts, selection logic and generated code.
- All JavaScript modules parse and their local imports resolve; both interfaces and their assets are served correctly below a project URL prefix.
- Output from the draft TAR generator was extracted and its UTF-8 data and relative file paths verified.

### Limits

- Saving a draft changes browser state; only an explicit Git commit updates the repository.
- GitHub writes are tested with a simulated API. A live authenticated repository is not part of the release verification.
- Browser interaction and visual review remain unverified; verification covers automated data, Git and generated-code checks.
- YAML comments and original formatting are not retained when edited files are serialised.
- List fields contain strings. Nested field builders and round-tripping edited JavaScript back into Loom controls are deferred.

## 0.1.0 — Increment 01 / Foundation (2026-12-06)

- Established the core, workbench, strings, schemas, weaves and documentation directories.
- Added a read-only data API, two illustrative strings and independent frontend demonstration.
- Added a single workspace with string navigation, searchable list/table views, contextual knot and schema inspection, and light/dark appearance.
- Git writes, editable forms, schema construction and Loom functionality are intentionally deferred.
- Initial YAML files use the JSON-compatible YAML 1.2 subset; full YAML parsing is deferred until a parser can be vendored and tested.
