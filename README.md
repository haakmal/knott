# Knott

**A Git-based authoring system for structured content and composable websites.**

Knott brings content management, interaction authoring and website presentation into one browser-based environment. Your data lives in human-readable YAML, your website is ordinary HTML, CSS and JavaScript, and your repository retains its history. No application server or database is required for the standard deployment.

## The system

| Concept | Purpose |
| --- | --- |
| String | A collection of related records |
| Knot | An individual record with a stable identifier |
| Field | A typed property of a Knot |
| Weave | A reusable operation that reads or explicitly changes data |
| Thread | Shared, temporary collection context |
| Chain | Connected stages with typed inputs and outputs |
| Fabric | The website and its presentation layer |

**Workbench** manages content and schemas. **Loom** authors Weaves and Chains. **Settings** connects the project, local preferences and website configuration. Fabric presents the results, through standard components or theme-defined headless interactions.

Knott is intended for collections, archives, directories, portfolios, journals and small data-driven applications. Recipe Book and Boardgame Shelf are examples of how the same core can support different information systems.

## Start

Clone or fork this repository, or use a project starter that includes Knott. For local development, use Node 24 or later (see `.nvmrc`). No package installation is required for the standard source tree.

```sh
nvm install
nvm use
npm run dev
```

Open `http://localhost:8000/knott/` for the authoring environment, `/` for the website and `/docs/` for the handbook. Use another port for a separate project to keep browser drafts and connection settings isolated.

## Publish

Fork or connect your own GitHub repository and enable GitHub Pages with GitHub Actions as the deployment source. Run the included publishing workflow on the intended branch. In Knott, connect under Settings → Repository. The token must have appropriate repository permissions; do not commit credentials.

Edit content, save unfinished drafts, mark records ready, and review the selected files before publishing. The browser commits source; GitHub Actions builds and deploys the site. Commit success and deployment success are separate events.

For local verification:

```sh
npm run check
npm run publish:site -- --base-url http://localhost:8123/
node knott/dev.mjs --root dist --port 8123
```

Checks use isolated fixture data. Publishing builds your actual source files into `dist/`; it does not include unfinished browser edits. Do not edit generated output.

## Documentation

- [Handbook](docs/handbook/start.md) — start, content, interactions, Fabric, publication and development.
- [Guide index](docs/README.md) — reference guides, including Chains, Settings and structured content.
- [Release and upgrade policy](docs/stable-releases.md) — upgrading from 04.x and the stable version convention.
- [Developer contribution guide](CONTRIBUTING.md) — architecture and verification.
- [Changelog](CHANGELOG.md) — development history.

## Project ownership

`knott.yaml`, content, schemas, saved interactions, homepage, media and custom themes belong to the project. Core updates use reviewed, checksum-checked overlays rather than replacing your repository. Local appearance and accessibility settings remain browser preferences.

The optional Workbench login is a client-side convenience gate, not a security boundary. Published data is public, including entry-only records. Use repository authorization for writes and keep secrets out of public files.

## Release

Knott 1.0.0 is the first stable product release, following the 04.x development series. The Git history and historical releases are retained. The new numbering uses major.minor.patch; theme versions remain independent.

[Releases](https://github.com/haakmal/knott/releases) · [MIT licence](LICENSE) · [Third-party notices](THIRD_PARTY_NOTICES.md)
