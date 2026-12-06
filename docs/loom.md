# Loom

Open `/knott/` and select **Loom** in the header, or open `/knott/?view=loom`. It is a complete workspace beside Workbench. Switching views keeps both unfinished forms in memory. Save before closing the tab or reloading.

For copyable filters, counters, shortlists, visitor controls and a less-played picker, see [Weave recipes](weave-recipes.md). The guide shows which configurations Loom can edit and which interactions use a small custom JavaScript module.

[Input forms](#input-forms) create or update local drafts. [Weave patterns](weave-patterns.md) explains custom input controls and navigation from a String when a page needs more than the built-in components.

## Make a weave

1. Choose **New weave**.
2. Give it a **Name**, choose a **Type**, and select its **String**.
3. Add optional **Conditions**, or choose the action and fields for an **Input form**.
4. For a Randomiser, set the **Button text**. Try the preview. Input forms use **Check input**, which does not save data.
5. **Save** the configuration as a browser draft.

| Type | Output |
| --- | --- |
| Randomiser | A button that picks one matching record |
| Filtered list | All matching records |
| Counter | The number of matching records |
| Input form | Fields that add a knot or update a chosen knot as a browser draft |

Type controls the output; Conditions choose which records it uses. New weaves start as Randomisers. For a game picker supporting four players, use Available **is** Yes, Minimum players **is at most** 4, and Maximum players **is at least** 4. The result label inherits the String's primary field. Numeric, date and Boolean conditions keep their types.

The preview uses the same component as the website, with writes disabled. It reads saved local data drafts and the current weave configuration. Save a record in Workbench before testing that record's changes in Loom. Picking a result does not record a play. **Check input** validates an Input form without creating or updating a knot. Preview links open a new tab; eligible clean URLs need a published or locally built site.

Changing Type preserves the name, String, conditions, selected knots, result label and saved ID. Button text appears only for Randomisers and is retained when switching away and back.

## Input forms

Choose **Type → Input form**, then a String and an action:

- **Add knot** creates a new record. Choose the fields to show; required fields must be included unless their schema supplies a usable default. Other omitted fields keep their schema defaults. The core creates the ID and, where applicable, the page slug.
- **Update knot** edits an existing record. Let the person using the form choose a knot, or select one fixed knot in Loom. Conditions and selected knots can narrow the eligible records. Choose only the fields this form should edit.

The controls come from the String's existing fields: numbers remain numbers, checkboxes store true or false, dates use calendar dates, references select existing knots, and lists use one item per line. Markdown and image fields accept text and image paths respectively; this release does not add a media uploader or rich-text editor. Update forms preserve fields they do not show, including existing page metadata.

Try the form in Preview and choose **Check input**. A successful check confirms that the proposed record passes validation; it does not stage a draft. Save the weave configuration, copy its embed into your source HTML and publish it as usual.

On the website, **Save draft** stores the change in the current browser. Open **Workbench** on the same origin and project path, review the affected String and publish through the existing workflow. A localhost copy and the hosted site have separate drafts. The form requires working browser draft storage and reports save failures without clearing the entered values.

After adding a knot, choose **New entry** before recording another. An update changes only fields whose values you edited. If another edit changed one of those fields after the form opened, the save stops and keeps your input. **Reload entry** loads the newer record and replaces the current form values, so copy anything you want to retain first.

Forms with reference fields or an entry chooser offer **Refresh choices**. Use it after another form or Workbench adds a record. It updates the available choices while keeping your typed values; it does not reload or discard the entry you are editing.

An Input form is for this browser's editing workflow. A visitor creates a draft in their own browser; it does not arrive in your repository or Workbench. No token is placed in the embed, and no Git commit is made by the form. Shared submissions would require a separate submission service. Randomisers, Filtered lists and Counters continue to show published data; publish the draft and reload before expecting their results to change.

See the recipes for [recording a play](weave-recipes.md#record-a-play) and [editing notes and availability](weave-recipes.md#edit-notes-and-availability).

## Choose knots and labels

Open **Selection and labels** when the weave needs a shortlist or a different result label. Its chevron points right when closed and down when open. Ordinary weaves use **All matching knots** and the String's default label; the optional panel stays out of the way until needed.

For a shortlist, set **Knots → Choose knots** and check the records to include. Search narrows the checklist by label or ID; it does not change the selection or add a search control to the website. Conditions still apply to the selected knots. For example, choosing Azul and Root with Available **is** Yes picks or lists only the available games from that pair.

Choose at least one knot before saving, or return to **All matching knots**. **Clear selection** also returns to all matches. An unfinished empty selection blocks Save and preview rather than quietly widening the results. Existing YAML with absent or empty `selectedIds` continues to mean all matches.

A selected ID whose record is missing stays visible and selected until you remove it. Missing records produce no results; they are not silently replaced by other knots. Saved selections use stable IDs, so renaming a record keeps it selected.

For Randomisers and Filtered lists, **Result label** chooses the field shown for each result. **String default** follows the String's primary field, while an explicit field remains fixed. Counter hides a valid label control and retains its value for a later type change. An invalid saved field is shown so it can be corrected. Changing the displayed label does not change the result's page URL or Entry only behavior.

Try the preview, **Save**, then **Publish**. The placed saved-ID embed follows the selection and label without new HTML. Selection and labels use the existing `selectedIds` and `display` YAML keys; manual configuration remains supported.

## Place it in HTML

After saving, choose **Copy embed**. **View code** reveals the generated HTML and a path setting. The path is relative to the **source HTML file you are editing**. The publisher adjusts the external stylesheet and script paths for generated pages.

| Source file | Controls | Path to site root |
| --- | --- | --- |
| `index.html` at the project root | Main homepage | `./` |
| `fabric/themes/index/index.html` | Index theme preview and published collection pages such as `/games/` | `../../../` |
| `fabric/themes/index/knot.html` | Individual record pages using the Index theme | `../../../` |

The same theme-depth setting applies to Editorial and Table. Changing a theme's HTML does not change the root homepage HTML. Paste the complete generated embed, including its stylesheet and script, where the component should appear.

For the supplied homepage, open the source `index.html` in your editor or GitHub's file editor. Paste the **complete generated embed** after the page heading and immediately before `<!--knott:content-->`. This places it above the collection. The publisher replaces everything between `<!--knott:content-->` and `<!--/knott:content-->`, so custom HTML belongs outside that region. Edit source files; `dist/` is regenerated at each build.

Commit this HTML edit using local Git or GitHub's file editor. It will be a normal repository commit, but it will not appear as a pending change in Knott's review. The current CMS tracks its managed YAML drafts, not files changed by another editor. Copy embed only copies text; it does not change a page or add an HTML draft. Publish the saved weave configuration as well so the embed can find its ID.

Once the section is placed, changes to that weave's type, conditions, name and button text use the normal Loom Save and Publish workflow. The HTML connection stays in place.

The section refers to a saved configuration:

```html
<section class="knott-weave" data-knott-weave="available-game-picker"></section>
```

The generated HTML loads `fabric/weaves/embed.js`. That small external module imports `createKnott` and `mountWeaves` from its own stable file location, reads the manifest's weave file and renders the named configuration. The publisher can adjust its `src` along with the stylesheet's `href`, so an embed works in the source theme preview and generated collection page. It does not contain a token or repository credentials. Several sections can share a page; one stylesheet link and one module loader are sufficient.

Renaming a saved weave or changing its Type keeps its ID. Save and Publish, then reload the website. The existing section reads the new configuration without copying new HTML. Saved configuration must be published before the public loader can find it. Read-only components use published data. Input forms use a separate draft client for their editable records and share Workbench's draft storage.

**Copy embed** becomes available when the form is saved and valid. Clipboard access may be unavailable in some local browser contexts; the code is selected for manual copying instead.

## Appearance and example

The theme owns placement and appearance. The optional `fabric/weaves/style.css` supplies the same flat component used in the preview. Override `.knott-weave`, `.knott-weave-title`, `.knott-weave-selection`, `.knott-weave-status` and `.knott-weave-action` in a theme stylesheet.

The Loom uses plain text for context labels, headings and field labels. Icons mark actions and help controls. The Preview and Conditions hints open below their headings, keeping the heading and help control in place.

Open `/fabric/examples/weaves/` for a small example: the first saved randomiser above its collection list. This example reads files, so local browser drafts must be exported into the project, or committed and pulled, before they appear. Build first if you want clean detail-page links to open locally.

An ordinary record result links to its page. **Entry only** records and Strings with Pages disabled appear as plain text. The weave still receives their data.

## Saving and removing

Save stages the manifest's configured weave YAML, normally `fabric/weaves/saved.yaml`. Publish reviews it alongside other saved files and commits it through the existing workflow. Unsaved form changes are not part of that review. Switching workspaces does not save or discard anything.

Changing to a different saved weave or choosing New asks before discarding an unfinished form. **Discard** reloads its saved draft. **Delete** stages removal of that configuration; after publication, placed embeds for that ID show that it is missing. Remove those sections from your HTML, or restore the configuration. Knott does not scan arbitrary handwritten HTML or JavaScript for references.

If the same weave changed elsewhere, Save leaves your form intact and asks you to reload its saved version. Malformed saved YAML is reported without replacing the file.

Older embeds containing a `data-knott-config` JSON block keep their copied settings. They remain supported; use Copy embed from this Loom to replace one with a saved-ID connection.

Named embeds copied before 03C.2 used an inline script containing relative imports. Those imports could break when a theme template moved to a generated URL. Apply 03C.2, set the source-file path in View code and replace the complete old block with newly copied code. Working embeds in ordinary HTML can remain as they are.
