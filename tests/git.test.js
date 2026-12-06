import test from 'node:test';
import assert from 'node:assert/strict';
import { GitHubRepository, GitConflictError } from '../core/github.js';

function fixture({ race = false, timeoutAfterWrite = false } = {}) {
  const calls = [], files = new Map([['strings/a.yaml', 'title: Café\n'], ['knott.yaml', 'project: Knott\n']]);
  let head = 'head-one';
  const result = (status, value) => ({ ok: status >= 200 && status < 300, status, json: async () => value });
  const fetcher = async (url, options) => {
    const path = new URL(url).pathname.replace('/repos/owner/knott/', ''), body = options.body ? JSON.parse(options.body) : null;
    calls.push({ path, method: options.method, body, headers: options.headers, url });
    if (path === 'git/ref/heads/main') return result(200, { object: { sha: head } });
    if (path.startsWith('contents/')) {
      const filePath = decodeURIComponent(path.slice(9));
      if (!files.has(filePath)) return result(404, { message: 'Not Found' });
      return result(200, { type: 'file', encoding: 'base64', content: Buffer.from(files.get(filePath), 'utf8').toString('base64'), sha: 'blob-one' });
    }
    if (path === 'git/commits/head-one') return result(200, { tree: { sha: 'tree-one' } });
    if (path === 'git/trees') return result(201, { sha: 'tree-two' });
    if (path === 'git/commits') return result(201, { sha: 'commit-two', html_url: 'https://github.com/owner/knott/commit/commit-two' });
    if (path === 'git/refs/heads/main') {
      if (race) return result(422, { message: 'Not a fast forward' });
      head = body.sha;
      if (timeoutAfterWrite) throw new Error('Network timeout');
      return result(200, { object: { sha: head } });
    }
    throw new Error(`Unexpected mock request: ${path}`);
  };
  return { calls, files, git: new GitHubRepository({ owner: 'owner', repo: 'knott', branch: 'main', token: 'test-only-token', fetcher }) };
}
test('GitHub file reads decode UTF-8 and use immutable refs', async () => {
  const f = fixture(); await f.git.connect();
  assert.equal((await f.git.readFile('strings/a.yaml')).source, 'title: Café\n');
  assert.match(f.calls.at(-1).url, /ref=head-one/);
  assert.equal(JSON.stringify(f.git).includes('test-only-token'), false);
});
test('multiple changed files produce one tree, one commit and a non-forced ref update', async () => {
  const f = fixture();
  const changes = [{ path: 'strings/a.yaml', source: 'title: Two\n', base: f.files.get('strings/a.yaml') }, { path: 'strings/new.yaml', source: '[]\n', base: null }];
  const receipt = await f.git.commit(changes, 'Update two files');
  assert.equal(receipt.sha, 'commit-two'); assert.equal(receipt.files, 2);
  const trees = f.calls.filter(call => call.path === 'git/trees'); assert.equal(trees.length, 1);
  assert.equal(trees[0].body.base_tree, 'tree-one'); assert.equal(trees[0].body.tree.length, 2);
  const commit = f.calls.find(call => call.path === 'git/commits'); assert.deepEqual(commit.body.parents, ['head-one']);
  assert.deepEqual(f.calls.at(-1).body, { sha: 'commit-two', force: false });
});
test('changed remote content prevents any Git mutation', async () => {
  const f = fixture();
  await assert.rejects(f.git.commit([{ path: 'strings/a.yaml', source: 'New', base: 'Stale' }]), GitConflictError);
  assert.equal(f.calls.filter(call => call.method !== 'GET').length, 0);
});
test('a newly created local file cannot replace an existing remote file', async () => {
  const f = fixture();
  await assert.rejects(f.git.commit([{ path: 'strings/a.yaml', source: 'New', base: null }]), /changed in GitHub/);
  assert.equal(f.calls.filter(call => call.method !== 'GET').length, 0);
});
test('a branch race rejects without forcing or modifying the draft array', async () => {
  const f = fixture({ race: true }), changes = [{ path: 'strings/a.yaml', source: 'New', base: f.files.get('strings/a.yaml') }];
  const original = structuredClone(changes);
  await assert.rejects(f.git.commit(changes), /branch moved/);
  assert.deepEqual(changes, original); assert.equal(f.calls.filter(call => call.method === 'PATCH').length, 1);
});
test('a timed-out accepted ref update is verified, not resent', async () => {
  const f = fixture({ timeoutAfterWrite: true });
  const receipt = await f.git.commit([{ path: 'strings/a.yaml', source: 'New', base: f.files.get('strings/a.yaml') }]);
  assert.equal(receipt.sha, 'commit-two');
  assert.equal(f.calls.filter(call => call.method === 'PATCH').length, 1);
});
test('invalid repository paths and duplicate writes are rejected before requests', async () => {
  const f = fixture();
  await assert.rejects(f.git.commit([{ path: '../outside.yaml', source: '', base: null }]), /relative/);
  await assert.rejects(f.git.commit([{ path: '%2e%2e/outside.yaml', source: '', base: null }]), /relative/);
  await assert.rejects(f.git.commit([{ path: 'a.yaml', source: '', base: null }, { path: 'a.yaml', source: '', base: null }]), /Repeated/);
  assert.equal(f.calls.length, 0);
});
