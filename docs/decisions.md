# Decisions

A string is a collection, a knot is a record, and a field is a typed value. The workbench selects the collection first, then offers Knots and Fields. Presentation belongs to the selected string. These names describe data, not separate applications or decorative themes.

YAML holds records and schemas; Git holds history; browser storage holds drafts. Repository credentials use separate project-scoped tab storage, with device persistence as an explicit choice; they never become managed files. The framework-free core bundles its YAML parser. Four folders separate system, content, site and guides. Removing a string unregisters it while retaining its files; restoring the manifest restores its connection to the CMS.

Editing needs no build. Node produces real HTML pages; GitHub Actions runs it after commits. Commit, repository connection and deployment are distinct states. Green Connected and red Local are the explicit colour exceptions; the rest of the workbench stays monochrome. Notifications allow time to read, pause on hover/focus and can be dismissed.

Schemas select data; editable HTML/CSS themes control layout. Board games are the reference application. Play history is a separate collection of events so counts and last-played dates can be derived. Other applications can use different strings and fields.

Workbench and Loom are separate views in one shell. The Workbench selects data; the Loom configures its use. Switching preserves unfinished forms. Shared project settings and publish review have their own dialog, independent of either workspace's editor.

Loom offers three output types: Randomiser, Filtered list and Counter. Conditions select the records; Type controls how to use them. Switching Type preserves the configuration and stable ID, with Button text shown only for Randomisers. Optional Selection and labels controls expose the existing selected-record restriction and result field. An absent or empty saved selection still means all matches; an unfinished empty choice in the interface blocks saving until records are chosen or All matching knots is restored. Missing selected IDs stay visible for explicit removal. Preview and website use the same small runtime. Named embeds resolve the manifest's weave file by stable ID; Save and Publish updates placed components, including type changes. Legacy inline snippets retain their copied configuration. The public embed ignores browser drafts; the Loom preview uses saved local data drafts and its current weave form. The theme owns placement and appearance. Visitor controls, weighting and cross-string calculations use custom JavaScript; drag-and-drop composition and play-history controls remain deferred.

A knot need not become a page. Optional `entryOnly: true` metadata keeps it available as data while giving it a plain list label, without a page, modal or sitemap entry. Whole strings can use the existing Pages switch. The shared route helper keeps previews, publishing and custom links consistent; the workbench still edits every knot. These settings do not hide the underlying data.

No new server, account system, media pipeline, nested-field builder, automatic merging or untrusted-plugin sandbox is introduced. Git writes compare source at one immutable head and use non-forced updates. Users choose which pending files to publish and explicitly resolve differing source in the project dialog. An exact already-applied draft needs no repeat Git write. Browser writes reject detected overlaps; there is no live collaborative editing.

Markdown is limited and raw HTML is escaped. Templates/scripts are trusted code. YAML saves preserve values, not comments or formatting. Stable IDs and optional slugs keep title edits from changing URLs; redirect management is deferred.
