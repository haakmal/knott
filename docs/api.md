# Data API

Import the core from a page inside your project:

```js
import { knott } from './core/knott.js';

const games = await knott.get('games');
const fourPlayers = games.filter(game =>
  game.available &&
  game.min_players <= 4 &&
  game.max_players >= 4
);
```

Adjust the relative import for nested pages. The default instance locates the project relative to its own module, not the current page. Strings return ordinary arrays; knots return ordinary objects. Returned values are copies.

## Everyday methods

| Method | Result |
| --- | --- |
| `await knott.config()` | Project manifest |
| `await knott.get(name)` | All knots in a string |
| `await knott.get(name, id)` | One knot, or `null` |
| `await knott.schema(name)` | Field and presentation definitions |
| `await knott.add(name, data)` | New knot with stable ID |
| `await knott.update(name, id, patch)` | Updated knot |
| `await knott.remove(name, id)` | Remove an unreferenced knot |
| `await knott.refresh(name)` | Fetch current published data and schema, retaining local drafts |
| `knott.subscribe(name, callback)` | Subscribe; returns an unsubscribe function |

Writes validate data and stage local drafts. They do not commit to Git automatically.

```js
const play = await knott.add('plays', {
  game_id: 'azul',
  date: '2026-12-06',
  players: 4
});

const unsubscribe = knott.subscribe('plays', async () => {
  const plays = await knott.get('plays');
  console.log(plays.length);
});

// When the component is removed:
unsubscribe();
```

Subscriptions communicate changes within the running application. They are not a real-time server channel.

## Structure and source

```js
await knott.createString({
  id: 'notes',
  label: 'Notes',
  fields: [
    { name: 'title', label: 'Title', type: 'text', required: true },
    { name: 'body', label: 'Body', type: 'textarea' }
  ]
});

const schema = await knott.schema('notes');
schema.fields[0].label = 'Heading';
await knott.setSchema('notes', schema);
```

`setSchema` checks the existing records against the proposed structure. Breaking changes reject; it does not migrate data. `createString` creates schema and data files and updates the manifest together.

`await knott.readFile(path)` returns source text. `await knott.stageFile(path, source)` stages a managed data, schema or weave file. These are the underlying operations used by the Loom to save configurations. Manifest changes go through `createString`.

`knott.changes()` returns pending files as `{path, source, base}`. `await knott.files()` returns the known project files. `knott.status()` reports pending file count and whether browser persistence is available. `await knott.resetDrafts()` discards local drafts; export anything needed first.

After a successful Git write, `knott.acceptChanges(committedFiles)` acknowledges the exact file versions sent. Edits made while the commit was running remain drafts. A committed snapshot stays visible while the static host catches up; `refresh` replaces it once the published source has caught up or changed again.

## Weaves

A weave can be a function operating on an array:

```js
import { randomPick } from './weaves/runtime.js';

const game = randomPick(fourPlayers);
console.log(game?.title ?? 'No matching games');
```

The optional runtime also exports `filterKnots`, `select`, `counter`, `runWeave`, `mountWeave`, `mountWeaves` and `generateSnippet`. See [weaves/README.md](../weaves/README.md) for configuration examples. Your own code can use standard array methods instead.

## A separate instance

```js
import { createKnott } from './core/knott.js';

const store = createKnott({
  base: new URL('./', import.meta.url)
});
```

A custom `fetcher` can be supplied for tests. The core is independent of the workbench and Loom.

