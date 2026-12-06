# knott.

A small Git-based CMS with an optional static publisher.

**Prototype 03C.9 · 0.4.9**

Edit YAML in the browser and publish clean HTML URLs. Ordinary HTML, CSS and JavaScript; no framework, database or package installation.

## Start

From the project folder:

```sh
python3 -m http.server 8000
```

Open [the workbench](http://localhost:8000/knott/) or [homepage](http://localhost:8000/). Serve the whole folder rather than opening HTML directly.

Select a **String**, then choose **Knots** for records or **Fields** for structure. **Presentation** controls the selected string's display. String actions includes creation, export and removal. Removing a string keeps its YAML files; see the workbench guide for references and recovery.

The header switches between **Workbench** and **Loom**. Each keeps its working state, including unfinished forms. Loom creates Randomisers, Filtered lists and Counters: choose a Type and String, add optional conditions, try the live preview, then Save and Copy embed. **Selection and labels** optionally limits the weave to specific knots and chooses the field shown in its results. Changing Type keeps the conditions, selection and saved ID. A placed embed follows that ID; publishing changes its output without replacing the HTML. See the [Loom guide](docs/loom.md). [Weave recipes](docs/weave-recipes.md) provide filtered lists, counts, shortlists, date ranges, visitor controls and a picker informed by recorded plays.

The initial embed is placed in a source HTML file using a local editor or GitHub's file editor, then committed through Git. Knott currently stages managed YAML drafts, not external HTML edits. For the homepage, insert the complete embed before the `knott:content` opening comment; the publisher replaces the contents of that marked region.

The root `index.html` controls the homepage. A theme's `index.html` controls collection pages and its theme preview. The embed path is relative to the **source HTML file**: `./` for the root homepage and `../../../` for `fabric/themes/index/index.html`. The external embed loader keeps its imports valid when a template is published at a different URL. Replace older inline embed blocks in templates with newly copied code; see [Loom](docs/loom.md).

A knot can be **Entry only**: it stays in lists and data without opening a page or modal. Its slug is retained if you enable a page later. Disable Pages for a whole string to use it as a collection of data points.

**Save** keeps a browser draft. **Publish** lets you choose and review pending files, then commits the selected files; GitHub Actions builds and deploys the site. Set up Repository and Publishing in the project menu, and select GitHub Actions as the Pages source once. With publishing disabled, use **Commit**.

Repository connections survive refresh in the same tab. Select **Remember on this device**, then connect or **Reconnect**, to retain the connection after closing the browser. Credentials are stored separately from project files and draft exports. If a file changed in GitHub, review its remote and proposed YAML in the browser, apply a local resolution, then publish. See [Publishing](docs/publishing.md).

Browser drafts do not change files on disk. Export them, or commit and pull, before building locally.

For input-driven filters, play logging and a navigation bar made from data, see [Weave patterns](docs/weave-patterns.md). These use the current API with small custom HTML/JavaScript; Loom's built-in components remain Randomisers, Filtered lists and Counters. The earlier board-game example already demonstrates play history, counts, last-played dates and local draft logging.

**Report an issue** opens the support repository configured in `knott/project.js`. It is separate from the repository connected for editing content. A fork can retain the upstream destination, replace it or hide the link. See [Workbench](docs/workbench.md#issue-destination).

The wordmark, standalone scribbled knot and favicon share one mark. Reusable SVG assets are in `knott/brand/`; see [Brand assets](docs/workbench.md#brand-assets).

## Layout

| Folder | Contents |
| --- | --- |
| `knott/` | Workbench, core, dependencies, tests and publisher |
| `data/` | Records and schemas |
| `fabric/` | Themes, site code, media and weaves |
| `docs/` | Guides |

`knott.yaml` connects them; `index.html` is the homepage. Generated `dist/` is ignored by Git. Board games are an example. `fabric/examples/weaves/` demonstrates a saved randomiser above a plain collection list; it reads published files only.

## Guides

[Start](docs/getting-started.md) · [Workbench](docs/workbench.md) · [Loom](docs/loom.md) · [Recipes](docs/weave-recipes.md) · [Publish](docs/publishing.md) · [Themes](docs/fabric.md) · [API](docs/api.md) · [Update](docs/updates.md) · [Decisions](docs/decisions.md) · [Changelog](CHANGELOG.md)

Use Node 24 for the publisher and tests:

```sh
node --test knott/tests/*.test.js
```

YAML saves normalise formatting and discard comments. Automated checks cover data, rendering, publishing and simulated Git operations; live authenticated deployment and browser rendering remain unverified here. Bundled dependency licences are retained with their files.
