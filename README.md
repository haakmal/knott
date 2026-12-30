<picture>
  <source media="(prefers-color-scheme: dark)" srcset="knott/brand/wordmark-light.svg">
  <img src="knott/brand/wordmark.svg" alt="Knott" width="220">
</picture>

# Knott

**A self-contained authoring system for structured information, composable websites and personal applications.**

Knott separates what information exists, what it does and where it appears. Manage structured content, author reusable interactions, interpret information through visualisations, and compose a website from the same underlying data — in a browser. Repository-backed authoring retains Git as its source of truth.

Content lives in human-readable YAML. Themes use ordinary HTML, CSS and JavaScript. Git preserves the history. The standard repository deployment needs no application server or database. Standalone device applications can save directly to IndexedDB, export and restore records, and optionally synchronise with a self-hosted SQLite service. No Knott account or cloud service is required. See [Persistence architecture and setup](docs/persistence.md). Statistical results are calculated from existing records, not stored as duplicate data.

[Handbook](docs/handbook/start.md) · [Reference guides](docs/README.md) · [Releases](https://github.com/haakmal/knott/releases)

## Three authoring workspaces

| Workbench | Loom | Fabric |
| --- | --- | --- |
| **Structure content** | **Compose functionality** | **Compose the website** |
| Strings, typed Fields, Knots, references, drafts and bulk editing. | Weaves, Aggregates, Chains, typed connections, previews and explicit Actions. | Pages, navigation, reusable Threads, theme layouts and component placement. |

Settings lives in the site menu and connects repository access, website configuration, updates, and local appearance and accessibility preferences. Choose Basic or Advanced in Experience to see only the authoring tools you need. Both levels preserve the same project and published functionality.

## The working model

| Concept | Responsibility |
| --- | --- |
| String | A named collection of related records. |
| Knot | One record with a stable identity. A Knot need not have a page. |
| Field | A typed property of a Knot, including references and structured lists. |
| Weave | A reusable operation that reads data or explicitly writes a change according to the storage workflow. |
| Aggregate | A read-only Weave for grouped, numeric and relational calculations, with independent visualisation. |
| Thread | A derived collection. Saved conditions can be reused across Pages; visitor filters remain local to each Page. |
| Chain | A sequence or graph of connected stages with typed inputs and outputs. |
| Page | An independent website destination with content, components and a layout. |
| Fabric | The authoring and presentation layer connecting Pages, components, navigation and themes. |

One collection can power many destinations. A boardgame collection, for example, can supply a shelf, a play-history view, a two-player shortlist, a game picker and connected statistics without duplicating its records. Recipe Book and Boardgame Shelf are independent examples of Knott's core and theme architecture.

## Start

Clone or fork this repository, or use a full project starter. Use Node 24 or newer (see `.nvmrc`). The standard source tree has no package-installation step.

```sh
nvm install
nvm use
npm run dev
```

Open `http://localhost:8000/knott/` for the authoring environment, `/` for the website and `/docs/` for the handbook. Use a distinct local port for each project to isolate browser drafts and connection settings.

## Author and publish

1. Define and edit Strings, Fields and Knots in Workbench.
2. Create reusable Weaves and connect Chain stages in Loom. Use Aggregates to calculate and visualise stored or related information.
3. Compose Collection, Content, Composed or Interaction Pages in Fabric. Attach saved Threads where a filtered collection is needed; arrange navigation independently of the data model.
4. Choose a theme and configure the project through Settings. Themes control design, including opt-in Page layouts and navigation slots.
5. Save drafts, mark records ready, and review changes before publishing.

Connect your own GitHub repository through the site menu → Settings → Repository. Enable GitHub Pages with GitHub Actions as the deployment source, and use the included publishing workflow. The browser commits approved source changes; GitHub Actions builds and deploys the site. A commit and a successful deployment are separate events.

For local verification:

```sh
npm run check
npm run publish:site -- --base-url http://localhost:8123/
node knott/dev.mjs --root dist --port 8123
```

The publisher builds the actual source files into `dist/`; unfinished browser edits are not included. Do not edit generated output. Existing homepage, String and Knot routes work alongside independently authored Pages. Themes without managed navigation support keep their existing menus.

## Documentation

- [Start and terminology](docs/handbook/start.md)
- [Structured content](docs/handbook/content.md)
- [Weaves and Chains](docs/handbook/weaves.md)
- [Aggregate Weaves and visualisation](docs/aggregate.md)
- [Fabric, Pages, Threads and navigation](docs/handbook/fabric.md)
- [Publication and recovery](docs/handbook/publish.md)
- [Extending Knott](docs/handbook/develop.md)
- [API and reference guides](docs/README.md)
- [Release and upgrade policy](docs/stable-releases.md)
- [Contributing](CONTRIBUTING.md) · [Changelog](CHANGELOG.md)

## Project ownership and boundaries

`knott.yaml`, schemas, content, saved interactions, homepage, media and custom themes belong to the project. Core updates are reviewed, checksum-checked overlays; they preserve repository history and do not replace project files. Local appearance and accessibility preferences are not published.

Published data is public, including records marked Entry only. Thread conditions control presentation, not access to data. The optional Workbench login is a client-side convenience gate, not a security boundary. Repository authorization governs writes. Never commit credentials.

## Releases

Knott 1.3 introduces Basic and Advanced authoring levels on the 1.2 Aggregate Weaves and 1.1 Fabric Pages foundation. Aggregates are content analytics, not visitor tracking. Historical 04.x releases and Git history are retained. Stable releases use major.minor.patch; companion themes have independent versions.

[Releases](https://github.com/haakmal/knott/releases) · [MIT licence](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md)
