# Weaves

The [Loom](../../docs/loom.md) configures Randomisers, Filtered lists and Counters, and renders the same components as the website. Type chooses the output; Conditions choose its records. Optional **Selection and labels** controls edit `selectedIds` and `display`. These operations are also ordinary JavaScript.

Start with [Weave recipes](../../docs/weave-recipes.md) for copyable configurations, a visitor-controlled player filter and a picker that favours fewer recorded plays. The examples use the current runtime and explain where each file belongs.

```js
import { knott } from './knott/core/knott.js';
import { randomPick } from './fabric/weaves/runtime.js';
const games = await knott.get('games');
const choice = randomPick(games.filter(game => game.available));
```

`randomPick([])` returns `null`; optional `{random, weight}` settings support deterministic tests and manual weighting. `filterKnots`, `select`, `counter` and `runWeave` return data without writing to the CMS. Conditions use AND; absent or empty `selectedIds` permits all matches.

## Saved configurations

Configurations are an array in the manifest's `weaves` path, defaulting to `fabric/weaves/saved.yaml`. Each has a stable unique `id`, `type` and source String. YAML type values are `randomiser`, `filter` and `counter`. Loom's Type control preserves the saved ID and other settings when switching between them. `loadWeaves(knott)` reads that list; `validateWeave(config, schema?)` checks its structure and optional schema-specific conditions.

```js
import { loadWeaves, generateEmbed } from './fabric/weaves/runtime.js';
const saved = await loadWeaves(knott);
const html = generateEmbed(saved[0].id, { basePath: './' });
```

`generateEmbed()` supplies a `data-knott-weave="saved-id"` section, optional `style.css` and external `embed.js` module. The loader uses `createKnott({storage:null})` so public widgets read published files only. Configuration changes reach the placed widget after Save, Publish and a page reload. Changing its name or type keeps the ID and existing embed. Deleted IDs report a missing configuration.

Its `basePath` starts at the HTML **source file**: `./` for root `index.html`, or `../../../` for `fabric/themes/index/index.html`. The publisher rebases the script `src` and stylesheet `href`. The loader's own imports resolve from its stable module location, so template previews and generated pages use the same snippet even at different URL depths.

## Rendering

```js
import { mountWeave, mountWeaves } from './fabric/weaves/runtime.js';
const dispose = await mountWeave(element, { knott, config });
// Or mount all data-knott-weave sections in a page:
const disposePage = await mountWeaves(document, { knott });
```

Both return cleanup functions. Pass a draft-aware client for previews or `createKnott({storage:null})` for public pages. The mount functions accept `basePath` for clean route links and `linkTarget: '_blank'` for previews. The default base path comes from the runtime module's site-root location, including a GitHub Pages project prefix. `mountWeave` also accepts `onResult` and `observe: false` for manual subscription management.

Display defaults to the source schema's primary field. An explicit `display` key selects another field for Randomiser and Filtered list labels; Counter retains it without displaying a record label. A non-empty `selectedIds` list restricts the source records before conditions are applied. In Loom, choosing specific knots requires at least one ID before Save; saved empty lists retain the existing unrestricted behavior. Eligible results use the shared clean-URL helper; entry-only records and Strings without pages remain plain text. Multiple sections mount once and can be cleaned up and remounted. `style.css` is optional; ordinary theme CSS can override its component classes.

## Earlier inline snippets

`generateSnippet(config, {basePath:'./'})` keeps the original copied-configuration format. Its `data-knott-config` JSON is a snapshot: later saved configuration edits do not update it. Named and inline sections may share a page. That legacy generator's inline imports resolve from the served page; use the external `generateEmbed()` loader for generated templates instead.

Saved-ID snippets copied before 03C.2 also contained inline imports. Working snippets on ordinary pages can remain. Replace the complete old block with newly generated code when using a template that publishes at a different URL depth.
