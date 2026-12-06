# Weaves

The [Loom](../../docs/loom.md) configures a randomiser and renders the same component as the website. Filter, Randomiser and Counter operations are also ordinary JavaScript.

```js
import { knott } from './knott/core/knott.js';
import { randomPick } from './fabric/weaves/runtime.js';
const games = await knott.get('games');
const choice = randomPick(games.filter(game => game.available));
```

`randomPick([])` returns `null`; optional `{random, weight}` settings support deterministic tests and manual weighting. `filterKnots`, `select`, `counter` and `runWeave` return data without writing to the CMS. Conditions use AND; absent or empty `selectedIds` permits all matches.

## Saved configurations

Configurations are an array in the manifest's `weaves` path, defaulting to `fabric/weaves/saved.yaml`. Each has a stable unique `id`, `type` and source String. `loadWeaves(knott)` reads that list; `validateWeave(config, schema?)` checks its structure and optional schema-specific conditions.

```js
import { loadWeaves, generateEmbed } from './fabric/weaves/runtime.js';
const saved = await loadWeaves(knott);
const html = generateEmbed(saved[0].id, { basePath: './' });
```

`generateEmbed()` supplies a `data-knott-weave="saved-id"` section, optional `style.css` and module loader. It uses `createKnott({storage:null})` so public widgets read published files only. Configuration changes reach the placed widget after Save, Publish and a page reload. Changing its name keeps the ID. Deleted IDs report a missing configuration.

## Rendering

```js
import { mountWeave, mountWeaves } from './fabric/weaves/runtime.js';
const dispose = await mountWeave(element, { knott, config });
// Or mount all data-knott-weave sections in a page:
const disposePage = await mountWeaves(document, { knott });
```

Both return cleanup functions. Pass a draft-aware client for previews or `createKnott({storage:null})` for public pages. The mount functions accept `basePath` for clean route links and `linkTarget: '_blank'` for previews. The default base path comes from the runtime module's site-root location, including a GitHub Pages project prefix. `mountWeave` also accepts `onResult` and `observe: false` for manual subscription management.

Display defaults to the source schema's primary field. Eligible results use the shared clean-URL helper; entry-only records and Strings without pages remain plain text. Multiple sections mount once and can be cleaned up and remounted. `style.css` is optional; ordinary theme CSS can override its component classes.

## Earlier inline snippets

`generateSnippet(config, {basePath:'./'})` keeps the original copied-configuration format. Its `data-knott-config` JSON is a snapshot: later saved configuration edits do not update it. Named and inline sections may share a page. Use `../` for either generator when the served HTML page is one URL directory below the site root.
