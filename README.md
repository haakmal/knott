# knott.

A small Git-based CMS with an optional static publisher.

**Prototype 03D · 0.5.0**

Edit YAML in the browser and publish clean HTML URLs. Ordinary HTML, CSS and JavaScript; no framework, database or package installation.

## Start

From the project folder:

```sh
python3 -m http.server 8000
```

Open [the workbench](http://localhost:8000/knott/) or [homepage](http://localhost:8000/). Serve the whole folder rather than opening HTML directly.

Select a **String**, then choose **Knots** for records or **Fields** for structure. **Presentation** controls the selected string's display. String actions includes creation, export and removal. Removing a string keeps its YAML files; see the workbench guide for references and recovery.

The header switches between **Workbench** and **Loom**. Each keeps its working state, including unfinished forms. Loom creates Randomisers, Filtered lists, Counters and Input forms. Choose a Type and String, configure it, try the preview, then Save and Copy embed. **Selection and labels** optionally limits matching knots and chooses their displayed field. A placed embed follows its saved ID; publishing changes its output without replacing the HTML. See the [Loom guide](docs/loom.md) and [Weave recipes](docs/weave-recipes.md).

An **Input form** adds a knot or updates a chosen knot using fields from its String. **Check input** in the Loom preview validates without saving. **Save draft** on the website saves in the current browser; open Workbench at the same project URL to review and Publish. Forms do not send visitors' submissions to your repository. Existing read-only weaves continue to show published data until publication and reload.

The initial embed is placed in a source HTML file using a local editor or GitHub's file editor, then committed through Git. Knott currently stages managed YAML drafts, not external HTML edits. For the homepage, insert the complete embed before the `knott:content` opening comment; the publisher replaces the contents of that marked region.

The root `index.html` controls the homepage. A theme's `index.html` controls collection pages and its theme preview. The embed path is relative to the **source HTML file**: `./` for the root homepage and `../../../` for `fabric/themes/index/index.html`. The external embed loader keeps its imports valid when a template is published at a different URL. Replace older inline embed blocks in templates with newly copied code; see [Loom](docs/loom.md).

A knot can be **Entry only**: it stays in lists and data without opening a page or modal. Its slug is retained if you enable a page later. Disable Pages for a whole string to use it as a collection of data points.

**Save** keeps a browser draft. **Publish** lets you choose and review pending files, then commits the selected files; GitHub Actions builds and deploys the site. Set up Repository and Publishing in the project menu, and select GitHub Actions as the Pages source once. With publishing disabled, use **Commit**.

Repository connections survive refresh in the same tab. Select **Remember on this device**, then connect or **Reconnect**, to retain the connection after closing the browser. Credentials are stored separately from project files and draft exports. If a file changed in GitHub, review its remote and proposed YAML in the browser, apply a local resolution, then publish. See [Publishing](docs/publishing.md).

Browser drafts do not change files on disk. Export them, or commit and pull, before building locally.

Use an Input form on **Play history** to log a play, or one on **Games** to edit notes and availability. [Weave recipes](docs/weave-recipes.md#record-a-play) gives both configurations. For custom filters, a navigation bar and more specialised interactions, see [Weave patterns](docs/weave-patterns.md). The earlier board-game example demonstrates play history, counts, last-played dates and local draft logging.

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
