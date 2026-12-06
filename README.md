# knott.

A small Git-based CMS with an optional static publisher.

**Prototype 03B.3.1 · 0.3.8**

Edit YAML in the browser and publish clean HTML URLs. Ordinary HTML, CSS and JavaScript; no framework, database or package installation.

## Start

From the project folder:

```sh
python3 -m http.server 8000
```

Open [the workbench](http://localhost:8000/knott/) or [homepage](http://localhost:8000/). Serve the whole folder rather than opening HTML directly.

Select a **String**, then choose **Knots** for records or **Fields** for structure. **Presentation** controls the selected string's display. String actions includes creation, export and removal. Removing a string keeps its YAML files; see the workbench guide for references and recovery.

A knot can be **Entry only**: it stays in lists and data without opening a page or modal. Its slug is retained if you enable a page later. Disable Pages for a whole string to use it as a collection of data points.

**Save** keeps a browser draft. **Publish** reviews and commits pending files; GitHub Actions builds and deploys the site. Set up Repository and Publishing in the project menu, and select GitHub Actions as the Pages source once. With publishing disabled, use **Commit**.

Browser drafts do not change files on disk. Export them, or commit and pull, before building locally.

## Layout

| Folder | Contents |
| --- | --- |
| `knott/` | Workbench, core, dependencies, tests and publisher |
| `data/` | Records and schemas |
| `fabric/` | Themes, site code, media and weaves |
| `docs/` | Guides |

`knott.yaml` connects them; `index.html` is the homepage. Generated `dist/` is ignored by Git. Board games are an example. The Loom UI remains deferred.

## Guides

[Start](docs/getting-started.md) · [Workbench](docs/workbench.md) · [Publish](docs/publishing.md) · [Themes](docs/fabric.md) · [API](docs/api.md) · [Update](docs/updates.md) · [Decisions](docs/decisions.md) · [Changelog](CHANGELOG.md)

Use Node 24 for the publisher and tests:

```sh
node --test knott/tests/*.test.js
```

YAML saves normalise formatting and discard comments. Automated checks cover data, rendering, publishing and simulated Git operations; live authenticated deployment and browser rendering remain unverified here. Bundled dependency licences are retained with their files.
