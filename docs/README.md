# Knott / Short guide

Start with one page; follow another when you need it.

| Task | Guide |
| --- | --- |
| Run Knott, start a repository, publish it | [Getting started](getting-started.md) |
| Edit data, structure a string, make a weave | [Workbench and Loom](workbench.md) |
| Render and style a public fabric | [Fabric and themes](fabric.md) |
| Fetch and modify data in JavaScript | [API](api.md) |
| Apply a TAR increment or undo one | [Updates](updates.md) |
| Understand the project's boundaries | [Decisions](decisions.md) |

`knott.yaml` connects string names to schema and data files. `schemas/` defines their fields. `strings/` holds the records. `core/` reads and validates them; `workbench/` provides an editing interface. Optional `weaves/` consume data. The example fabric starts at the root `index.html`.

Changes are tracked in [CHANGELOG.md](../CHANGELOG.md). These are working notes for the prototype, kept deliberately short.
