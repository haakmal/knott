# Decisions

YAML holds records and schemas; Git holds history; browser storage holds drafts. The framework-free core bundles its YAML parser. Four folders separate system, content, site and guides.

Editing needs no build. Node produces real HTML pages; GitHub Actions runs it after commits. Commit and deployment success remain distinct. Stable IDs and optional slugs keep title edits from changing URLs. Redirect management is deferred.

Schemas select data; editable HTML/CSS themes control layout. Board games are the reference application, not a core constraint. Weaves use the same API. The Loom and visual composition remain deferred.

No account system, media pipeline, nested-field builder, automatic merging or untrusted-plugin sandbox is included. Git writes compare source and use non-forced updates. Browser writes reject detected overlaps; there is no live collaborative editing.

Markdown is limited and raw HTML is escaped. Templates/scripts are trusted code. YAML saves preserve values, not comments or formatting.
