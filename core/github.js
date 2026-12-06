// Small GitHub Git Data API adapter. No token is written to browser storage.
import { safePath } from './knott.js';

export class GitConflictError extends Error {
  constructor(message) { super(message); this.name = 'GitConflictError'; this.code = 'CONFLICT'; }
}

const segment = value => encodeURIComponent(value);
const pathSegments = value => value.split('/').map(segment).join('/');
const fromBase64 = value => {
  const binary = atob(value.replace(/\s/g, ''));
  return new TextDecoder().decode(Uint8Array.from(binary, character => character.charCodeAt(0)));
};

export class GitHubRepository {
  #token;
  #fetcher;
  #busy = false;
  constructor({ owner, repo, branch = 'main', token, fetcher = globalThis.fetch }) {
    if (!/^[a-z0-9_.-]+$/i.test(owner || '') || !/^[a-z0-9_.-]+$/i.test(repo || '') || [owner, repo].some(value => value === '.' || value === '..')) throw new Error('Enter a GitHub owner and repository name.');
    if (!branch || /[\x00-\x20~^:?*\[\\]/.test(branch) || branch.includes('..') || branch.includes('@{') || branch.startsWith('/') || branch.endsWith('/') || branch.endsWith('.') || branch.split('/').some(part => !part || part.startsWith('.') || part.endsWith('.lock'))) throw new Error('Enter a valid branch name.');
    if (typeof token !== 'string' || !token.trim()) throw new Error('A repository access token is needed to connect.');
    this.owner = owner; this.repo = repo; this.branch = branch;
    this.#token = token.trim(); this.#fetcher = fetcher;
    this.head = null;
  }
  get repository() { return `${this.owner}/${this.repo}`; }
  async request(path, { method = 'GET', body, allowMissing = false } = {}) {
    const response = await this.#fetcher(`https://api.github.com/repos/${segment(this.owner)}/${segment(this.repo)}/${path}`, {
      method, cache: 'no-store',
      headers: { Accept: 'application/vnd.github+json', Authorization: `Bearer ${this.#token}`, 'X-GitHub-Api-Version': '2022-11-28', ...(body === undefined ? {} : { 'Content-Type': 'application/json' }) },
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });
    if (allowMissing && response.status === 404) return null;
    let result;
    try { result = await response.json(); } catch { result = {}; }
    if (!response.ok) {
      const detail = typeof result.message === 'string' ? result.message : `HTTP ${response.status}`;
      const prefix = response.status === 401 ? 'GitHub did not accept this token.' : response.status === 403 ? 'GitHub refused this action. Check Contents write permission and branch rules.' : response.status === 404 ? 'Repository, branch or file not found. Check the name and token access.' : 'GitHub request failed.';
      const error = new Error(`${prefix} ${detail}`); error.status = response.status; throw error;
    }
    return result;
  }
  async connect() {
    const ref = await this.request(`git/ref/heads/${pathSegments(this.branch)}`);
    if (!ref.object?.sha) throw new Error('GitHub returned an invalid branch reference.');
    this.head = ref.object.sha;
    return { owner: this.owner, repo: this.repo, branch: this.branch, head: this.head };
  }
  async readFile(path, ref = this.head || this.branch) {
    safePath(path);
    const file = await this.request(`contents/${pathSegments(path)}?ref=${segment(ref)}`, { allowMissing: true });
    if (file === null) return null;
    if (file.type !== 'file' || file.encoding !== 'base64' || typeof file.content !== 'string') throw new Error(`${path}: expected a small UTF-8 repository file.`);
    return { path, source: fromBase64(file.content), sha: file.sha };
  }
  async commit(changes, message = 'Update Knott data') {
    if (this.#busy) throw new Error('A commit is already in progress.');
    if (!Array.isArray(changes) || !changes.length) throw new Error('There are no changes to commit.');
    if (typeof message !== 'string' || !message.trim()) throw new Error('Enter a commit message.');
    const paths = new Set();
    for (const change of changes) {
      safePath(change.path);
      if (paths.has(change.path)) throw new Error(`Repeated changed file: ${change.path}.`);
      paths.add(change.path);
      if (typeof change.source !== 'string' || !(change.base === null || typeof change.base === 'string')) throw new Error('Every change needs source text and its original base.');
    }
    this.#busy = true;
    try {
      // Resolve one head, then read every base at that immutable commit.
      // An unrelated commit is safe; changed managed files are never overwritten.
      const { head } = await this.connect();
      for (const change of changes) {
        const current = await this.readFile(change.path, head);
        if ((current?.source ?? null) !== change.base) throw new GitConflictError(`${change.path} changed in GitHub. Your drafts are kept. Pull the newer files, reconcile them and try again.`);
      }
      const parent = await this.request(`git/commits/${segment(head)}`);
      if (!parent.tree?.sha) throw new Error('GitHub did not return the base tree.');
      const tree = await this.request('git/trees', { method: 'POST', body: {
        base_tree: parent.tree.sha,
        tree: changes.map(change => ({ path: change.path, mode: '100644', type: 'blob', content: change.source }))
      } });
      const commit = await this.request('git/commits', { method: 'POST', body: { message: message.trim(), tree: tree.sha, parents: [head] } });
      try {
        await this.request(`git/refs/heads/${pathSegments(this.branch)}`, { method: 'PATCH', body: { sha: commit.sha, force: false } });
      } catch (error) {
        if (error.status === 409 || error.status === 422) throw new GitConflictError('The branch moved or rejected this commit. Your drafts are kept; refresh and reconcile before retrying.');
        // A timeout can happen after GitHub accepted the write. Inspect the
        // branch once, without sending the commit again.
        try {
          const ref = await this.request(`git/ref/heads/${pathSegments(this.branch)}`);
          if (ref.object?.sha === commit.sha) { this.head = commit.sha; return { sha: commit.sha, url: commit.html_url || `https://github.com/${this.repository}/commit/${commit.sha}`, files: changes.length }; }
        } catch { /* Original outcome remains uncertain. */ }
        const uncertain = new Error('The commit outcome could not be confirmed. Drafts are kept. Check the GitHub branch before trying again.');
        uncertain.code = 'UNCERTAIN'; throw uncertain;
      }
      this.head = commit.sha;
      return { sha: commit.sha, url: commit.html_url || `https://github.com/${this.repository}/commit/${commit.sha}`, files: changes.length };
    } finally { this.#busy = false; }
  }
  disconnect() { this.#token = ''; this.head = null; }
}
