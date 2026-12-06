# Loom

Open `/knott/` and select **Loom** in the header, or open `/knott/?view=loom`. It is a complete workspace beside Workbench. Switching views keeps both unfinished forms in memory. Save before closing the tab or reloading.

## Make a randomiser

1. Choose **New weave**.
2. Give it a **Name** and select its **String**.
3. Add optional **Conditions**. Every condition must match; none means all records.
4. Set the **Button text**, then try the preview.
5. **Save** the configuration as a browser draft.

For a game picker supporting four players, use Available **is** Yes, Minimum players **is at most** 4, and Maximum players **is at least** 4. The result label inherits the String's primary field. Numeric, date and Boolean conditions keep their types.

The preview is the same component used on the website. It reads saved local data drafts and the current weave form. Save a record in Workbench before testing that record's changes in Loom. Picking a result does not record a play or write data. Preview links open a new tab; eligible clean URLs need a published or locally built site.

New weaves are Randomisers. Existing Filter and Counter configurations remain available with the same source and condition controls. An existing explicit result field or selected-record restriction is retained and shown when it differs from the normal defaults.

## Place it in HTML

After saving, choose **Copy embed**. **View code** reveals the generated HTML and a path setting. Use `./` at the site root, `../` one URL directory below it, or `../../` two below it. Use the depth of the final served page. Paste the section where the component should appear; keep the stylesheet and module loader from the generated code.

The section refers to a saved configuration:

```html
<section class="knott-weave" data-knott-weave="available-game-picker"></section>
```

The complete generated embed imports `createKnott` and `mountWeaves`, reads the manifest's weave file and renders the named configuration. It does not contain a token or repository credentials. Several sections can share a page; one stylesheet link and one module loader are sufficient.

Renaming a saved weave keeps its ID. Change conditions in Loom, Save and Publish, then reload the website. The existing section reads the new configuration without copying new HTML. Saved configuration and data must both be published to reach visitors. The public loader ignores browser drafts.

**Copy embed** becomes available when the form is saved and valid. Clipboard access may be unavailable in some local browser contexts; the code is selected for manual copying instead.

## Appearance and example

The theme owns placement and appearance. The optional `fabric/weaves/style.css` supplies the same flat component used in the preview. Override `.knott-weave`, `.knott-weave-title`, `.knott-weave-selection`, `.knott-weave-status` and `.knott-weave-action` in a theme stylesheet.

Open `/fabric/examples/weaves/` for a small example: the first saved randomiser above its collection list. This example reads files, so local browser drafts must be exported into the project, or committed and pulled, before they appear. Build first if you want clean detail-page links to open locally.

An ordinary record result links to its page. **Entry only** records and Strings with Pages disabled appear as plain text. The weave still receives their data.

## Saving and removing

Save stages the manifest's configured weave YAML, normally `fabric/weaves/saved.yaml`. Publish reviews it alongside other saved files and commits it through the existing workflow. Unsaved form changes are not part of that review. Switching workspaces does not save or discard anything.

Changing to a different saved weave or choosing New asks before discarding an unfinished form. **Discard** reloads its saved draft. **Delete** stages removal of that configuration; after publication, placed embeds for that ID show that it is missing. Remove those sections from your HTML, or restore the configuration. Knott does not scan arbitrary handwritten HTML or JavaScript for references.

If the same weave changed elsewhere, Save leaves your form intact and asks you to reload its saved version. Malformed saved YAML is reported without replacing the file.

Older embeds containing a `data-knott-config` JSON block keep their copied settings. They remain supported; use Copy embed from this Loom to replace one with a saved-ID connection.
