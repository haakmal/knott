# Data API

From a page at the project root:

```js
import { knott } from './knott/core/knott.js';
const games = await knott.get('games');
const pool = games.filter(game => game.available);
```

Adjust nested-page imports. Results are copies of ordinary objects/arrays.

| Method | Result |
| --- | --- |
| `config()` / `schema(name)` | Manifest / structure |
| `get(name, id?)` | All records, or one record / `null` |
| `add(name, data)` | Validated record with stable ID |
| `update(name, id, patch)` | Updated record |
| `remove(name, id)` | Remove an unreferenced record |
| `refresh(name)` | Refresh published files, retaining drafts |
| `subscribe(name, fn)` | Subscription; returns unsubscribe function |

These are async except `subscribe`. Use `'*'` for all changes. Writes stage drafts, not commits.

```js
await knott.createString({ id: 'notes', label: 'Notes',
  fields: [{ name: 'title', type: 'text' }, { name: 'body', type: 'markdown' }]
});
await knott.setStringPublishing('notes', { enabled: true, path: 'notes' });
await knott.setFabric({ theme: 'editorial', string: 'notes' });
await knott.setPublishing({ enabled: true, branch: 'main' });
```

`setPublishing` also accepts `siteUrl` and `workflow` (default `knott-publish.yml`). Status checks require a successful `deploy` job.

`setSchema(name, schema)` validates existing data without migrating values. `presentation.detail` is an ordered field-key array; see [Fabric](fabric.md).

## Source and drafts

`readFile(path)` reads source. `stageFile(path, source)` stages managed data, schema or weave YAML; use settings methods for the manifest. `files()` returns managed files. `changes()` returns pending `{path, source, base}` entries; `status()` reports pending count and storage availability.

`resetDrafts()` discards drafts. `acceptChanges(files)` acknowledges committed versions while deployment catches up. These are async except `changes` and `status`.

To ignore browser drafts:

```js
import { createKnott } from './knott/core/knott.js';
const published = createKnott({ storage: null });
```

## Weaves

```js
import { randomPick } from './fabric/weaves/runtime.js';
const choice = randomPick(pool); // null for an empty pool
```

See [weaves](../fabric/weaves/README.md) for filter, counter and embedding functions. The Loom UI is deferred.
