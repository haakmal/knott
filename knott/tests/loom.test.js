// Controller/data regressions; this small DOM harness does not test browser layout.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createKnott } from '../core/knott.js';
import { parse, stringify } from '../core/yaml.js';
import { mountLoom } from '../workbench/loom.js';

// Native NodeList is iterable and has forEach, but deliberately no Array find/at.
class NodeList {
  constructor(nodes) { this.length = nodes.length; nodes.forEach((node, index) => { this[index] = node; }); }
  *[Symbol.iterator]() { for (let index = 0; index < this.length; index++) yield this[index]; }
  forEach(callback) { for (let index = 0; index < this.length; index++) callback(this[index], index, this); }
  item(index) { return this[index] ?? null; }
}
class Element {
  constructor(tag = 'div') {
    this.tagName = tag.toUpperCase(); this.children = []; this.dataset = {}; this.attributes = {}; this.events = {};
    this.value = ''; this.hidden = false; this.disabled = false; this.className = ''; this._text = ''; this.ownerDocument = globalThis.document;
  }
  get textContent() { return this._text + this.children.map(node => node.textContent).join(''); }
  set textContent(value) { this._text = String(value ?? ''); this.children = []; }
  append(...nodes) { for (const node of nodes) if (node instanceof Element) { node.parent = this; this.children.push(node); } }
  prepend(node) { node.parent = this; this.children.unshift(node); }
  replaceChildren(...nodes) { this.children = []; this._text = ''; this.append(...nodes); }
  setAttribute(key, value) { this.attributes[key] = String(value); }
  removeAttribute(key) { delete this.attributes[key]; }
  getAttribute(key) { return this.attributes[key] ?? null; }
  addEventListener(key, listener) { (this.events[key] ??= []).push(listener); }
  removeEventListener(key, listener) { this.events[key] = (this.events[key] || []).filter(item => item !== listener); }
  async fire(key) { if (this.disabled) return; for (const listener of this.events[key] || []) await listener({ target: this, preventDefault() {} }); }
  querySelectorAll(query) {
    const selectors = query.split(',').map(value => value.trim());
    const matches = node => selectors.some(selector => selector[0] === '.' ? node.className.split(' ').includes(selector.slice(1)) : selector[0] === '#' ? node.id === selector.slice(1) : node.tagName === selector.toUpperCase());
    return new NodeList(this.children.flatMap(node => [...(matches(node) ? [node] : []), ...node.querySelectorAll(query)]));
  }
  querySelector(query) { return this.querySelectorAll(query)[0] || null; }
  focus() { globalThis.document.activeElement = this; }
  select() { this.selectionMade = true; }
}
globalThis.document = { createElement: tag => new Element(tag), activeElement: null };
let confirmation = true;
globalThis.confirm = () => confirmation;
const copied = [];
Object.defineProperty(globalThis, 'navigator', { configurable: true, value: { clipboard: { writeText: async text => { copied.push(text); } } } });
const initial = [
  { id: 'game-picker', name: 'Game picker', type: 'randomiser', source: 'games', filters: [{ field: 'available', operator: 'eq', value: true }], buttonLabel: 'Pick a game' },
  { id: 'game-count', name: 'Game count', type: 'counter', source: 'games', filters: [], display: 'title' }
];
const fixtures = new Map(await Promise.all(['knott.yaml', 'data/strings/games.yaml', 'data/strings/plays.yaml', 'data/schemas/games.yaml', 'data/schemas/plays.yaml'].map(async path => [path, await readFile(new URL(`./fixtures/project/${path}`, import.meta.url), 'utf8')])));
async function settle() { for (let count = 0; count < 8; count++) await new Promise(resolve => setImmediate(resolve)); }
async function setup({ items = initial, path = 'data/weaves.yaml', raw } = {}) {
  confirmation = true;
  const files = new Map(fixtures), manifest = parse(files.get('knott.yaml'));
  manifest.weaves = path; files.set('knott.yaml', stringify(manifest)); files.set(path, raw ?? stringify(items));
  const values = new Map(), storage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) };
  const knott = createKnott({ base: new URL('https://loom.test/'), storage, fetcher: async url => { const source = files.get(new URL(url).pathname.slice(1)); return { ok: source !== undefined, status: source === undefined ? 404 : 200, text: async () => source ?? '' }; } });
  const host = new Element('main'), notices = [];
  const controller = await mountLoom({ host, knott, notify: (message, kind) => notices.push({ message, kind }) });
  const byId = id => host.querySelector(`#${id}`);
  const input = name => [...host.querySelectorAll('input,select,textarea')].find(node => node.name === name);
  const edit = async (name, value, event = 'input') => { const node = input(name); assert.ok(node, `Missing control ${name}`); node.value = String(value); await node.fire(event); await settle(); };
  const click = async label => { const node = [...host.querySelectorAll('button')].find(item => item.textContent === label); assert.ok(node, `Missing button ${label}`); await node.fire('click'); await settle(); };
  return { host, knott, files, controller, notices, byId, input, edit, click, saved: async () => parse(await knott.readFile(path)) };
}

await test('Loom is a compact labelled editor and uses the runtime component for a read-only preview', async () => {
  const view = await setup();
  assert.equal(view.byId('loom-weave').value, 'game-picker');
  assert.equal(view.byId('loom-save').disabled, true);
  assert.equal(view.controller.isDirty(), false);
  assert.equal(view.input('type').value, 'randomiser');
  assert.deepEqual(view.input('type').children.map(node => [node.value, node.textContent]), [['randomiser', 'Randomiser'], ['filter', 'Filtered list'], ['counter', 'Counter']]);
  assert.ok([...view.host.querySelectorAll('label')].some(node => node.textContent === 'Type' && node.htmlFor === view.input('type').id));
  assert.ok(view.host.querySelector('.knott-weave-action'));
  assert.equal(view.byId('loom-code-toggle').textContent, 'View code');
  assert.equal(view.byId('loom-code-toggle').querySelector('span').dataset.icon, 'code');
  assert.ok([...view.host.querySelectorAll('label,h2,h3')].every(node => !node.querySelector('.icon')));
  assert.ok([...view.host.querySelectorAll('span')].some(node => node.dataset.icon === 'shuffle'));
  assert.ok([...view.host.querySelectorAll('summary')].every(node => node.getAttribute('aria-label')?.startsWith('Help:')));
  assert.equal(view.byId('loom-code').hidden, true);
  const before = view.knott.changes();
  await view.click('Pick a game');
  assert.deepEqual(view.knott.changes(), before);
  const result = view.host.querySelector('.knott-weave-selection').textContent;
  assert.notEqual(result, 'Ready to pick.');
  await view.controller.refresh();
  assert.equal(view.host.querySelector('.knott-weave-selection').textContent, result);
  view.controller.destroy();
});

await test('saving uses the configured YAML path and retains other weave types and unknown properties', async () => {
  const items = structuredClone(initial); items[1].custom = { note: 'Keep me' };
  const view = await setup({ items, path: 'data/widgets.yaml' });
  await view.edit('name', 'Available games');
  assert.equal(view.controller.isDirty(), true); assert.equal(view.byId('loom-copy').disabled, true);
  await view.click('Save');
  const saved = await view.saved();
  assert.equal(saved[0].id, 'game-picker'); assert.equal(saved[0].name, 'Available games');
  assert.deepEqual(saved[1], items[1]);
  assert.deepEqual(view.knott.changes().map(item => item.path), ['data/widgets.yaml']);
  assert.equal(view.controller.isDirty(), false); assert.equal(view.byId('loom-copy').disabled, false);
  assert.equal(view.notices.at(-1).kind, 'success');
  view.controller.destroy();
});

await test('all weave types can be created, saved and reopened with stable embed IDs', async () => {
  const view = await setup();
  await view.click('New weave');
  assert.equal(view.input('type').value, 'randomiser');
  assert.equal(view.input('name').value, '');
  assert.equal(view.byId('loom-copy').disabled, true);
  await view.edit('name', 'Game picker');
  await view.click('Save');
  const created = (await view.saved()).at(-1);
  assert.equal(created.type, 'randomiser'); assert.equal(created.id, 'game-picker-2');
  assert.equal(created.display, undefined);
  await view.edit('name', 'Tonight'); await view.click('Save');
  assert.equal((await view.saved()).at(-1).id, 'game-picker-2');
  await view.click('Copy embed');
  assert.match(copied.at(-1), /data-knott-weave="game-picker-2"/);
  assert.match(copied.at(-1), /src="\.\/fabric\/weaves\/embed\.js"/);
  assert.ok(!copied.at(-1).includes('data-knott-config'));
  assert.ok(!copied.at(-1).includes('Tonight'));
  await view.click('View code');
  await view.edit('embedPath', '../../');
  await view.click('Copy embed');
  assert.match(copied.at(-1), /src="\.\.\/\.\.\/fabric\/weaves\/embed\.js"/);
  const createdIds = [{ id: 'game-picker-2', type: 'randomiser', name: 'Tonight' }];
  for (const [type, name] of [['filter', 'Available list'], ['counter', 'Available count']]) {
    await view.click('New weave');
    assert.equal(view.input('type').value, 'randomiser');
    await view.edit('name', name); await view.edit('type', type, 'change');
    assert.equal(view.input('buttonLabel'), undefined);
    await view.click('Add condition');
    await view.edit('rule-0-field', 'available', 'change');
    await view.click('Save');
    const saved = (await view.saved()).at(-1);
    assert.equal(saved.type, type); assert.equal(saved.name, name); assert.equal(saved.source, 'games');
    assert.deepEqual(saved.filters, [{ field: 'available', operator: 'eq', value: true }]);
    assert.equal(view.controller.isDirty(), false); assert.equal(view.byId('loom-copy').disabled, false);
    await view.click('Copy embed'); assert.ok(copied.at(-1).includes(`data-knott-weave="${saved.id}"`));
    createdIds.push({ id: saved.id, type, name });
  }
  view.controller.destroy();
  view.controller = await mountLoom({ host: view.host, knott: view.knott });
  for (const item of createdIds) {
    await view.edit('weave', item.id, 'change');
    assert.equal(view.input('type').value, item.type); assert.equal(view.input('name').value, item.name);
    assert.equal(view.byId('loom-weave').value, item.id); assert.equal(view.byId('loom-copy').disabled, false);
    assert.equal(!!view.input('buttonLabel'), item.type === 'randomiser');
  }
  view.controller.destroy();
});

await test('type changes preserve the same configuration, input state and ID through round trips, saves and discard', async () => {
  const configured = { id: 'curated-games', name: 'Curated games', type: 'counter', source: 'games',
    filters: [{ field: 'available', operator: 'eq', value: true }, { field: 'min_players', operator: 'lte', value: 2 }, { field: 'max_players', operator: 'gte', value: 4 }],
    selectedIds: ['azul', 'cascadia'], display: 'id', buttonLabel: 'Pick tonight' };
  const view = await setup({ items: [configured, initial[0]] });
  assert.equal(view.byId('loom-weave').value, configured.id);
  assert.equal(view.input('type').value, 'counter');
  assert.equal(view.host.querySelector('.knott-weave-count').textContent, '2');
  const typeInput = view.input('type'), nameInput = view.input('name'), numberInput = view.input('rule-1-value');
  await view.edit('rule-1-value', '2.0');
  for (const type of ['filter', 'randomiser', 'counter']) {
    typeInput.focus();
    await view.edit('type', type, 'change');
    assert.equal(view.input('type'), typeInput); assert.equal(document.activeElement, typeInput);
    assert.equal(view.input('name'), nameInput); assert.equal(view.input('rule-1-value'), numberInput);
    assert.equal(numberInput.value, '2.0'); assert.equal(view.input('source').value, 'games');
    assert.equal(view.controller.isDirty(), type !== 'counter');
    assert.equal(view.byId('loom-copy').disabled, type !== 'counter');
    assert.equal(!!view.input('buttonLabel'), type === 'randomiser');
    if (type === 'filter') assert.deepEqual([...view.host.querySelectorAll('li')].map(node => node.textContent), ['azul', 'cascadia']);
    if (type === 'randomiser') assert.equal(view.input('buttonLabel').value, 'Pick tonight');
    if (type === 'counter') assert.equal(view.host.querySelector('.knott-weave-count').textContent, '2');
  }
  assert.deepEqual((await view.saved())[0], configured); assert.equal(view.knott.changes().length, 0);
  await view.edit('type', 'randomiser', 'change'); await view.click('Save');
  assert.deepEqual((await view.saved())[0], { ...configured, type: 'randomiser' });
  await view.click('Copy embed'); assert.ok(copied.at(-1).includes(`data-knott-weave="${configured.id}"`));
  await view.edit('name', 'Unsaved name'); await view.edit('type', 'filter', 'change');
  assert.equal(view.input('name').value, 'Unsaved name'); assert.equal(view.byId('loom-copy').disabled, true);
  confirmation = false; await view.click('Discard'); assert.equal(view.input('type').value, 'filter');
  confirmation = true; await view.click('Discard');
  assert.equal(view.input('type').value, 'randomiser'); assert.equal(view.input('name').value, configured.name);
  assert.equal(view.input('buttonLabel').value, 'Pick tonight'); assert.equal(view.controller.isDirty(), false);
  await view.edit('type', 'counter', 'change'); await view.click('Save');
  assert.deepEqual((await view.saved())[0], configured); assert.deepEqual((await view.saved())[1], initial[0]);
  view.controller.destroy();
  let block = false, release, started;
  const pause = new Promise(resolve => { release = resolve; });
  const loading = new Promise(resolve => { started = resolve; });
  const delayed = { ...view.knott, get: async (...args) => { if (block) { started(); await pause; } return view.knott.get(...args); } };
  view.controller = await mountLoom({ host: view.host, knott: delayed });
  block = true;
  const selector = view.input('type'); selector.focus(); selector.value = 'filter';
  const changing = selector.fire('change');
  await loading;
  const movedTo = view.input('name'); movedTo.focus();
  release(); await changing; await settle();
  assert.equal(document.activeElement, movedTo);
  assert.equal(view.input('name'), movedTo); assert.equal(view.input('type'), selector);
  view.controller.destroy();
});

await test('conditions preserve Boolean and number types and blank numbers block saving', async () => {
  const view = await setup();
  await view.edit('rule-0-value', false, 'change');
  await view.click('Add condition');
  await view.edit('rule-1-field', 'min_players', 'change');
  await view.edit('rule-1-operator', 'lte', 'change');
  await view.edit('rule-1-value', '');
  assert.equal(view.byId('loom-save').disabled, true);
  await view.edit('rule-1-value', '4');
  await view.click('Save');
  const conditions = (await view.saved())[0].filters;
  assert.deepEqual(conditions, [{ field: 'available', operator: 'eq', value: false }, { field: 'min_players', operator: 'lte', value: 4 }]);
  await view.edit('rule-1-operator', 'empty', 'change');
  assert.equal(view.input('rule-1-value'), undefined);
  await view.click('Save');
  assert.deepEqual((await view.saved())[0].filters[1], { field: 'min_players', operator: 'empty' });
  view.controller.destroy();
});
await test('unsaved forms survive hide/show and refresh, while changing the selected weave requires consent', async () => {
  const view = await setup();
  await view.edit('name', 'Unfinished picker');
  const originalInput = view.input('name');
  view.host.hidden = true; view.host.hidden = false;
  await view.controller.refresh();
  assert.equal(view.input('name'), originalInput);
  assert.equal(view.input('name').value, 'Unfinished picker');
  assert.equal(view.controller.isDirty(), true);
  confirmation = false;
  await view.edit('weave', 'game-count', 'change');
  assert.equal(view.byId('loom-weave').value, 'game-picker');
  assert.equal(view.input('name').value, 'Unfinished picker');
  await view.click('New weave');
  assert.equal(view.input('name').value, 'Unfinished picker');
  confirmation = true;
  await view.click('Discard');
  assert.equal(view.input('name').value, 'Game picker');
  await view.edit('weave', 'game-count', 'change');
  assert.ok(view.host.querySelector('.knott-weave-count'));
  assert.equal(view.input('buttonLabel'), undefined);
  view.controller.destroy();
});

await test('changing the String guards existing conditions, then clears source-specific rules', async () => {
  const view = await setup();
  confirmation = false;
  await view.edit('source', 'plays', 'change');
  assert.equal(view.input('source').value, 'games'); assert.ok(view.input('rule-0-value'));
  confirmation = true;
  await view.edit('source', 'plays', 'change');
  assert.equal(view.input('rule-0-value'), undefined);
  await view.click('Save');
  const item = (await view.saved())[0];
  assert.equal(item.source, 'plays'); assert.deepEqual(item.filters, []); assert.equal(item.display, undefined);
  view.controller.destroy();
});

await test('a concurrent edit is retained and local unfinished work is not silently overwritten', async () => {
  const view = await setup();
  await view.edit('name', 'My unfinished name');
  const latest = await view.saved(); latest[0].name = 'Changed elsewhere';
  await view.knott.stageFile('data/weaves.yaml', stringify(latest)); await settle();
  assert.equal(view.input('name').value, 'My unfinished name');
  await view.click('Save');
  assert.equal((await view.saved())[0].name, 'Changed elsewhere');
  assert.equal(view.controller.isDirty(), true);
  assert.match(view.notices.at(-1).message, /changed elsewhere/);
  await view.click('Discard');
  assert.equal(view.input('name').value, 'Changed elsewhere');
  view.controller.destroy();
});

await test('saving merges unrelated newly saved weaves and deleting only removes the selected weave', async () => {
  const view = await setup();
  await view.edit('name', 'My picker');
  const latest = await view.saved(); latest.push({ id: 'another', name: 'Another', type: 'randomiser', source: 'games', filters: [] });
  await view.knott.stageFile('data/weaves.yaml', stringify(latest)); await settle();
  await view.click('Save');
  assert.equal((await view.saved()).length, 3);
  await view.click('Delete');
  assert.deepEqual((await view.saved()).map(item => item.id), ['game-count', 'another']);
  assert.equal(view.byId('loom-weave').value, 'game-count'); assert.equal(view.input('type').value, 'counter');
  view.controller.destroy();
});

await test('new String choices are refreshed without dropping an unfinished configuration', async () => {
  const view = await setup();
  await view.edit('name', 'Keep this name');
  await view.knott.createString({ id: 'notes', label: 'Notes', fields: [{ name: 'title', label: 'Title', type: 'text' }] });
  await settle(); await view.controller.refresh();
  assert.equal(view.input('name').value, 'Keep this name');
  assert.ok(view.input('source').children.some(node => node.value === 'notes'));
  view.controller.destroy();
});

await test('malformed saved configuration is visible and cannot be overwritten by the editor', async () => {
  const view = await setup({ raw: 'not: a list\n' });
  assert.equal(view.byId('loom-save').disabled, true);
  assert.equal(view.byId('loom-new').disabled, true);
  assert.match(view.byId('loom-preview').textContent, /must be a list/);
  assert.equal(view.knott.changes().length, 0);
  view.controller.destroy();
});

await test('reference conditions follow renamed records without discarding the unfinished weave', async () => {
  const view = await setup({ items: [{ id: 'play-picker', name: 'Play picker', type: 'randomiser', source: 'plays', filters: [{ field: 'game_id', operator: 'eq', value: 'azul' }] }] });
  assert.equal(view.input('rule-0-value').children.find(item => item.value === 'azul').textContent, 'Azul');
  await view.edit('name', 'Unsaved title');
  await view.knott.update('games', 'azul', { title: 'Azul revised' });
  await settle(); await view.controller.refresh();
  assert.equal(view.input('rule-0-value').children.find(item => item.value === 'azul').textContent, 'Azul revised');
  assert.equal(view.input('name').value, 'Unsaved title');
  assert.equal(view.controller.isDirty(), true);
  view.controller.destroy();
});

await test('discarding after a changed weave-file location adopts the new path for subsequent saves', async () => {
  const view = await setup(); view.controller.destroy();
  const manifest = await view.knott.config(), sources = new Map([['old.yaml', stringify(initial)], ['new.yaml', stringify(initial)]]);
  manifest.weaves = 'old.yaml';
  const notices = [];
  const adapter = { ...view.knott, subscribe: undefined, config: async () => structuredClone(manifest), readFile: async path => sources.get(path), stageFile: async (path, source) => { sources.set(path, source); } };
  const controller = await mountLoom({ host: view.host, knott: adapter, notify: message => notices.push(message) });
  await view.edit('name', 'Unfinished'); manifest.weaves = 'new.yaml';
  await controller.refresh(); await view.click('Save');
  assert.match(notices.at(-1), /file location changed/);
  await view.click('Discard'); await view.edit('name', 'New location'); await view.click('Save');
  assert.equal(parse(sources.get('new.yaml'))[0].name, 'New location');
  assert.equal(parse(sources.get('old.yaml'))[0].name, 'Game picker');
  controller.destroy();
});
