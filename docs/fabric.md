# Fabric and themes

Use the supplied renderer, replace it, or read the API directly. Publishing settings select the homepage string and theme:

```yaml
fabric:
  theme: index
  string: games
```

`fabric/themes/` contains Index, Editorial and Table, each with `index.html`, `knot.html` and `style.css`. Shared styles: `fabric/style.css`. List renderer: `fabric/app.js`. Source previews include drafts; generated pages remain static.

## Lists and pages

Schema presentation selects fields:

```yaml
presentation:
  primary: title
  secondary: [categories, min_players, max_players]
  detail: [notes, categories, available]
```

Omit `detail` for all fields, with the primary label as heading. Include `id` explicitly if needed. References show labels and link to enabled pages.

Enable pages in Publishing, or in the manifest:

```yaml
strings:
  games:
    label: Games
    schema: data/schemas/games.yaml
    data: data/strings/games.yaml
    publish: { enabled: true, path: games }
```

`id: azul` becomes `/games/azul/`. An explicit `slug` overrides the stable-ID fallback. Use lowercase letters, numbers, hyphens and underscores. Conflicting paths fail validation or the build.

## Templates

Root `index.html` is the homepage; collections use the theme index template. Comment slots retain source fallbacks:

```html
<h1 id="title"><!--knott:title-->Games<!--/knott:title--></h1>
<!--knott:content-->
<p id="status">Loading…</p>
<div id="knots"></div>
<!--/knott:content-->
```

Keep `knott:head` in `<head>` for metadata. The source renderer also needs `main[data-string][data-view]` and the IDs above. Empty data attributes use the manifest's string and theme.

Knot templates support `{{title}}`, `{{content}}`, `{{head}}`, `{{base}}`, `{{string}}` and `{{backHref}}`. The base includes leading/trailing slashes. Content and metadata are HTML; text values are escaped. Relative `href` and `src` attributes are rebased for generated pages. Templates are trusted code, not a general template language.

## Content

Markdown supports paragraphs, headings, lists, quotes, emphasis, links and code; raw HTML is escaped. Plain text retains line breaks. Images accept paths such as `fabric/media/azul.jpg` or HTTP(S) URLs. Relative links/images start at the project root; no media uploader is included.

`description` or `summary` supplies record metadata, falling back to `project.description`. A record's `image` can supply a social image. `publishing.siteUrl`, or the workflow's URL, enables canonical links and a sitemap. Local builds can override it with `--base-url`.

Weaves remain optional JavaScript. The board-game example is in `fabric/examples/boardgames/`; the Loom and visual placement controls remain deferred.
