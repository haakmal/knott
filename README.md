# knott.

**Data as material.** A purposefully limited, modular CMS for structured data stored in Git.

Strings hold collections of data. Knots are their records. The Loom helps configure small interactions called weaves. The site or application made from them is the fabric. Underneath these names are ordinary HTML, CSS, JavaScript and YAML.

## Try the prototype

From the project directory:

```sh
python3 -m http.server 8000
```

Open [the workbench](http://localhost:8000/workbench/) to manage data, or [the minimal fabric](http://localhost:8000/) to view the same data. Serve the whole project; opening an HTML file directly does not support the module and data requests.

No build or package installation is needed. The YAML parser is included locally. Python is only a convenient development server; a static host serves the deployed project.

## Increment 03B · 0.3.2

- Inspect, create and edit knots in one workspace, through a form or YAML source.
- Define string structures with typed fields and references.
- Use the full-width, columned data list and open a right-hand inspector on demand. Workbench and string selection live above the list. The Loom is temporarily hidden while its interface is reconsidered.
- Save changes as local browser drafts, then explicitly commit them to GitHub.
- Open contextual help with the question icons. Switch appearance with the header button, or choose Automatic, Light or Dark in Appearance. The workbench theme uses ordinary CSS; the fabric is independent.
- View the same string through three small, independent example themes: Index, Editorial and Table.

The homepage is now a plain list. [Themes](http://localhost:8000/themes/) demonstrates alternative presentations; the earlier [board-game experiment](http://localhost:8000/examples/boardgames/) remains available separately for future Loom work. The sample material is illustrative, not the owner's real collection. Knott itself contains no board-game rules.

### Saving has two steps

**Save** keeps an edit in this browser. **Commit** writes pending files to the connected repository. A local draft does not change the files on your computer, update another device, or become a Git commit. The Commit button appears when files are pending.

The GitHub connection uses a repository-scoped access token kept in memory for the session. It is not a separate Knott account. Git integration is covered by mocked tests; this release has not been verified against a live authenticated repository.

## Use the data directly

```html
<script type="module">
  import { knott } from './core/knott.js';
  const games = await knott.get('games');
  console.log(games);
</script>
```

The result is a normal JavaScript array. The workbench and Loom are optional consumers of the same API.

## Where to go next

- [Start, initialise Git and publish](docs/getting-started.md)
- [Use the workbench and Loom](docs/workbench.md)
- [Build and theme a fabric](docs/fabric.md)
- [Read the small API reference](docs/api.md)
- [Apply updates and roll back](docs/updates.md)
- [Project decisions](docs/decisions.md) and [changelog](CHANGELOG.md)

Run the automated checks with Node 20 or later:

```sh
node --test tests/*.test.js
```

Release verification covers the data layer, simulated Git operations, generated weave code and non-browser workbench interaction checks. Browser interaction and visual checks remain unverified in this release.

This is an early working prototype. Nested field builders, arbitrary plugin execution and visual page composition are outside this increment. YAML saves normalise formatting and do not retain source comments.
