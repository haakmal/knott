# Weaves

Filter, Randomiser and Counter remain available while the Loom UI is deferred.

From a root page:

```js
import { knott } from './knott/core/knott.js';
import { randomPick } from './fabric/weaves/runtime.js';
const games = await knott.get('games');
const choice = randomPick(games.filter(game => game.available));
```

`randomPick([])` returns `null`; optional `{random, weight}` settings support tests and weighting.

Other exports are `filterKnots`, `select`, `counter`, `runWeave`, `mountWeave`, `mountWeaves` and `generateSnippet`. See `runtime.js` for arguments and operators.

Configurations are an array in `fabric/weaves/saved.yaml`, or the manifest's `weaves` path. Filters use AND; empty `selectedIds` permits all matches.

Generated snippets use ordinary HTML and inert JSON. Set `basePath: './'` at the project root, or `../` one folder below. Multiple snippets can share a page. Editing a snippet does not update its saved configuration.
