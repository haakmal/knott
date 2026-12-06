# Workbench

Open `/knott/`. Select a record to open the right editor; close it for the full-width table. Dropdowns select the workbench/string. The view menu switches Table/List; question icons open hints.

## Records

Choose **Knots**, select a record or **New knot**, edit and **Save**. **Source** edits YAML. Invalid input stays available for correction.

IDs identify records and references. Published records also have a **Page slug**. New pages receive a readable slug once; title changes leave it alone. Existing records without slugs use their stable IDs. Editing a slug changes the URL; redirects are not generated.

**Appearance** offers Automatic/Light/Dark and spacing density; the header button switches light/dark.

## Fields

Choose **Strings** to edit fields:

| Types | Values |
| --- | --- |
| `text`, `textarea`, `markdown` | Short text, multiline text or basic Markdown |
| `url`, `image` | Safe HTTP(S) URL or project-relative path |
| `number`, `boolean`, `date` | Number, true/false or `YYYY-MM-DD` |
| `list`, `select`, `reference` | Text list, configured option or linked record |

Images store paths; add files to `fabric/media/` through Git. URL fields also accept `mailto:`. Markdown escapes raw HTML.

**Presentation** sets the primary label, supporting columns and page fields. Details show all declared fields by default, with the primary label as the heading. Edit `presentation.detail` in schema source for explicit ordering.

Structure changes must remain valid for existing records. Removing a field keeps its stored values. Referenced records cannot be deleted until their references change.

## Project menu

**Repository** connects GitHub and exports/discards drafts. **Publishing** selects branch, theme, homepage string and pages. Save, then review **Publish**; data-only setups use **Commit**.

**Check publishing** checks the matching commit's deployment and links to GitHub if status is unavailable. See [Publishing](publishing.md). Weave functions remain usable while the Loom UI is deferred.
