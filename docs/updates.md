# Releases and incremental updates

Each release has a version in `release.json` and an entry in `CHANGELOG.md`. Increment 03B is `0.3.2`, based on `0.3.1`.

The **full TAR** starts a new checkout. The **update TAR** overlays changed and new project files on an existing checkout. Neither contains a `.git` directory. Future increments follow the same convention; file removals or data migrations will be stated explicitly.

## Applying Increment 03B

Export or commit browser drafts first. From a clean 0.3.1 checkout:

```sh
git status --short
git pull --ff-only
git status --short
git tag before-knott-03B
tar -tf ~/Downloads/knott-03B-fabric-update.tar
tar -xf ~/Downloads/knott-03B-fabric-update.tar
git diff --stat
git status --short
node --test tests/*.test.js
python3 -m http.server 8000
```

Review the replacement root `index.html` if you customised it. The prior board-game experiment is preserved at `examples/boardgames/`. The overlay leaves workbench, core, manifest, schemas, strings, saved weaves and existing fabric assets alone. Test the root and `themes/` pages, then commit:

```sh
git add .
git commit -m "Introduce Knott bare fabric and themes (03B)"
git tag v0.3.2
git push
git push origin v0.3.2
```

Skip pull/push if no remote is configured. If needed, revert the update commit using `git revert` rather than rewriting history.

## Applying Increment 03A.1

Export or commit browser drafts first. From a clean 0.3.0 checkout:

```sh
git status --short
git pull --ff-only
git status --short
git tag before-knott-03A.1
tar -tf ~/Downloads/knott-03A.1-workbench-update.tar
tar -xf ~/Downloads/knott-03A.1-workbench-update.tar
git diff --stat
git status --short
node --test tests/*.test.js
python3 -m http.server 8000
```

The overlay only updates workbench files, icons, tests and release documentation. Review any local modifications before applying it. After testing, stop the server and commit:

```sh
git add .
git commit -m "Refine Knott data-first workspace (03A.1)"
git tag v0.3.1
git push
git push origin v0.3.1
```

Skip pull/push if no remote is configured. Roll back through `git revert` if necessary.

## Applying Increment 03A

Export or commit browser drafts first. From an existing Increment 02 checkout:

```sh
git status --short
git pull --ff-only
git status --short
git tag before-knott-03A
tar -tf ~/Downloads/knott-03A-workspace-update.tar
tar -xf ~/Downloads/knott-03A-workspace-update.tar
git diff --stat
git status --short
node --test tests/*.test.js
python3 -m http.server 8000
```

Skip the pull if there is no remote. Use a clean tree, and review any locally customised workbench files before overlaying. The archive does not replace the manifest, schemas, data, core, weaves or fabric. Stop the server after testing, then:

```sh
git add .
git commit -m "Refine Knott workspace (03A)"
git tag v0.3.0
git push
git push origin v0.3.0
```

Skip push commands if there is no remote. For rollback, use `git revert` on the update commit as described below.

## Applying Increment 02

First export or commit browser drafts. They are separate from your local Git working tree.

In an existing Increment 01 checkout:

```sh
git status --short
git pull --ff-only
git status --short
```

If no remote is configured, skip `git pull`. Both status checks should be empty before proceeding; commit or otherwise preserve your local changes first.

Create a reference to the current working version:

```sh
git tag before-knott-02
tar -tf ~/Downloads/knott-02-prototype-update.tar
tar -xf ~/Downloads/knott-02-prototype-update.tar
git diff --stat
git diff
git status --short
```

The 02 overlay leaves the existing sample manifest, schemas and strings in place. Their JSON syntax remains valid YAML. Customisations to application code or CSS still need review: an overlay replaces included files. If you have edited those files, extract the archive to a temporary directory first and merge the changes deliberately.

Run checks and test both interfaces:

```sh
node --test tests/*.test.js
python3 -m http.server 8000
```

After inspection, stop the server and commit:

```sh
git add .
git commit -m "Update Knott to 0.2.0"
git tag v0.2.0
git push
git push origin v0.2.0
```

Skip the two push commands if the repository has no remote. Tags are created once; if a tag already exists, inspect it instead of overwriting it.

## Rollback

Keep updates in their own commits so they are easy to undo while preserving history.

```sh
git log --oneline -8
git revert UPDATE_COMMIT
git push
```

Replace `UPDATE_COMMIT` with the commit that applied the update. Resolve any conflicts if subsequent edits overlap it. This reverses the update through a new commit rather than discarding later work.

To inspect the previous version without changing your current checkout:

```sh
git worktree add ../knott-before-02 before-knott-02
```

Browser drafts are not Git history. Export them before any rollback, then review which drafts remain appropriate for the older code.

## Remote CMS edits

The browser commits directly to the remote branch. Your local branch may therefore fall behind even when you have not used Git on this computer.

Use `git pull --ff-only` before editing or applying an archive. If it fails, inspect the two histories and merge or rebase your local work deliberately. Knott does not force-push or automatically resolve conflicts.

