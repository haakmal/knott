# Getting started

For an existing installation, follow [Updates](updates.md) and use the update archive for your installed version. The full archive is a starter for an empty folder.

## Source preview

From the project folder:

```sh
python3 -m http.server 8000
```

| Path | Purpose |
| --- | --- |
| `/knott/` | Workbench |
| `/` | Homepage and detail previews |
| `/fabric/themes/` | Three theme examples |
| `/fabric/examples/boardgames/` | Earlier game-picker example |

Any static development server can replace Python. No Node process is needed for editing. Browser drafts belong to the browser and project URL, including its port. Repository → **Export drafts** downloads changed YAML files; review and extract them at the project root to update disk files. Alternatively, commit through the workbench and pull that commit locally.

## New repository

For a new starter directory only, create an empty GitHub repository and replace the remote below:

```sh
git init
git add .
git commit -m "Start Knott"
git branch -M main
git remote add origin https://github.com/YOUR-NAME/YOUR-REPOSITORY.git
git push -u origin main
```

Keep the included `.github/workflows/knott-publish.yml`. In GitHub select **Settings → Pages → Build and deployment → Source → GitHub Actions**, then [connect the workbench](publishing.md).

## Generated pages

Follow [the local build steps](publishing.md#local-test) with Node 24. Browser drafts must reach disk first. Generated `/games/azul/` is a real HTML page and supports refresh and reading without JavaScript.
