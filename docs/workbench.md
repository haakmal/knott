# Workbench and Loom

## One workspace

Choose **Knots** and a string above the data list. The list fills the workspace and shows all schema fields. Select a knot to open the right-hand inspector; the list then shows the primary and supporting fields configured in Presentation. Close the inspector to restore the full list. **New knot** opens a new form. Search and the view menu provide list/table views; narrow or very wide tables wrap into labelled rows so values remain readable. The record menu contains Duplicate and Delete. On narrow screens the editor takes the workspace until closed.

Use the question icons for contextual help. Fields have default hints, and a custom **Help text** in the schema overrides its default. Hints open in bordered boxes and are not permanently displayed.

**Save** validates the form and keeps the changes locally. Closing or switching away from an edited form requires you to deal with its unsaved changes. A saved draft is still waiting for export or a Git commit.

The **Source** view edits the knot's YAML. Both views work with the same complete record. Form editing retains existing keys that are not shown as fields; deliberately removing a key in Source removes it on save, subject to validation. Serialisation normalises YAML formatting; source comments are not retained. Use ordinary YAML 1.2 values; aliases and custom tags are outside this prototype. A YAML file is limited to 1 MiB.

Knot IDs are stable. A referenced knot cannot be deleted while another string still points to it.

## Structure

Choose **Strings** in the first dropdown. Select a field on the left, or choose **Presentation**. Use **+** to add a field. All field changes belong to one schema draft; Save stages the complete schema. Closing the field editor preserves unsaved structure edits in the workspace. Changing workbench or string prompts before discarding them. Source displays the whole schema. Use **+ New string** in the string dropdown to create another collection.

| Type | Value |
| --- | --- |
| `text`, `textarea` | Short or long plain text |
| `number` | Numeric value; optional minimum/maximum |
| `boolean` | True/false |
| `date` | Calendar date, `YYYY-MM-DD` |
| `list` | List of strings |
| `select` | One configured choice |
| `reference` | ID of a knot in another string |

Field labels can change without renaming their keys. Treat key or type changes as data changes: a new key is not an automatic migration of the old one. A schema save checks existing records and rejects incompatible changes. Existing unknown data is preserved; the prototype does not include a migration engine or nested field builder. Whole-string deletion is deferred.

## Loom

The Loom is hidden from the workbench in 03A while its UI is reconsidered. Its code, saved configurations and exported weave runtime remain unchanged. The following describes the Increment 02 functionality.

The Loom configures three small weaves:

- **Filter:** display knots matching the conditions.
- **Randomiser:** select one matching knot.
- **Counter:** show how many knots match.

Choose a source string, a display field and optional conditions. Conditions are combined with AND. An empty selected-knot list means the whole string is eligible.

**Preview** exercises the weave against loaded data. **Data** shows its input and result. **Code** provides ordinary HTML and JavaScript using the same runtime as the preview. The preview only reads data.

Saved weave configurations live in `weaves/saved.yaml`. Saving stages that file just like editing a string. Reopen the configuration in the Loom to change it.

Copied code is independent of its saved configuration: changing the exported JavaScript does not update the Loom, and changing the Loom does not rewrite previously pasted snippets. Choose the correct project-relative import path when embedding on a nested page.

## Saving to disk or Git

**Project menu (⋯) → Repository → Export drafts** downloads `knott-drafts.tar`, containing only changed project files. Inspect it, then extract it from the repository root:

```sh
tar -tf ~/Downloads/knott-drafts.tar
tar -xf ~/Downloads/knott-drafts.tar
git diff
git status --short
```

Review and commit those files as usual. Exporting makes a copy; it does not itself commit or synchronise the browser with your disk.

**Commit** uses the repository connection to save pending files together. It checks their original content and stops on a conflict rather than replacing remote work. The browser token is never included in the draft archive or project files.

If a remote file changed, export your drafts first. Pull the repository changes locally, compare the affected files, and apply the intended edits. This version intentionally leaves merging to normal Git tools.

## Appearance and modification

The default is bordered monochrome: white, black and grey, small radii and no shadows. Spacing is set by shared CSS tokens. Font Awesome Free SVGs are bundled locally in `workbench/icons/`; the license and instructions for adding icons are there. The sun/moon button switches light and dark directly; Project menu (⋯) → Appearance restores Automatic mode, which follows system changes. Appearance and density are browser-local preferences. Theme values are in `workbench/themes/default.css`; layout and controls are in `workbench/styles/workbench.css`. Use those CSS files directly for more extensive changes.

The fabric has its own stylesheet. Changing the workbench does not impose a frontend theme. The source is ordinary HTML/CSS/JavaScript throughout, so interfaces, field renderers and weaves can be replaced independently.

## Board-game example (retained from 02)

The earlier application at `examples/boardgames/` reads the Games and Play history strings. The root homepage now uses the minimal Index theme. Its counts and last-played dates are derived from play records. **Favour neglected** increases the chance of less recently played games; it still chooses from the eligible pool.

Recording a play creates a local draft. Open the workbench to export or commit it. The sample history is illustrative; “never played” means no recorded plays in this dataset.

