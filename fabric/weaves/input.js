/** Schema-driven forms. Writes are explicit browser drafts, never Git requests. */
import { assertField, assertRecords, assertSchema } from '../../knott/core/validation.js';
import { sameData } from '../../knott/core/layout.js';

const copy = value => structuredClone(value);
const present = value => value !== undefined && value !== null && value !== '' && !(Array.isArray(value) && !value.length);
const modeFor = config => config.mode || 'create';
let sequence = 0;

export function validateInputWeave(config, schema) {
  if (config.mode !== undefined && !['create', 'update'].includes(config.mode)) throw new Error('Input action must be create or update.');
  if (config.targetId !== undefined && (typeof config.targetId !== 'string' || !config.targetId.trim())) throw new Error('Choose a valid knot ID for this input form.');
  if (config.fields !== undefined && (!Array.isArray(config.fields) || !config.fields.length || config.fields.some(name => typeof name !== 'string' || !name))) throw new Error('Choose at least one input field.');
  if (config.fields && new Set(config.fields).size !== config.fields.length) throw new Error('Input fields must not contain duplicates.');
  if (!schema) return config;
  assertSchema(schema);
  const fields = new Map((schema.fields || []).map(field => [field.name, field]));
  const selected = new Set(config.fields || fields.keys());
  if (!selected.size) throw new Error('This String needs at least one field for an input form.');
  for (const name of selected) if (!fields.has(name)) throw new Error(`Input field not found: ${name}.`);
  if (modeFor(config) === 'create') {
    for (const field of fields.values()) {
      if (!field.required || selected.has(field.name)) continue;
      try { assertField(field, field.default); }
      catch { throw new Error(`Include ${field.label || field.name}: it is required and has no valid default.`); }
    }
  }
  return config;
}

function defaultsFor(schema) {
  return Object.fromEntries(schema.fields.filter(field => Object.hasOwn(field, 'default')).map(field => [field.name, copy(field.default)]));
}
function labelValue(value, fallback) {
  return !present(value) ? fallback : Array.isArray(value) ? value.join(', ') : String(value);
}
function valueFrom(field, node) {
  if (field.type === 'boolean') return node.checked;
  if (field.type === 'number') return node.validity?.badInput ? NaN : node.value === '' ? null : Number(node.value);
  if (field.type === 'list') return node.value.split(/\r?\n/).map(value => value.trim()).filter(Boolean);
  return node.value;
}

/** The caller owns the root; cleanup removes listeners without clearing a newer mount. */
export async function mountInputWeave(root, {knott, writer, config, preview, basePath, onResult, validate, select, isCurrent}) {
  const doc = root.ownerDocument || globalThis.document;
  const make = (tag, text, className) => {
    const node = doc.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  let alive = true, busy = false, completed = false, client, schema, baseline, activeId = '', loadTicket = 0, storageReady = false;
  let controls = new Map(), touched = new Set(), fieldListeners = [];
  const listeners = [];
  const current = () => alive && isCurrent();
  function cleanup() { alive = false; loadTicket++; fieldListeners.splice(0).forEach(dispose => dispose()); listeners.splice(0).forEach(dispose => dispose()); }
  function listen(node, type, handler, field = false) {
    node.addEventListener(type, handler);
    (field ? fieldListeners : listeners).push(() => node.removeEventListener(type, handler));
  }
  const title = make('h3', config.name || 'Untitled weave', 'knott-weave-title');
  const note = make('p', preview ? 'Preview only. Checking input does not save a draft.' : 'Saves a draft in this browser. Publish from Workbench.', 'knott-weave-note');
  const form = make('form', undefined, 'knott-weave-form'); form.noValidate = true;
  const targetArea = make('div', undefined, 'knott-weave-target');
  const fieldsArea = make('div', undefined, 'knott-weave-fields');
  const status = make('p', 'Loading…', 'knott-weave-status'); status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
  const actions = make('div', undefined, 'knott-weave-actions');
  const action = (text, iconName, secondary = false) => {
    const button = make('button', undefined, `knott-weave-action${secondary ? ' knott-weave-action-secondary' : ''}`);
    const icon = make('span', undefined, 'knott-weave-icon'); icon.dataset.icon = iconName; icon.setAttribute('aria-hidden', 'true');
    button.append(icon, make('span', text)); return button;
  };
  const submit = action(preview ? 'Check input' : 'Save draft', preview ? 'check' : 'floppy-disk'); submit.type = 'submit'; submit.disabled = true;
  const fresh = action('New entry', 'plus', true); fresh.type = 'button'; fresh.hidden = true;
  const reload = action(modeFor(config) === 'update' ? 'Reload entry' : 'Reload form', 'arrow-down', true); reload.type = 'button'; reload.hidden = true;
  reload.title = 'Discard this form’s input and load the latest data.';
  const refreshChoices = action('Refresh choices', 'arrow-down', true); refreshChoices.type = 'button'; refreshChoices.hidden = true;
  refreshChoices.title = 'Update entry and reference choices without changing your input.';
  const workbench = make('a', 'Open Workbench', 'knott-weave-workbench');
  workbench.href = `${basePath.endsWith('/') ? basePath : `${basePath}/`}knott/`;
  actions.append(submit, fresh, reload, refreshChoices);
  if (!preview) actions.append(workbench);
  form.append(targetArea, fieldsArea, actions);
  root.replaceChildren(title, note, form, status);

  function setBusy(value) {
    busy = value;
    for (const {node} of controls.values()) node.disabled = busy || completed;
    for (const node of targetArea.querySelectorAll('select')) node.disabled = busy;
    submit.disabled = busy || completed || !schema || (modeFor(config) === 'update' && !baseline);
    fresh.disabled = busy; reload.disabled = busy; refreshChoices.disabled = busy || completed;
  }
  function storageCheck() {
    if (preview) return;
    // A previously usable store may recover after quota is freed; core persists
    // atomically and will throw again if saving still fails. Never accept a
    // memory-only client as a durable draft writer.
    storageReady ||= client?.status?.().storageAvailable === true;
    if (!storageReady) throw new Error(`This form cannot save: ${client?.status?.().storageWarning || 'browser draft storage is unavailable. Enable storage for this site, reload and try again.'}`);
  }
  function dirty() { return touched.size > 0; }
  function clearFields() {
    fieldListeners.splice(0).forEach(dispose => dispose());
    controls = new Map(); touched = new Set(); fieldsArea.replaceChildren();
  }
  function fillChoices(node, options, value, {emptyLabel = 'Choose…', missingLabel = 'missing'} = {}) {
    const empty = make('option', emptyLabel); empty.value = ''; const items = [empty];
    if (present(value) && !options.some(option => option.value === value)) {
      const missing = make('option', `${value} — ${missingLabel}`); missing.value = value; items.push(missing);
    }
    for (const option of options) { const item = make('option', option.label); item.value = option.value; items.push(item); }
    node.replaceChildren(...items); node.value = value ?? '';
  }
  async function referenceChoices(field) {
    const [records, structure] = await Promise.all([client.get(field.string), client.schema(field.string)]);
    return records.map(record => ({value: record.id, label: labelValue(record[field.display || structure.presentation?.primary || 'title'], record.id)}));
  }
  function showChoicesAction() {
    refreshChoices.hidden = !schema || (!schema.fields.some(field => field.type === 'reference' && (!config.fields || config.fields.includes(field.name))) && !(modeFor(config) === 'update' && !config.targetId));
  }
  async function renderFields(data, ticket) {
    const wanted = config.fields || schema.fields.map(field => field.name);
    const definitions = wanted.map(name => schema.fields.find(field => field.name === name));
    const referenceOptions = new Map();
    await Promise.all(definitions.filter(field => field.type === 'reference').map(async field => {
      referenceOptions.set(field.name, await referenceChoices(field));
    }));
    if (!current() || ticket !== loadTicket) return;
    clearFields();
    let booleans;
    for (const field of definitions) {
      const row = make('div', undefined, 'knott-weave-field'), id = `knott-input-${++sequence}`;
      const label = make('label', `${field.label || field.name}${field.required ? ' *' : ''}`); label.htmlFor = id;
      const head = make('div', undefined, 'knott-weave-field-head');
      let node;
      if (['textarea', 'markdown', 'list'].includes(field.type)) {
        node = make('textarea'); node.rows = field.type === 'list' ? 3 : 4;
        node.value = field.type === 'list' ? (Array.isArray(data[field.name]) ? data[field.name].join('\n') : '') : (data[field.name] ?? '');
      } else if (['select', 'reference'].includes(field.type)) {
        node = make('select');
        const options = field.type === 'reference' ? referenceOptions.get(field.name) : field.options.map(value => ({value, label: value}));
        fillChoices(node, options, data[field.name]);
      } else {
        node = make('input'); node.type = field.type === 'boolean' ? 'checkbox' : field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text';
        if (field.type === 'boolean') node.checked = data[field.name] === true;
        else node.value = data[field.name] ?? '';
        if (['url', 'image'].includes(field.type)) { node.inputMode = 'url'; node.spellcheck = false; }
        if (field.type === 'number') { node.step = field.integer ? '1' : 'any'; if (field.min !== undefined) node.min = field.min; if (field.max !== undefined) node.max = field.max; }
      }
      node.id = id; node.name = field.name;
      // A required boolean may be false; native checkbox required means "must tick".
      node.required = field.required === true && field.type !== 'boolean';
      if (field.type === 'boolean') { label.textContent = ''; label.className = 'knott-weave-checkbox'; label.append(node, make('span', `${field.label || field.name}${field.required ? ' *' : ''}`)); }
      head.append(label);
      const help = field.description || (field.type === 'list' ? 'One item per line. Empty lines are ignored.' : field.type === 'markdown' ? 'Use simple Markdown. HTML is displayed as text.' : '');
      if (help) {
        const hint = make('details', undefined, 'knott-weave-hint'), toggle = make('summary', '?'); toggle.setAttribute('aria-label', `Help: ${field.label || field.name}`);
        const text = make('p', help); text.id = `${id}-help`; node.setAttribute('aria-describedby', text.id); hint.append(toggle, text); head.append(hint);
      }
      row.append(head); if (field.type !== 'boolean') row.append(node);
      const change = () => { touched.add(field.name); };
      listen(node, 'input', change, true); listen(node, 'change', change, true);
      controls.set(field.name, {field, node});
      if (field.type === 'boolean') { if (!booleans) { booleans = make('div', undefined, 'knott-weave-checkboxes'); fieldsArea.append(booleans); } booleans.append(row); }
      else { booleans = null; fieldsArea.append(row); }
    }
  }
  async function loadEntry(id, {refresh = false} = {}) {
    const ticket = ++loadTicket; setBusy(true);
    const previousSchema = schema;
    try {
      if (refresh) await client.refresh?.(config.source);
      const [nextSchema, records] = await Promise.all([client.schema(config.source), client.get(config.source)]);
      if (!current() || ticket !== loadTicket) return;
      validate(config, nextSchema); schema = nextSchema;
      let nextBaseline;
      if (modeFor(config) === 'update') {
        const matches = select(records, config), record = matches.find(item => item.id === id);
        if (!record) throw new Error(id ? 'This entry is no longer available to this form. Choose another entry or review its conditions.' : 'Choose an entry to edit.');
        nextBaseline = copy(record);
      } else nextBaseline = defaultsFor(schema);
      await renderFields(nextBaseline, ticket);
      if (!current() || ticket !== loadTicket) return;
      baseline = nextBaseline; activeId = modeFor(config) === 'update' ? id : '';
      completed = false; fresh.hidden = true;
      showChoicesAction();
      reload.hidden = modeFor(config) !== 'update';
      status.textContent = schema.fields.some(field => field.required && (config.fields || schema.fields.map(item => item.name)).includes(field.name)) ? '* Required fields' : '';
      if (!preview && !client.status?.().storageAvailable) status.textContent = 'Browser draft storage is unavailable. This form cannot save until storage is available.';
    } catch (error) {
      if (!current() || ticket !== loadTicket) return;
      schema = previousSchema;
      status.textContent = error.message;
      if (!controls.size) baseline = null;
      const selector = targetArea.querySelector('select'); if (selector) selector.value = activeId;
      reload.hidden = false;
    } finally { if (current() && ticket === loadTicket) setBusy(false); }
  }
  async function submitInput(event) {
    event.preventDefault();
    if (!current() || busy || completed || !baseline) return;
    setBusy(true);
    try {
      storageCheck();
      const nextSchema = await client.schema(config.source); validate(config, nextSchema);
      const values = {}, expected = {};
      for (const [name, {field, node}] of controls) {
        const value = valueFrom(field, node);
        if (modeFor(config) === 'create' || (touched.has(name) && !sameData(value, baseline[name]))) {
          values[name] = value; expected[name] = copy(baseline[name]);
        }
      }
      const records = await client.get(config.source);
      let candidate;
      if (modeFor(config) === 'update') {
        const latest = records.find(record => record.id === activeId);
        if (!latest) throw new Error('This entry no longer exists. Your input is kept.');
        if (!select(records, config).some(record => record.id === activeId)) throw new Error('This entry no longer matches this form’s conditions. Your input is kept. Review the entry in Workbench.');
        for (const name of Object.keys(expected)) if (!sameData(latest[name], expected[name])) {
          const error = new Error('This entry has a newer edit. Your input is kept. Reload entry before saving again.'); error.code = 'STALE_KNOT'; throw error;
        }
        candidate = {...latest, ...values};
      } else {
        let id = 'input-preview'; while (records.some(record => record.id === id)) id += '-new';
        candidate = {...defaultsFor(nextSchema), ...values, id};
      }
      const checked = modeFor(config) === 'create' ? [...records, candidate] : records.map(record => record.id === activeId ? candidate : record);
      await assertRecords(checked, nextSchema, name => client.get(name));
      if (!current()) return;
      if (preview) {
        status.textContent = 'Input is valid. Preview only; no draft was saved.';
        onResult({mode: modeFor(config), preview: true, result: copy(candidate)});
      } else if (modeFor(config) === 'create') {
        const record = await client.add(config.source, values);
        if (!current()) return;
        completed = true; fresh.hidden = false;
        status.textContent = 'Draft saved in this browser. Publish from Workbench.';
        onResult({mode: 'create', preview: false, result: record});
      } else if (Object.keys(values).length) {
        const record = await client.update(config.source, activeId, values, {expected});
        if (!current()) return;
        baseline = copy(record); touched.clear();
        // Another editor may have changed a field this form did not submit.
        // Match visible values to the returned record before resetting its baseline.
        for (const [name, {field, node}] of controls) {
          if (field.type === 'boolean') node.checked = record[name] === true;
          else {
            // Native selects clear their value if no option matches. An untouched
            // reference may have changed to a newly created knot in another form.
            if (['select', 'reference'].includes(field.type) && present(record[name]) && ![...node.querySelectorAll('option')].some(option => option.value === record[name])) {
              const currentOption = make('option', `${record[name]} — current`); currentOption.value = record[name]; node.append(currentOption);
            }
            node.value = field.type === 'list' ? (Array.isArray(record[name]) ? record[name].join('\n') : '') : (record[name] ?? '');
          }
        }
        status.textContent = 'Draft saved in this browser. Publish from Workbench.';
        onResult({mode: 'update', preview: false, result: record});
      } else status.textContent = 'No changes to save.';
    } catch (error) {
      if (!current()) return;
      status.textContent = error.message;
      if (error.code === 'STALE_KNOT' || error.code === 'DRAFT_CONFLICT') reload.hidden = modeFor(config) !== 'update';
    } finally { if (current()) setBusy(false); }
  }
  listen(form, 'submit', submitInput);
  listen(fresh, 'click', () => loadEntry(''));
  listen(refreshChoices, 'click', async () => {
    if (busy || completed) return;
    setBusy(true);
    try {
      const choices = await Promise.all([...controls.values()].filter(item => item.field.type === 'reference').map(async ({field, node}) => ({node, options: await referenceChoices(field)})));
      const selector = targetArea.querySelector('select');
      if (selector) {
        const [records, structure] = await Promise.all([client.get(config.source), client.schema(config.source)]);
        const display = config.display || structure.presentation?.primary || structure.fields?.[0]?.name || 'id';
        choices.push({node: selector, options: select(records, config).map(record => ({value: record.id, label: labelValue(record[display], record.id)})), target: true});
      }
      if (!current()) return;
      for (const {node, options, target} of choices) fillChoices(node, options, node.value, target ? {emptyLabel: 'Choose an entry…', missingLabel: 'unavailable'} : {});
      status.textContent = 'Choices refreshed. Your input is kept.';
    } catch (error) { if (current()) status.textContent = error.message; }
    finally { if (current()) setBusy(false); }
  });
  listen(reload, 'click', () => {
    if (busy) return;
    if (dirty() && globalThis.confirm && !globalThis.confirm('Discard this form’s input and reload the latest entry?')) return;
    return loadEntry(activeId, {refresh: true});
  });
  try {
    validate(config);
    client = preview ? knott : typeof writer === 'function' ? await writer() : writer;
    if (!client?.get || !client?.schema || (!preview && (!client.add || !client.update))) throw new Error('This input form needs a draft writer. Use Knott’s embed loader or pass a writer explicitly.');
    storageReady = client.status?.().storageAvailable === true;
    schema = await client.schema(config.source); validate(config, schema);
    if (!current()) return cleanup;
    showChoicesAction();
    if (modeFor(config) === 'update') {
      const records = select(await client.get(config.source), config);
      if (!current()) return cleanup;
      if (config.targetId) await loadEntry(config.targetId);
      else {
        const label = make('label', 'Entry'); const selector = make('select'); selector.id = `knott-input-${++sequence}`; selector.name = 'knott-entry'; label.htmlFor = selector.id;
        const display = config.display || schema.presentation?.primary || schema.fields?.[0]?.name || 'id';
        fillChoices(selector, records.map(record => ({value: record.id, label: labelValue(record[display], record.id)})), '', {emptyLabel: records.length ? 'Choose an entry…' : 'No matching entries'});
        targetArea.append(label, selector);
        listen(selector, 'change', async () => {
          if (busy) { selector.value = activeId; return; }
          if (dirty() && globalThis.confirm && !globalThis.confirm('Discard this form’s input and open another entry?')) { selector.value = activeId; return; }
          if (!selector.value) { baseline = null; activeId = ''; clearFields(); status.textContent = 'Choose an entry to edit.'; setBusy(false); return; }
          await loadEntry(selector.value);
        });
        status.textContent = records.length ? 'Choose an entry to edit.' : 'No matching entries.';
        setBusy(false);
      }
    } else await loadEntry('');
  } catch (error) { if (current()) { status.textContent = error.message; schema = null; reload.hidden = !client?.get; setBusy(false); } }
  return cleanup;
}
