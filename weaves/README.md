# Weaves

Weaves are optional functions and interfaces using the Knott data API. The core does not require them.

The first runtime provides **Filter**, **Randomiser** and **Counter**. The Loom configures those same functions; its preview does not evaluate arbitrary source code.

## Configuration

```yaml
id: game-picker
name: Game picker
type: randomiser
source: games
display: title
filters:
  - field: available
    operator: eq
    value: true
selectedIds: []
buttonLabel: Pick a game
```

Use operators offered by the Loom; see `runtime.js` for the accepted values. Filters are combined with AND. An empty `selectedIds` array permits all matching knots.

Configurations are stored as an array in `weaves/saved.yaml`. Saving one in the Loom creates a local draft until you commit or export it.

## Use the functions

```js
import { knott } from '../core/knott.js';
import { randomPick } from './runtime.js';

const games = await knott.get('games');
const pool = games.filter(game => game.available);
const choice = randomPick(pool);
```

`randomPick([])` returns `null`. Its optional `{random, weight}` argument supports controlled testing and application-defined weighting.

Other exports:

| Export | Purpose |
| --- | --- |
| `filterKnots(knots, filters)` | Apply typed conditions |
| `select(knots, config)` | Apply conditions and selected IDs |
| `counter(knots)` | Count records |
| `runWeave(config, knots)` | Run a configured weave |
| `mountWeave(root, {knott, config})` | Mount one interaction |
| `mountWeaves(document, {knott})` | Mount declared interactions |
| `generateSnippet(config, {basePath})` | Produce an HTML/module snippet |

## Embed one

Configure a weave in the Loom and copy its generated code. It includes a `data-knott-weave` section, an inert JSON configuration and module imports. Multiple copies can share a page.

The default import base `./` is appropriate at the project root. Use `../` for a page one directory below it. The generated interface uses ordinary HTML that can be styled with your own CSS.

Exported code and saved configuration are separate artifacts. Hand-editing a snippet does not update its Loom configuration. No Loom UI is required to run the exported weave.

