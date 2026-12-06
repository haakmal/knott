# Project decisions

These notes keep later increments aligned with the agreed scope.

## Purpose

Knott is a small, client-side CMS for data in a Git repository. The board-game application is its reference example. Recipes, blogs and libraries are possible uses, not planned applications.

## Vocabulary

| Term | Working meaning |
| --- | --- |
| String | A collection or data stream with a declared structure |
| Knot | A structured record |
| Field | A typed value in a record |
| Loom | A workbench area for configuring and testing weaves |
| Weave | A purposeful operation or presentation using data |
| Fabric | The resulting site or application |

“Stream” does not imply continuous live transport. The metaphor appears in naming and occasional identity details; it does not dictate decorative controls or a rope-shaped interface.

## Boundaries

- Use ordinary HTML, CSS, JavaScript and YAML. No mandatory frontend framework, application server, database or build process.
- Maintain one workbench with navigation, a browser and a contextual inspector. New and existing entries use the same editing space.
- Keep structure, data, storage and presentation separable. A string can occupy its own YAML file.
- Provide a small JavaScript API returning ordinary values. Custom applications can bypass supplied weaves.
- Keep the Loom a configurator and test space. Export readable code; do not interpret arbitrary user JavaScript or infer visual controls from edited code.
- Make the workbench and fabric independently themeable. The default is monochrome, flat and editorial.
- Save intentionally. Local drafts and repository commits have distinct states. Preserve drafts when a save fails.
- Keep the source fully modifiable; no layer is protected against replacement.
- Maintain the changelog with every increment. Deliver TAR releases and overlays preserving Git history.

## Increment 02 scope

Typed fields, knot editing, new strings, schema editing, YAML source, local drafts, basic Git commits, three Loom weave types and the board-game example.

Whole-string deletion, nested schema controls, automatic data migrations, rich media management, account systems, collaboration, a plugin marketplace and a visual page builder remain outside this increment.

Prototype documentation explains the shortest useful route through the tool. Copy and expanded examples can develop after the interface has been tried.

