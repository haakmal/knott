import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { updateProject } from './update.mjs';

const runner = fileURLToPath(new URL('./update.mjs', import.meta.url));
const sha = value => createHash('sha256').update(value).digest('hex');
const paths = [
  'knott/index.html', 'knott/workbench/records.js', 'knott/workbench/styles/workbench.css',
  'knott/workbench/workbench.js', 'knott/tests/workbench.test.js', 'knott/tests/asset-loading.test.js',
  'knott/tests/docs.test.js', 'docs/guide.js', 'docs/index.html',
  'docs/updating-knott.md', 'knott/updates/04.3.1.md'
];
const additions = new Set(paths.slice(-2));

async function write(root, name, source) {
  await fs.mkdir(path.dirname(path.join(root, name)), { recursive: true });
  await fs.writeFile(path.join(root, name), source);
}

async function tree(root) {
  const entries = [];
  async function walk(relative = '') {
    for (const name of (await fs.readdir(path.join(root, relative))).sort()) {
      const file = path.join(relative, name), stat = await fs.lstat(path.join(root, file));
      if (stat.isDirectory()) { entries.push([file, 'directory']); await walk(file); }
      else if (stat.isSymbolicLink()) entries.push([file, 'link', await fs.readlink(path.join(root, file))]);
      else entries.push([file, stat.mode & 0o7777, sha(await fs.readFile(path.join(root, file)))]);
    }
  }
  await walk(); return entries;
}

async function fixture(t) {
  const temporary = await fs.mkdtemp(path.join(os.tmpdir(), 'knott checked update '));
  t.after(() => fs.rm(temporary, { recursive: true, force: true }));
  const root = path.join(temporary, 'my boardgame shelf'), bundleRoot = path.join(temporary, 'staged update');
  await fs.mkdir(root); await fs.mkdir(bundleRoot);
  const manifest = { format: 1, id: 'knott-04.3.1-compact-tables', description: 'Compact Workbench tables', dataMigration: null, files: [] };
  for (const name of paths) {
    const before = `Original ${name}\n`, after = `Updated ${name}\n`;
    if (!additions.has(name)) await write(root, name, before);
    await write(bundleRoot, `files/${name}`, after);
    manifest.files.push({ path: name, before: additions.has(name) ? null : sha(before), after: sha(after) });
  }
  const protectedFiles = {
    'knott.yaml': 'fabric:\n  theme: boardgames\n',
    'package.json': '{"name":"my-boardgame-shelf","type":"module","version":"3.8.0"}\n',
    'README.md': 'My own Boardgame Shelf readme\n',
    'CONTRIBUTING.md': 'App-specific contributions\n',
    'CHANGELOG.md': 'My release history\n',
    'knott/publish.mjs': 'The Boardgames publisher fix remains here.\n',
    'knott/project.js': 'Fork-specific support URL\n',
    'knott/tests/boardgames-model.test.js': 'My theme test\n',
    'data/strings/games.yaml': '- id: azul\n  cover: my-long-url\n',
    'fabric/weaves/saved.yaml': '- id: played\n',
    'fabric/themes/boardgames/settings.js': 'My theme settings\n'
  };
  for (const [name, source] of Object.entries(protectedFiles)) await write(root, name, source);
  await fs.copyFile(runner, path.join(bundleRoot, 'update.mjs'));
  const save = () => write(bundleRoot, 'update.json', JSON.stringify(manifest, null, 2));
  await save();
  return { root, bundleRoot, temporary, manifest, save, protectedFiles, run: options => updateProject({ root, bundleRoot, ...options }) };
}

test('dry run previews all files and leaves the complete project unchanged', async t => {
  const f = await fixture(t), before = await tree(f.root), result = await f.run();
  assert.equal(result.ok, true, result.issues.join('\n'));
  assert.equal(result.dryRun, true);
  assert.equal(result.ready.length, paths.length);
  assert.deepEqual(result.applied, []);
  assert.deepEqual(await tree(f.root), before);
});

test('apply preserves custom site files and permissions; repeat application makes no changes', async t => {
  const f = await fixture(t);
  await fs.chmod(path.join(f.root, 'knott/workbench/records.js'), 0o640);
  const result = await f.run({ apply: true });
  assert.equal(result.ok, true, result.issues.join('\n'));
  assert.equal(result.applied.length, paths.length);
  for (const item of f.manifest.files) assert.equal(sha(await fs.readFile(path.join(f.root, item.path))), item.after);
  for (const [name, source] of Object.entries(f.protectedFiles)) assert.equal(await fs.readFile(path.join(f.root, name), 'utf8'), source);
  assert.equal((await fs.stat(path.join(f.root, 'knott/workbench/records.js'))).mode & 0o777, 0o640);
  const installed = await tree(f.root), again = await f.run({ apply: true });
  assert.equal(again.ok, true, again.issues.join('\n'));
  assert.equal(again.skipped.length, paths.length);
  assert.deepEqual(again.applied, []);
  assert.deepEqual(await tree(f.root), installed);
});

test('a mixed old/new installation finishes safely', async t => {
  const f = await fixture(t), name = paths[0];
  await fs.copyFile(path.join(f.bundleRoot, 'files', name), path.join(f.root, name));
  const result = await f.run({ apply: true });
  assert.equal(result.ok, true, result.issues.join('\n'));
  assert.deepEqual(result.skipped, [name]);
  assert.equal(result.applied.length, paths.length - 1);
});

for (const scenario of ['modified original', 'missing original', 'new file collision']) {
  test(`${scenario} blocks the entire update without partial writes`, async t => {
    const f = await fixture(t);
    const name = scenario === 'new file collision' ? paths.at(-1) : paths[4];
    if (scenario === 'missing original') await fs.unlink(path.join(f.root, name));
    else await write(f.root, name, 'My change should survive.\n');
    const before = await tree(f.root), result = await f.run({ apply: true });
    assert.equal(result.ok, false);
    assert.match(result.issues.join('\n'), new RegExp(name.replaceAll('.', '\\.')));
    assert.deepEqual(result.applied, []);
    assert.deepEqual(await tree(f.root), before);
  });
}

test('corrupt or missing payload prevents every project mutation', async t => {
  for (const missing of [false, true]) {
    const f = await fixture(t), target = path.join(f.bundleRoot, 'files', paths[3]);
    if (missing) await fs.unlink(target); else await fs.writeFile(target, 'Damaged payload');
    const before = await tree(f.root), result = await f.run({ apply: true });
    assert.equal(result.ok, false);
    assert.match(result.issues.join('\n'), missing ? /missing required/ : /payload hash/);
    assert.deepEqual(await tree(f.root), before);
  }
});

test('declared or absent data-migration settings block installation', async t => {
  for (const declared of [true, false]) {
    const f = await fixture(t);
    if (declared) f.manifest.dataMigration = { from: 1, to: 2 }; else delete f.manifest.dataMigration;
    await f.save();
    const before = await tree(f.root), result = await f.run({ apply: true });
    assert.equal(result.ok, false);
    assert.match(result.issues.join('\n'), /only supports updates without a data migration/);
    assert.deepEqual(await tree(f.root), before);
  }
});

test('unsafe, duplicate, ancestor and protected paths are rejected', async t => {
  const mutations = [
    [m => { m.files[0].path = '../escape'; }, /Unsafe update path/],
    [m => { m.files[0].path = '/tmp/escape'; }, /Unsafe update path/],
    [m => { m.files[0].path = 'C:\\escape'; }, /Unsafe update path/],
    [m => { m.files[0].path = 'knott/./index.html'; }, /Unsafe update path/],
    [m => { m.files[0].path = 'knott\\index.html'; }, /Unsafe update path/],
    [m => { m.files[0].path = 'knott//index.html'; }, /Unsafe update path/],
    [m => { m.files[1].path = m.files[0].path; }, /Duplicate update path/],
    [m => { m.files[1].path = `${m.files[0].path}/child`; }, /Ancestor collision/],
    [m => { m.files[0].path = 'README.md'; }, /not allowed to change/],
    [m => { m.files[0].path = 'knott/publish.mjs'; }, /not allowed to change/],
    [m => { m.files.pop(); }, /missing from this maintenance package/]
  ];
  for (const [change, expected] of mutations) {
    const f = await fixture(t); change(f.manifest); await f.save();
    const before = await tree(f.root), result = await f.run({ apply: true });
    assert.equal(result.ok, false); assert.match(result.issues.join('\n'), expected);
    assert.deepEqual(await tree(f.root), before);
  }
});

test('extra payload files are rejected', async t => {
  const f = await fixture(t);
  await write(f.bundleRoot, 'files/README.md', 'Unexpected replacement');
  const before = await tree(f.root), result = await f.run({ apply: true });
  assert.equal(result.ok, false); assert.match(result.issues.join('\n'), /unexpected file in update payload/);
  assert.deepEqual(await tree(f.root), before);
});

test('target file, target ancestor, payload and marker symlinks are rejected', async t => {
  for (const scenario of ['target', 'ancestor', 'payload', 'marker', 'manifest']) {
    const f = await fixture(t), outside = path.join(f.temporary, `outside-${scenario}`);
    let target;
    if (scenario === 'ancestor') {
      target = path.join(f.root, 'knott/workbench');
      await fs.rename(target, outside); await fs.symlink(outside, target, 'dir');
    } else {
      target = scenario === 'payload' ? path.join(f.bundleRoot, 'files', paths[2])
        : scenario === 'manifest' ? path.join(f.bundleRoot, 'update.json')
          : path.join(f.root, scenario === 'marker' ? 'package.json' : paths[1]);
      await fs.rename(target, outside); await fs.symlink(outside, target);
    }
    const before = await tree(f.root);
    const externalBefore = scenario === 'ancestor' ? await tree(outside) : sha(await fs.readFile(outside));
    const result = await f.run({ apply: true });
    assert.equal(result.ok, false); assert.match(result.issues.join('\n'), /symbolic links/);
    assert.deepEqual(await tree(f.root), before);
    assert.deepEqual(scenario === 'ancestor' ? await tree(outside) : sha(await fs.readFile(outside)), externalBefore);
  }
});

test('non-regular target paths and incomplete project roots are rejected', async t => {
  for (const marker of ['knott.yaml', 'package.json', 'knott/index.html', paths[1]]) {
    const f = await fixture(t), target = path.join(f.root, marker);
    await fs.unlink(target);
    if (marker === paths[1]) await fs.mkdir(target);
    const before = await tree(f.root), result = await f.run({ apply: true });
    assert.equal(result.ok, false);
    assert.match(result.issues.join('\n'), /missing required|expected a regular file/);
    assert.deepEqual(await tree(f.root), before);
  }
});

test('CLI dry run and apply use explicit roots through directory aliases and unrelated cwd', async t => {
  const f = await fixture(t), unrelated = path.join(f.temporary, 'unrelated working directory');
  await fs.mkdir(unrelated); await write(unrelated, 'index.html', 'Unrelated file');
  const alias = path.join(f.temporary, 'aliased parent');
  await fs.symlink(f.temporary, alias, 'dir');
  const script = path.join(alias, path.basename(f.bundleRoot), 'update.mjs');
  const target = path.join(alias, path.basename(f.root));
  const before = await tree(f.root), unrelatedBefore = await tree(unrelated);
  const run = args => spawnSync(process.execPath, [script, '--root', target, ...args], { cwd: unrelated, encoding: 'utf8' });
  const preview = run([]);
  assert.equal(preview.status, 0, preview.stderr); assert.match(preview.stdout, /would update 11 files/);
  assert.deepEqual(await tree(f.root), before);
  const installed = run(['--apply']);
  assert.equal(installed.status, 0, installed.stderr); assert.match(installed.stdout, /applied 11 files/);
  const repeat = run(['--apply']);
  assert.equal(repeat.status, 0, repeat.stderr); assert.match(repeat.stdout, /already installed/);
  assert.deepEqual(await tree(unrelated), unrelatedBefore);
});

test('CLI requires an explicit root, validates arguments and can show help without a package', async t => {
  const f = await fixture(t), script = path.join(f.bundleRoot, 'update.mjs'), before = await tree(f.root);
  for (const args of [[], ['--apply'], ['--root'], ['--root', f.root, '--force'], ['--root', f.root, '--apply', '--apply']]) {
    const result = spawnSync(process.execPath, [script, ...args], { cwd: f.root, encoding: 'utf8' });
    assert.notEqual(result.status, 0); assert.match(result.stderr, /required|incomplete|Unknown/);
  }
  await fs.unlink(path.join(f.bundleRoot, 'update.json'));
  const help = spawnSync(process.execPath, [script, '--help'], { cwd: f.root, encoding: 'utf8' });
  assert.equal(help.status, 0, help.stderr); assert.match(help.stdout, /--root/);
  assert.deepEqual(await tree(f.root), before);
});

test('a write failure restores earlier files and removes staging files and new directories', async t => {
  const f = await fixture(t), before = await tree(f.root), rename = fs.rename;
  let calls = 0;
  const mocked = t.mock.method(fs, 'rename', async (...args) => {
    if (++calls === 2) throw Object.assign(new Error('Simulated disk write failure'), { code: 'EIO' });
    return rename(...args);
  });
  const result = await f.run({ apply: true });
  mocked.mock.restore();
  assert.equal(result.ok, false); assert.match(result.issues.join('\n'), /Simulated disk write failure/);
  assert.deepEqual(result.restored, [paths[0]]);
  assert.deepEqual(await tree(f.root), before);
});

test('a concurrent edit after staging stops the update and is retained', async t => {
  const f = await fixture(t), name = paths[0], open = fs.open;
  let staged = false;
  const mocked = t.mock.method(fs, 'open', async (...args) => {
    if (!staged && args[1] === 'wx') {
      staged = true;
      await fs.writeFile(path.join(f.root, name), 'A concurrent edit');
    }
    return open(...args);
  });
  const result = await f.run({ apply: true });
  mocked.mock.restore();
  assert.equal(result.ok, false); assert.match(result.issues.join('\n'), /changed after review/);
  assert.equal(await fs.readFile(path.join(f.root, name), 'utf8'), 'A concurrent edit');
  assert.deepEqual(result.applied, []);
  assert.equal((await tree(f.root)).some(([file]) => file.includes('.knott-update-')), false);
  for (const item of f.manifest.files.filter(item => item.path !== name && item.before !== null)) assert.equal(sha(await fs.readFile(path.join(f.root, item.path))), item.before);
});

test('rollback never overwrites a newer edit and reports the path needing review', async t => {
  const f = await fixture(t), rename = fs.rename;
  let calls = 0;
  const mocked = t.mock.method(fs, 'rename', async (...args) => {
    if (++calls === 2) {
      await fs.writeFile(path.join(f.root, paths[0]), 'Keep this newer edit');
      throw new Error('Simulated interrupted install');
    }
    return rename(...args);
  });
  const result = await f.run({ apply: true });
  mocked.mock.restore();
  assert.equal(result.ok, false); assert.match(result.issues.join('\n'), /knott\/index.html: could not roll back/);
  assert.equal(await fs.readFile(path.join(f.root, paths[0]), 'utf8'), 'Keep this newer edit');
  assert.equal((await tree(f.root)).some(([file]) => file.includes('.knott-update-')), false);
});
