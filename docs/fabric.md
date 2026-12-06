# Fabric and themes

A fabric is an ordinary website using Knott data. There is no theme engine and no build step.

## Try the same data three ways

| Page | Presentation |
| --- | --- |
| `/` or `themes/index/` | Index: one line per knot |
| `themes/editorial/` | Editorial: numbered entries and supporting fields |
| `themes/table/` | Table: primary and secondary fields as columns |

Open these relative to your project URL. The theme examples are independent of the workbench. The earlier board-game picker remains in `examples/boardgames/` for later experimentation.

## Choose a string

In `index.html`, change `games` to a string key from `knott.yaml`:

```html
<main data-string="games" data-view="list">
  <h1 id="title">Games</h1>
  <p id="status" role="status">Loading...</p>
  <div id="knots"></div>
</main>
<script type="module" src="assets/index.js"></script>
```

The optional `assets/index.js` renderer reads the string label and its schema's `presentation.primary` and `presentation.secondary`. Index uses only the primary field; Editorial and Table also use secondary fields. Set `data-string=""` to use the first configured string. Record order is the YAML order. Values are displayed as text (lists are joined; references display their stored IDs). The renderer does not write anything. In the same browser and project address, local drafts are visible; commit and deploy to share them with other visitors.

## Change the appearance

Each example has its own `index.html` and `style.css` in `themes/`. A shared, optional `themes/base.css` provides typography, neutral colour tokens and automatic light/dark appearance.

To use Editorial on the root page, change `data-view="list"` to `data-view="editorial"` and change `themes/index/style.css` to `themes/editorial/style.css`. For Table use `data-view="table"` and `themes/table/style.css`. You can also change the HTML and CSS directly or remove the renderer completely.

## Use Knott without the example renderer

```html
<ul id="games"></ul>
<script type="module">
  import { knott } from './core/knott.js';
  const games = await knott.get('games');
  for (const game of games) {
    const item = document.createElement('li');
    item.textContent = game.title;
    document.querySelector('#games').append(item);
  }
</script>
```

Adjust the import path for nested pages. The API handles data retrieval, and the HTML, CSS and JavaScript are yours to change. See [API](api.md) for other operations.
