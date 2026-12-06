# Data API

From a page at the project root:

```js
import { knott } from './knott/core/knott.js';
const games = await knott.get('games');
const pool = games.filter(game => game.available);
```

Adjust nested-page imports. A string is a collection, a knot is one record, and fields describe its typed values. Results are copies of ordinary objects/arrays.

| Method | Result |
| --- | --- |
| `config()` / `schema(name)` | Manifest / structure |
| `get(name, id?)` | All records, or one record / `null` |
| `add(name, data)` | Validated record with stable ID |
| `update(name, id, patch, {expected}?)` | Updated record, with an optional stale-field check |
| `remove(name, id)` | Remove an unreferenced record |
| `removeString(name)` | Unregister a collection; return removal summary |
| `refresh(name)` | Refresh published files, retaining drafts |
| `subscribe(name, fn)` | Subscription; returns unsubscribe function |

These are async except `subscribe`. Use `'*'` for all changes. Writes stage drafts, not commits.

For a form that stays open while other edits happen, include the original values of fields you are changing:

```js
const original = await knott.get('games', 'azul');
await knott.update('games', original.id, { notes: 'Played with four people.' }, {
  expected: { notes: original.notes }
});
```

The expected values are checked inside the write queue before merging. A mismatch rejects with `error.code === 'STALE_KNOT'`; keep the typed input and let the person review the newer record. An own expected key with `undefined` expects an absent field. Fields outside the patch are preserved. Existing three-argument calls retain their behavior.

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

## Entry-only records

`entryOnly` is optional Boolean record metadata. `true` suppresses that knot's page and preview; absent or `false` keeps normal behavior. It does not filter the record out of `get()`, references or weaves.

```js
import { isEntryOnly, knotHref } from './knott/core/routes.js';

await knott.update('games', 'azul', { entryOnly: true });
const game = await knott.get('games', 'azul');
isEntryOnly(game); // true
knotHref(await knott.config(), 'games', game, { basePath: '/collection/' }); // null

await knott.update('games', 'azul', { entryOnly: false });
```

An existing slug is retained; new entry-only records receive no automatic slug. Changing back applies the normal slug and collision rules, using the stable ID when no slug exists. Re-enabling checks active collection/page routes before saving, including other strings. Publishing also checks collisions with source files before replacing a build. Custom page links and modal triggers should use `knotHref()`; see [Fabric](fabric.md).

## Removing a string

```js
await knott.removeString('notes');
```

Returns `{id, label, files, homepage}` and stages a manifest change. It removes the string from the CMS and future generated pages, keeping data/schema YAML and saved file drafts. Other strings' reference fields block removal even without records; saved weaves must also stop using it. A removed homepage falls back to the first remaining string, or `null` when none remain.

Restore its manifest entry through Git or manual editing with the original data/schema paths. `createString` rejects paths occupied by visible files or drafts; Git also checks remote paths before committing. After removed files stop being served by Pages, a reused key may be rejected at commit instead of creation. Retained files are not overwritten.

## Source and drafts

`readFile(path)` reads source. `stageFile(path, source)` stages managed data, schema or weave YAML; use settings methods for the manifest. `files()` returns managed files. `changes()` returns pending `{path, source, base}` entries; `status()` reports pending count and storage availability.

`resetDrafts()` discards drafts. `acceptChanges(files)` acknowledges committed versions while deployment catches up. These are async except `changes` and `status`.

`reconcileChanges(entries)` applies explicitly reviewed file resolutions as one local transaction. Each entry contains the inspected draft's `path`, `base` and `source`, the GitHub `remoteSource` (text or `null` for a missing file), and the chosen `resolvedSource` text. It checks the expected drafts, validates the combined managed data and uses the inspected remote source as the new base. Choosing the remote text clears only that pending file. It does not commit, force a branch update or discard unrelated drafts. Use the Workbench's GitHub review for normal editing; `acceptChanges()` is for confirmed writes or exactly already-applied source, not bypassing a conflict.

The GitHub adapter's `review(changes)` reads one immutable head and returns per-file `ready`, `already-applied` or `conflict` states. `commit()` skips exact already-applied files, returns their count as `alreadyApplied`, and reports the number of actual writes in `files`. If `files` is zero, no new commit or publishing run was created.

To ignore browser drafts:

```js
import { createKnott } from './knott/core/knott.js';
const published = createKnott({ storage: null });
```

This client ignores saved browser drafts. Its write methods are still in-memory methods; `storage: null` is not a read-only permission. A form that must reach Workbench needs a draft-aware client with `status().storageAvailable`, and must handle a rejected write when storage fails. The standard input-weave loader manages that separate client for you.

## Weaves

```js
import { randomPick } from './fabric/weaves/runtime.js';
const choice = randomPick(pool); // null for an empty pool
```

See [weaves](../fabric/weaves/README.md) for filtering, counting, validation and mounting. The [Loom](loom.md) creates Randomisers, Filtered lists, Counters and Input forms. Their YAML `type` values are `randomiser`, `filter`, `counter` and `form`. Optional **Selection and labels** controls edit `selectedIds` and `display`. Input forms add `mode`, `fields` and an optional `targetId`. [Weave recipes](weave-recipes.md) give complete configurations and custom page examples using these APIs.

```js
import { loadWeaves, generateEmbed } from './fabric/weaves/runtime.js';
const saved = await loadWeaves(knott); // honours the manifest's weaves path
const html = generateEmbed(saved[0].id, { basePath: './' });
```

`generateEmbed()` references a saved ID. Its external loader reads published configuration and keeps ordinary read-only results published-only. Input forms share a separate draft-aware client. Changing a saved weave's type in Loom retains that ID; Save and Publish updates the placed component without new HTML. `generateSnippet()` retains the earlier inline configuration format; changing a saved weave does not update an inline snapshot. Both mounting functions return a cleanup function.

For a manual input component, explicitly supply the writer, or set `preview: true` to validate without writing:

```js
import { mountWeave } from './fabric/weaves/runtime.js';
const config = {
  type: 'form', source: 'plays', mode: 'create',
  name: 'Log a play', fields: ['game_id', 'date', 'players']
};
const dispose = await mountWeave(element, {
  knott: published, writer: knott, config
});
// In a preview instead: { knott, config, preview: true }
```

`writer` can also be a function returning a shared client, created only if an Input form needs it. Share one writer per page. The standard loader uses the same default project root and storage key as Workbench. A form saves local drafts, not Git commits or submissions to somebody else's browser. See the [input contract](../fabric/weaves/README.md#input-forms) for configuration and lifecycle details.

For `generateEmbed()`, `basePath` is relative to the HTML source file. It supplies an external `fabric/weaves/embed.js` script whose asset URL can be rebased during publishing. Use `../../../` when placing the embed in `fabric/themes/index/index.html`; the same markup then works in that theme preview and a generated collection page.
