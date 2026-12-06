// Knott 0.2. Ordinary arrays, readable YAML, explicit drafts and commits.
import { parse, stringify } from './yaml.js';
import { assertSchema, assertRecords, isObject, validKey } from './validation.js';

const copy = value => structuredClone(value);
const newId = () => globalThis.crypto?.randomUUID?.() || `knot-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
export function safePath(path) {
  if (typeof path !== 'string' || !path || path.startsWith('/') || path.includes('\\') || /[%?#\x00-\x1f]/.test(path) || path.split('/').some(part => !part || part === '..' || part === '.') || /^[a-z]+:/i.test(path)) throw new Error('Use a relative repository path without .., encoded path segments or query strings.');
  return path;
}

export function createKnott({ base = new URL('../', import.meta.url), fetcher = globalThis.fetch, storage, storageKey } = {}) {
  base = new URL(base, import.meta.url);
  const key = storageKey || `knott:drafts:v2:${base.href}`;
  const cache = new Map(), listeners = new Map();
  let snapshots = new Map(), storageAvailable = false, storageWarning = '', storageCorrupt = false;
  let writeQueue = Promise.resolve(), lastStoredRaw = null, externalRevision = 0, activeRevision = null;
  function decodeSnapshots(raw) {
    if (raw === null) return new Map();
    const data = JSON.parse(raw), next = new Map();
    if (data.version !== 2 || !Array.isArray(data.files)) throw new Error('Unrecognised draft format');
    for (const entry of data.files) {
      safePath(entry.path);
      if (next.has(entry.path) || typeof entry.source !== 'string' || !(entry.base === null || typeof entry.base === 'string')) throw new Error('Invalid draft');
      parse(entry.source); next.set(entry.path, entry);
    }
    return next;
  }
  if (storage === undefined) { try { storage = globalThis.localStorage; } catch { storage = null; } }
  if (storage) {
    try {
      lastStoredRaw = storage.getItem(key);
      snapshots = decodeSnapshots(lastStoredRaw);
      storageAvailable = true;
    } catch {
      snapshots.clear(); storageCorrupt = true;
      storageWarning = 'Saved drafts could not be read. Export or recover browser storage before making new edits.';
    }
  } else storageWarning = 'Browser storage is unavailable. Drafts last only until this page closes; export them before leaving.';

  const locked = action => {
    const result = writeQueue.then(async () => {
      activeRevision = externalRevision;
      try { return await action(); } finally { activeRevision = null; }
    });
    writeQueue = result.catch(() => {}); return result;
  };
  function draftConflict() {
    const error = new Error('Drafts changed in another tab while this edit was saving. Your input is unchanged. Review the newer drafts before saving again.');
    error.code = 'DRAFT_CONFLICT'; return error;
  }
  function adoptExternal(raw) {
    if (raw === lastStoredRaw) return;
    try {
      const next = decodeSnapshots(raw);
      snapshots = next; lastStoredRaw = raw; externalRevision += 1;
      storageWarning = activeRevision === null ? '' : draftConflict().message;
      notify('*', { type: 'external' });
    } catch {
      storageCorrupt = true; externalRevision += 1;
      storageWarning = 'Another tab supplied unreadable drafts. Export current work before reloading.';
      throw new Error(storageWarning);
    }
  }
  function persist(next = snapshots) {
    if (storageCorrupt) throw new Error(storageWarning);
    if (activeRevision !== null && activeRevision !== externalRevision) throw draftConflict();
    if (!storage) { snapshots = next; return; }
    // Storage notifications can arrive after this mutation resumes. Read the
    // current value once more, with no await between this check and the write.
    let currentRaw;
    try { currentRaw = storage.getItem(key); }
    catch { storageAvailable = false; throw new Error('Browser storage cannot be read. Export your drafts before leaving.'); }
    if (currentRaw !== lastStoredRaw) { adoptExternal(currentRaw); throw draftConflict(); }
    const nextRaw = JSON.stringify({ version: 2, files: [...next.values()] });
    try { storage.setItem(key, nextRaw); snapshots = next; lastStoredRaw = nextRaw; storageAvailable = true; storageWarning = ''; }
    catch { storageAvailable = false; storageWarning = 'Browser storage could not save this edit. Export existing drafts or free browser storage and try again.'; throw new Error(storageWarning); }
  }
  function notify(name, detail = {}) {
    for (const topic of new Set([name, '*'])) for (const callback of listeners.get(topic) || []) {
      try { callback({ string: name, ...detail }); } catch (error) { console.warn('Knott subscriber failed:', error); }
    }
  }
  async function published(path, fresh = false, optional = false) {
    safePath(path);
    if (!fresh && cache.has(path)) return cache.get(path);
    const response = await fetcher(new URL(path, base), { cache: 'no-cache' });
    if (response.status === 404 && optional) { cache.set(path, null); return null; }
    if (!response.ok) throw new Error(`${path}: HTTP ${response.status}`);
    const source = await response.text(); cache.set(path, source); return source;
  }
  async function readFile(path, { fresh = false, optional = false } = {}) {
    safePath(path);
    const snapshot = snapshots.get(path);
    if (snapshot && snapshot.source !== snapshot.base && !fresh) return snapshot.source;
    const source = await published(path, fresh, optional || snapshot?.base === null);
    if (!snapshot) return source;
    if (snapshot.source !== snapshot.base) return snapshot.source;
    // A committed snapshot bridges the Pages deployment delay, then yields
    // to a different, newer published version on explicit refresh.
    if (source === snapshot.source || (source !== snapshot.origin && source !== null)) {
      const next = new Map(snapshots); next.delete(path);
      try { persist(next); } catch { /* Keep any newer external snapshot. */ }
      return snapshots.get(path)?.source ?? source;
    }
    return snapshot.source;
  }
  async function load(path, options) {
    const source = await readFile(path, options);
    if (source === null) return null;
    try { return parse(source); } catch (error) { throw new Error(`${path}: ${error.message}`); }
  }
  async function config() {
    const manifest = await load('knott.yaml');
    if (!isObject(manifest) || !isObject(manifest.strings)) throw new Error('knott.yaml must define a strings mapping.');
    return manifest;
  }
  async function definition(name) {
    const manifest = await config();
    if (!Object.hasOwn(manifest.strings, name)) throw new Error(`Unknown string: ${name}`);
    const def = manifest.strings[name]; safePath(def.data); safePath(def.schema); return def;
  }
  async function get(name, id) {
    const records = await load((await definition(name)).data);
    if (!Array.isArray(records)) throw new Error(`${name}: expected a list of knots`);
    return id === undefined ? records : records.find(record => record.id === id) ?? null;
  }
  async function schema(name) { return load((await definition(name)).schema); }
  async function validateRecords(name, records, structure = null) {
    const value = structure || await schema(name), manifest = await config();
    assertSchema(value);
    for (const field of value.fields) if (field.type === 'reference' && !Object.hasOwn(manifest.strings, field.string)) throw new Error(`Unknown reference string: ${field.string}.`);
    return assertRecords(records, value, other => other === name ? records : get(other));
  }
  async function trackedPaths() {
    const manifest = await config(), paths = new Set(['knott.yaml', 'weaves/saved.yaml']);
    for (const def of Object.values(manifest.strings)) { paths.add(safePath(def.schema)); paths.add(safePath(def.data)); }
    if (typeof manifest.weaves === 'string') paths.add(safePath(manifest.weaves));
    for (const path of snapshots.keys()) paths.add(path);
    return paths;
  }
  async function stageMany(entries, topic) {
    const next = new Map(snapshots);
    for (const { path, source } of entries) {
      safePath(path); parse(source);
      const existing = next.get(path);
      const original = existing ? existing.base : await published(path, false, true);
      const origin = existing ? existing.origin : original;
      if (source === original && !existing) continue;
      next.set(path, { path, source, base: original, origin });
    }
    persist(next);
    notify(topic, { type: 'change' });
  }
  async function assertReferencesRetained(name, previous, next) {
    const removed = new Set(previous.filter(record => !next.some(item => item.id === record.id)).map(record => record.id));
    if (!removed.size) return;
    for (const other of Object.keys((await config()).strings)) {
      const fields = (await schema(other)).fields.filter(field => field.type === 'reference' && field.string === name);
      if (!fields.length) continue;
      const found = (other === name ? next : await get(other)).find(record => fields.some(field => removed.has(record[field.name])));
      if (found) throw new Error(`This knot is referenced by ${other} (${found.id}). Remove or change that reference first.`);
    }
  }
  async function stageFile(path, source) {
    return locked(async () => {
      if (!(await trackedPaths()).has(path)) throw new Error('This file is not managed by Knott. Create a string through the workbench first.');
      const value = parse(source), manifest = await config(); let topic = '*';
      if (path === 'knott.yaml') throw new Error('Edit the project manifest through createString() in this prototype.');
      for (const [name, def] of Object.entries(manifest.strings)) {
        if (def.data === path) { await validateRecords(name, value); await assertReferencesRetained(name, await get(name), value); topic = name; }
        if (def.schema === path) { assertSchema(value); await validateRecords(name, await get(name), value); topic = name; }
      }
      if ((path === 'weaves/saved.yaml' || path === manifest.weaves) && !Array.isArray(value)) throw new Error('Saved weaves must be a list.');
      await stageMany([{ path, source }], topic); return copy(value);
    });
  }
  async function add(name, data) {
    return locked(async () => {
      if (!isObject(data)) throw new Error('A knot must be an object.');
      const structure = await schema(name), defaults = {};
      for (const field of structure.fields) if (Object.hasOwn(field, 'default')) defaults[field.name] = copy(field.default);
      const record = { ...defaults, ...copy(data), id: data.id || newId() }, records = [...await get(name), record];
      await validateRecords(name, records, structure);
      await stageMany([{ path: (await definition(name)).data, source: stringify(records) }], name); return copy(record);
    });
  }
  async function update(name, id, patch) {
    return locked(async () => {
      if (!isObject(patch)) throw new Error('An update must be an object.');
      if (Object.hasOwn(patch, 'id') && patch.id !== id) throw new Error('A knot id is stable and cannot be changed.');
      const records = await get(name), index = records.findIndex(record => record.id === id);
      if (index === -1) throw new Error(`Knot not found: ${id}.`);
      records[index] = { ...records[index], ...copy(patch), id };
      await validateRecords(name, records);
      await stageMany([{ path: (await definition(name)).data, source: stringify(records) }], name); return copy(records[index]);
    });
  }
  async function remove(name, id) {
    return locked(async () => {
      const records = await get(name);
      if (!records.some(record => record.id === id)) throw new Error(`Knot not found: ${id}.`);
      const next = records.filter(record => record.id !== id);
      await assertReferencesRetained(name, records, next);
      await stageMany([{ path: (await definition(name)).data, source: stringify(next) }], name); return true;
    });
  }
  async function setSchema(name, structure) {
    return locked(async () => {
      assertSchema(structure); await validateRecords(name, await get(name), structure);
      await stageMany([{ path: (await definition(name)).schema, source: stringify(structure) }], name); return copy(structure);
    });
  }
  async function createString({ id, label, fields = [] }) {
    return locked(async () => {
      if (!validKey(id)) throw new Error('Use a lowercase string key beginning with a letter, followed by letters, digits, _ or -.');
      const manifest = await config();
      if (Object.hasOwn(manifest.strings, id)) throw new Error(`String already exists: ${id}.`);
      const structure = { presentation: { primary: fields[0]?.name || 'id', secondary: [] }, fields: copy(fields) }; assertSchema(structure);
      for (const field of fields) if (field.type === 'reference' && field.string !== id && !Object.hasOwn(manifest.strings, field.string)) throw new Error(`Unknown reference string: ${field.string}.`);
      const def = { label: String(label || id), schema: `schemas/${id}.yaml`, data: `strings/${id}.yaml` };
      if (await published(def.schema, false, true) !== null || await published(def.data, false, true) !== null) throw new Error('Files already exist for that string key. Choose a different key.');
      manifest.strings[id] = def;
      await stageMany([{ path: 'knott.yaml', source: stringify(manifest) }, { path: def.schema, source: stringify(structure) }, { path: def.data, source: stringify([]) }], id); return copy(def);
    });
  }
  function changes() { return [...snapshots.values()].filter(file => file.source !== file.base).map(({ path, source, base }) => ({ path, source, base })); }
  function status() { return { dirtyCount: changes().length, storageAvailable, storageWarning }; }
  function subscribe(name, callback) {
    if (typeof callback !== 'function') throw new Error('Subscribe needs a callback.');
    if (!listeners.has(name)) listeners.set(name, new Set()); listeners.get(name).add(callback);
    return () => listeners.get(name)?.delete(callback);
  }
  async function refresh(name) {
    const def = await definition(name);
    await Promise.all([readFile(def.data, { fresh: true }), readFile(def.schema, { fresh: true })]);
    notify(name, { type: 'refresh' }); return get(name);
  }
  async function files() {
    const result = [];
    for (const path of await trackedPaths()) { const source = await readFile(path, { optional: true }); if (source !== null) result.push({ path, source }); }
    return result;
  }
  async function resetDrafts() {
    return locked(async () => {
      const next = new Map([...snapshots].filter(([, file]) => file.source === file.base));
      persist(next);
      notify('*', { type: 'reset' });
    });
  }
  async function acceptChanges(committed = changes()) {
    return locked(async () => {
      const next = new Map(snapshots);
      for (const file of committed) {
        const current = next.get(file.path); if (!current) continue;
        // Retain newer in-page edits against the just-committed source.
        next.set(file.path, { ...current, base: file.source });
      }
      try { persist(next); } catch (error) {
        // Git already succeeded. Keep the acknowledged state for storage errors,
        // but never replace a newer external snapshot after a draft conflict.
        if (error.code !== 'DRAFT_CONFLICT' && !storageCorrupt) snapshots = next;
      }
      notify('*', { type: 'commit' });
    });
  }
  if (typeof window !== 'undefined' && storage) window.addEventListener('storage', event => {
    if (event.key !== key) return;
    // Read the newest value; event.newValue may already have been superseded.
    try { adoptExternal(storage.getItem(key)); }
    catch { storageWarning = 'Another tab supplied unreadable drafts. Export current work before reloading.'; }
  });
  return Object.freeze({ config, get, schema, refresh, add, update, remove, setSchema, createString, readFile, stageFile, files, changes, status, subscribe, resetDrafts, acceptChanges });
}

export const knott = createKnott();
