# Publishing

The browser commits source. GitHub Actions runs Node, generates `dist/` and deploys it. Routine publishing needs no terminal or local Node service.

## Set up once

1. Add the project and `.github/workflows/knott-publish.yml` to GitHub.
2. Select **Settings → Pages → Build and deployment → Source → GitHub Actions**.
3. Connect **Repository** in the workbench to the publishing branch.
4. In **Publishing**, enable **Publish site**, select the theme/homepage string and enable individual pages. Save.

A fine-grained token needs **Contents: read and write**; **Actions: read** is optional for status checks. It stays in session memory. Installing workflow files with a token may also require **Workflows: write**. Ordinary content edits do not modify workflows.

The workflow reads its branch from `knott.yaml` and uses GitHub's configured Pages URL, including project prefixes/custom domains.

## Daily use

Edit → **Save** → **Publish** → review files → **Publish to GitHub**.

If drafts change after review, reopen it. Git conflicts stop the write and retain drafts. **Published** requires the matching commit's deployment job to succeed. Failure or unavailable status retains a GitHub link. Checks stop after a bounded interval; **Check publishing** resumes them. Commit success alone is not deployment success.

Disable site publishing for data-only **Commit**. Disabling a string's **Pages** suppresses its generated pages and gives plain labels in source previews too.

## Entry-only knots

Use **Entry only** beside a knot's Page slug to retain that record as data without an individual page or preview modal. It remains listed and available to references and weaves. No page URL is added to the sitemap. The next successful build removes any previously generated page for it; redirects are not created.

The stored slug is retained. Switching Entry only off restores normal page eligibility when the string's Pages setting is enabled; conflicting or invalid slugs must be corrected first.

## Public files

The deployed site includes the workbench and its YAML/schema files, including entry-only knots and strings with pages disabled. These are display/publication settings, not privacy controls. A private repository does not make its Pages site or deployed files private. Keep only intended site content here.

## Local test

Export drafts to disk, or commit and pull first. With Node 24:

```sh
node knott/publish.mjs --base-url http://localhost:8000/
python3 -m http.server 8000 --directory dist
```

Rebuild after changes. HTML works without JavaScript. Optional flags include `--base-path /project/` and `--out preview`; existing non-Knott output folders are protected.

## GitHub references

[Pages setup](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site) · [Custom workflows](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) · [Workflow run API](https://docs.github.com/en/rest/actions/workflow-runs) · [Pages visibility](https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site)
