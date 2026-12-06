import test from 'node:test';
import assert from 'node:assert/strict';
import { createKnott } from '../core/knott.js';
import { parse, stringify } from '../core/yaml.js';
import { assertSchema } from '../core/validation.js';

function fixture() {
  const sources = new Map(Object.entries({
    'knott.yaml': { project: { name: 'Test' }, strings: { things: { label: 'Things', data: 'strings/things.yaml', schema: 'schemas/things.yaml' }, visits: { label: 'Visits', data: 'strings/visits.yaml', schema: 'schemas/visits.yaml' } } },
    'schemas/things.yaml': { presentation: { primary: 'title' }, fields: [{ name: 'title', type: 'text', required: true }, { name: 'quantity', type: 'number', min: 1 }, { name: 'active', type: 'boolean', default: true }, { name: 'tags', type: 'list' }] },
    'schemas/visits.yaml': { fields: [{ name: 'thing', type: 'reference', string: 'things', required: true }, { name: 'date', type: 'date', required: true }] },
    'strings/things.yaml': [{ id: 'one', title: 'One', quantity: 2, extra: 'keep me' }],
    'strings/visits.yaml': [{ id: 'v1', thing: 'one', date: '2026-12-06' }],
    'fabric/weaves/saved.yaml': []
  }).map(([path, data]) => [path, stringify(data)]));
  const saved = new Map(), control = { beforeRead: null };
  const storage = { getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) };
  const fetcher = async url => {
    const path = new URL(url).pathname.slice(1);
    await control.beforeRead?.(path);
    const value = sources.get(path);
    return { ok: value !== undefined, status: value === undefined ? 404 : 200, text: async () => value };
  };
  const make = () => createKnott({ base: 'https://test.invalid/', fetcher, storage });
  return { make, sources, saved, storage, control };
}

test('YAML block syntax, flow lists, multiline text and dates round trip', () => {
  const value = parse('title: "A: title"\ntags: [one, two]\ndate: 2026-12-06\nnotes: |\n  Line one\n  Line two\n');
  assert.equal(value.date, '2026-12-06');
  assert.equal(value.notes, 'Line one\nLine two\n');
  assert.deepEqual(parse(stringify(value)), value);
});
test('YAML invalid and unsupported structures fail explicitly', () => {
  assert.throws(() => parse('x: 1\nx: 2'), /unique/);
  assert.throws(() => parse('x: &a [one]\ny: *a'), /aliases/);
  assert.throws(() => parse('x: !!timestamp 2026-12-06'), /Unresolved|custom/);
  assert.throws(() => parse('__proto__: {polluted: true}'), /reserved/);
  assert.throws(() => parse('x: .inf'), /finite/);
});
test('presentation definitions only use well-formed, existing field keys', () => {
  const schema = { fields: [{ name: 'title', type: 'text' }] };
  for (const presentation of [null, 'title', [], 1]) assert.throws(() => assertSchema({ ...schema, presentation }), /Presentation/);
  for (const primary of [false, 0, '', {}, 'missing']) assert.throws(() => assertSchema({ ...schema, presentation: { primary } }), /primary/);
  for (const secondary of ['title', { title: true }, null, 1]) assert.throws(() => assertSchema({ ...schema, presentation: { secondary } }), /Secondary/);
  for (const secondary of [[null], [3], ['missing']]) assert.throws(() => assertSchema({ ...schema, presentation: { secondary } }), /secondary/);
  assert.throws(() => assertSchema({ ...schema, presentation: { secondary: ['title', 'title'] } }), /Duplicate/);
  assert.doesNotThrow(() => assertSchema({ ...schema, presentation: { primary: 'id', secondary: ['title', 'id'] } }));
  assert.doesNotThrow(() => assertSchema({ ...schema, presentation: {} }));
});
test('invalid presentation source changes do not replace a saved schema', async () => {
  const k = fixture().make(), schema = await k.schema('things');
  const broken = { ...schema, presentation: { primary: 'title', secondary: 'quantity' } };
  await assert.rejects(k.setSchema('things', broken), /Secondary/);
  await assert.rejects(k.stageFile('schemas/things.yaml', stringify(broken)), /Secondary/);
  assert.deepEqual(await k.schema('things'), schema);
  assert.equal(k.status().dirtyCount, 0);
});
test('CRUD keeps identifiers, defaults, unknown fields and reference safety', async () => {
  const k = fixture().make();
  const record = await k.add('things', { title: 'Two', tags: ['a', 'b'] });
  assert.ok(record.id); assert.equal(record.active, true);
  await k.update('things', 'one', { title: 'Updated' });
  assert.equal((await k.get('things', 'one')).extra, 'keep me');
  await assert.rejects(k.update('things', 'one', { id: 'different' }), /stable/);
  await assert.rejects(k.remove('things', 'one'), /referenced/);
  await k.remove('things', record.id);
  assert.equal(await k.get('things', record.id), null);
});
test('consecutive writes do not drop parallel additions', async () => {
  const k = fixture().make();
  await Promise.all([k.add('things', { title: 'Two' }), k.add('things', { title: 'Three' })]);
  assert.equal((await k.get('things')).length, 3);
});
test('another tab changing drafts during an async save rejects without overwriting either newer files or UI input', async () => {
  const originalWindow = globalThis.window;
  try {
    for (const sendStorageEvent of [false, true]) {
      const handlers = [];
      globalThis.window = { addEventListener: (type, handler) => { if (type === 'storage') handlers.push(handler); } };
      const f = fixture(), k = f.make();
      await k.add('visits', { thing: 'one', date: '2026-12-05' });
      await k.get('things');
      const other = f.make();
      let enter, release;
      const entered = new Promise(resolve => { enter = resolve; });
      const gate = new Promise(resolve => { release = resolve; });
      f.control.beforeRead = path => {
        if (path === 'schemas/things.yaml') { enter(); return gate; }
      };
      const input = { title: 'My in-progress edit' };
      const pending = k.update('things', 'one', input);
      await entered;
      f.control.beforeRead = null;
      await other.update('things', 'one', { title: 'Newer draft from another tab' });
      const newestStorage = [...f.saved.values()][0];
      if (sendStorageEvent) for (const handler of handlers) handler({ key: 'knott:drafts:v2:https://test.invalid/', newValue: newestStorage });
      release();
      await assert.rejects(pending, /another tab/);
      assert.equal((await k.get('things', 'one')).title, 'Newer draft from another tab');
      assert.equal((await k.get('visits')).length, 2);
      assert.deepEqual(input, { title: 'My in-progress edit' });
      assert.equal([...f.saved.values()][0], newestStorage);
    }
  } finally {
    if (originalWindow === undefined) delete globalThis.window;
    else globalThis.window = originalWindow;
  }
});
test('validation failure leaves previous sources and drafts intact', async () => {
  const k = fixture().make();
  await assert.rejects(k.add('things', { title: 'Bad', quantity: 0 }), /at least/);
  await assert.rejects(k.add('things', { title: 'Bad', quantity: '4' }), /number/);
  await assert.rejects(k.add('things', { title: 'Bad', tags: [3] }), /text values/);
  await assert.rejects(k.add('visits', { thing: 'missing', date: '2026-12-06' }), /does not exist/);
  await assert.rejects(k.add('visits', { thing: 'one', date: '2026-02-30' }), /calendar date/);
  assert.equal(k.changes().length, 0);
});
test('persistent drafts reload; export and refresh do not discard them', async () => {
  const f = fixture(), k = f.make();
  await k.update('things', 'one', { title: 'Draft' });
  const next = f.make();
  assert.equal((await next.get('things', 'one')).title, 'Draft');
  await next.refresh('things');
  assert.equal((await next.get('things', 'one')).title, 'Draft');
  assert.ok((await next.files()).some(file => file.path === 'fabric/weaves/saved.yaml'));
  assert.equal(next.changes().length, 1);
  await next.resetDrafts();
  assert.equal((await next.get('things', 'one')).title, 'One');
});
test('structure changes never migrate or delete unknown data', async () => {
  const k = fixture().make(), schema = await k.schema('things');
  schema.fields = schema.fields.filter(field => field.name !== 'quantity');
  await k.setSchema('things', schema);
  assert.equal((await k.get('things', 'one')).quantity, 2);
  schema.fields.push({ name: 'required_new', type: 'text', required: true });
  await assert.rejects(k.setSchema('things', schema), /required/);
  assert.equal((await k.schema('things')).fields.length, 3);
});
test('new strings stage manifest, schema and data and persist together', async () => {
  const f = fixture(), k = f.make();
  await k.createString({ id: 'notes', label: 'Notes', fields: [{ name: 'title', type: 'text', required: true }] });
  assert.deepEqual(k.changes().map(c => c.path).sort(), ['data/schemas/notes.yaml', 'data/strings/notes.yaml', 'knott.yaml']);
  await k.add('notes', { title: 'First' });
  assert.equal((await f.make().get('notes')).length, 1);
  await assert.rejects(k.createString({ id: '../escape', label: 'Bad' }), /lowercase/);
});
test('source imports reject duplicate IDs and referenced deletions', async () => {
  const k = fixture().make();
  await assert.rejects(k.stageFile('strings/things.yaml', stringify([{ id: 'same', title: 'One' }, { id: 'same', title: 'Two' }])), /Duplicate/);
  await assert.rejects(k.stageFile('strings/things.yaml', '[]\n'), /referenced/);
  await assert.rejects(k.stageFile('../outside.yaml', '[]'), /not managed/);
  assert.equal(k.status().dirtyCount, 0);
});
test('only committed versions are acknowledged; later edits remain drafts', async () => {
  const f = fixture(), k = f.make();
  await k.update('things', 'one', { title: 'Commit one' });
  const committed = k.changes();
  await k.update('things', 'one', { title: 'Later edit' });
  await k.acceptChanges(committed);
  assert.equal(k.status().dirtyCount, 1);
  assert.equal(parse(k.changes()[0].base)[0].title, 'Commit one');
  assert.equal((await k.get('things', 'one')).title, 'Later edit');
});
test('committed snapshots bridge deployment delay and yield to refreshed source', async () => {
  const f = fixture(), k = f.make();
  await k.update('things', 'one', { title: 'Committed' });
  const committed = k.changes(); await k.acceptChanges(committed);
  assert.equal(k.status().dirtyCount, 0);
  const next = f.make();
  assert.equal((await next.get('things', 'one')).title, 'Committed');
  f.sources.set('strings/things.yaml', committed[0].source);
  await next.refresh('things');
  const newer = parse(committed[0].source); newer[0].title = 'Updated elsewhere';
  f.sources.set('strings/things.yaml', stringify(newer));
  await next.refresh('things');
  assert.equal((await next.get('things', 'one')).title, 'Updated elsewhere');
});
test('storage failures reject saves and keep the previous draft', async () => {
  const f = fixture(), k = f.make();
  await k.update('things', 'one', { title: 'Saved draft' });
  f.storage.setItem = () => { throw new Error('Quota'); };
  await assert.rejects(k.update('things', 'one', { title: 'Unsaved' }), /storage/);
  assert.equal((await k.get('things', 'one')).title, 'Saved draft');
  assert.equal(k.status().storageAvailable, false);
});
