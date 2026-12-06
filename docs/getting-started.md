# Getting started

## 1. Unpack and run

For a fresh checkout, unpack the Increment 02 full archive as below, then apply `knott-03A-workspace-update.tar` then `knott-03A.1-workbench-update.tar`, then `knott-03B-fabric-update.tar` in that order. Existing 0.3.1 installations need only 03B.

```sh
mkdir knott
tar -xf ~/Downloads/knott-02-prototype-full.tar -C knott
cd knott
tar -xf ~/Downloads/knott-03A-workspace-update.tar
tar -xf ~/Downloads/knott-03A.1-workbench-update.tar
tar -xf ~/Downloads/knott-03B-fabric-update.tar
python3 -m http.server 8000
```

Open [localhost:8000/workbench/](http://localhost:8000/workbench/). The minimal fabric is at [localhost:8000/](http://localhost:8000/), with alternative [themes](http://localhost:8000/themes/). Stop the server with Ctrl+C when finished.

There is no build step or `npm install`. A current browser runs the application; Python only serves its static files locally.

## 2. Try a complete edit

1. Open **Games** and select a knot.
2. Change its notes, then **Save**.
3. Reload the page to check that the local draft remains.
4. Switch to **Strings**, select a field, and inspect its settings. Try the appearance toggle.
5. Open **Project menu (⋯) → Repository → Export drafts** to download changed files, or connect GitHub and commit them.

A saved draft belongs to this browser and project address. It does not edit the checkout served by Python. Browser storage can also be cleared; commit or export work you want to retain.

## 3. Start Git

In another terminal, from the project directory:

```sh
git init -b main
git add .
git commit -m "Start Knott prototype 0.3.2"
git tag v0.3.2
```

If Git asks for your identity, set `git config user.name` and `git config user.email` in this repository, then repeat the commit.

Create an empty GitHub repository without an initial README. Replace `YOUR-ACCOUNT` and `YOUR-REPOSITORY` below:

```sh
git remote add origin https://github.com/YOUR-ACCOUNT/YOUR-REPOSITORY.git
git push -u origin main
git push origin v0.3.2
```

Normal Git authentication is separate from the workbench's browser connection.

## 4. Publish

In GitHub **Settings → Pages**, choose **Deploy from a branch**, then `main` and `/(root)`. Keep the included `.nojekyll` file. See [GitHub's publishing guide](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

Project sites use an address such as `https://YOUR-ACCOUNT.github.io/YOUR-REPOSITORY/`. Knott uses relative paths so the same directory layout works below a repository prefix. Use that prefix for the workbench address too.

GitHub Pages normally serves the deployed files publicly, including YAML, even when the source repository is private. Repository privacy and site access are separate settings; [GitHub explains the distinction](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

## 5. Connect browser editing

Open **Repository** in the project menu (⋯). Enter `owner/repository`, the branch and a fine-grained GitHub token limited to that repository with **Contents: read and write**. The branch must already contain Knott. The token remains in memory and must be re-entered after reloading.

Save local drafts first. **Commit** sends the pending files in one commit. If remote content changed, Knott stops and retains the drafts. See [GitHub's reference API permissions](https://docs.github.com/en/rest/git/refs#update-a-reference).

Commits made in the browser are remote commits. Before working from your local checkout again, use `git pull --ff-only`.

## Checks and common fixes

```sh
node --test tests/*.test.js
```

Node 20+ is only needed for these checks. Git integration tests simulate the API; a real authenticated write has not been verified for this release. Automated checks cover data and generated code, while browser interaction and visual review remain unverified.

- **Blank page or failed data load:** serve the project root through HTTP, then check the browser console.
- **Changes appear only on one device:** they are local drafts; commit them and let Pages redeploy.
- **Git cannot fast-forward:** save your work, inspect `git status` and `git log --oneline --all --graph`; resolve the divergence before applying an update. Do not force-push to bypass it.
- **Cannot commit in the workbench:** check the selected branch, token scope, token expiry and any branch rules.

