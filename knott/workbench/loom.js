import { stringify } from '../core/yaml.js';
import { el, button, icon, helpHint } from './dom.js';
import { operators, loadWeaves, validateWeave, mountWeave, generateEmbed } from '../../fabric/weaves/runtime.js';

const copy = value => structuredClone(value);
const serialise = value => JSON.stringify(value);
const types = { randomiser: 'Randomiser', filter: 'Filtered list', counter: 'Counter' };
const emptyOperators = new Set(['empty', 'filled']);
const siteBase = new URL('../../', import.meta.url).pathname;
let controlSequence = 0;

function option(value, label) {
  const node = el('option', label);
  node.value = String(value);
  return node;
}
function field(label, control, hint) {
  const root = el('div', null, 'loom-field');
  const head = el('div', null, 'field-head loom-field-head');
  const labelNode = el('label', label);
  control.id ||= `loom-control-${++controlSequence}`;
  labelNode.htmlFor = control.id;
  head.append(labelNode);
  if (hint) {
    const help = helpHint(hint, `Help: ${label}`);
    const text = help.querySelector('p');
    text.id = `${control.id}-help`;
    control.setAttribute('aria-describedby', text.id);
    head.append(help);
  }
  root.append(head, control);
  return root;
}
function allowedOperators(type) {
  if (['boolean', 'select', 'reference'].includes(type)) return ['eq', 'neq', 'empty', 'filled'];
  if (type === 'list') return ['contains', 'empty', 'filled'];
  if (['number', 'date'].includes(type)) return ['eq', 'neq', 'gt', 'gte', 'lt', 'lte', 'empty', 'filled'];
  return ['eq', 'neq', 'contains', 'empty', 'filled'];
}
function initialRule(field) {
  return { field: field.name, operator: field.type === 'list' ? 'contains' : 'eq', value: field.type === 'boolean' ? true : field.type === 'number' ? 0 : '' };
}
function makeId(name, saved) {
  const stem = name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'weave';
  const ids = new Set(saved.map(item => item.id));
  let id = stem, suffix = 2;
  while (ids.has(id)) id = `${stem}-${suffix++}`;
  return id;
}

/** A full workspace. Keep it mounted while switching views to retain form state. */
export async function mountLoom({ host, knott, notify = () => {}, onDirty = () => {} }) {
  let alive = true, busy = false, refreshing = false, sourceLoading = false, pendingRefresh = false;
  let manifest = { strings: {} }, saved = [], current = null, selected = '', clean = '', baselineRecord = null;
  let schema = { fields: [] }, references = new Map(), filePath = '', sourceError = '', loadError = '';
  let previewTicket = 0, sourceTicket = 0, previewDispose, previewFingerprint = '', embedPath = './';
  let unsubscribe;

  const root = el('div', null, 'loom');
  const toolbar = el('div', null, 'loom-toolbar');
  const selector = el('select');
  selector.id = 'loom-weave'; selector.name = 'weave'; selector.setAttribute('aria-label', 'Weave');
  const selectorLabel = el('label', null, 'context-select loom-selector');
  selectorLabel.htmlFor = selector.id;
  selectorLabel.append(el('span', 'Weave'), selector);
  const create = button('New weave', () => chooseNew(), '', 'plus'); create.id = 'loom-new';
  const saveButton = button('Save', () => save(), 'primary', 'floppy-disk'); saveButton.id = 'loom-save';
  const discard = button('Discard', () => discardChanges(), 'quiet', 'xmark'); discard.id = 'loom-discard';
  const remove = button('Delete', () => removeCurrent(), 'quiet', 'trash'); remove.id = 'loom-delete';
  const dirtyState = el('span', '', 'loom-state'); dirtyState.setAttribute('aria-live', 'polite');
  const loomHelp = helpHint('Choose or create a weave. Save keeps a draft; Publish applies it to the website. A placed embed follows its saved weave. Switching workspaces keeps your unfinished form.', 'Help: Loom');
  toolbar.append(selectorLabel, create, saveButton, discard, dirtyState, el('span', null, 'grow'), remove, loomHelp);

  const columns = el('div', null, 'loom-columns');
  const configPane = el('section', null, 'loom-config'); configPane.setAttribute('aria-label', 'Weave configuration');
  const testPane = el('section', null, 'loom-test'); testPane.setAttribute('aria-label', 'Weave preview');
  const previewHead = el('div', null, 'field-head loom-preview-head');
  const previewTitle = el('h2', 'Preview');
  const previewHelp = helpHint('This is the website component using your current data and configuration. Trying it does not record a play or change any data. Page links open in a new tab and need a published or locally built site.', 'Help: Preview');
  previewHead.append(previewTitle, previewHelp);
  const preview = el('div', null, 'loom-preview'); preview.id = 'loom-preview';
  const embedActions = el('div', null, 'loom-embed-actions');
  const copyButton = button('Copy embed', () => copyEmbed(), '', 'copy'); copyButton.id = 'loom-copy';
  const codeButton = button('View code', () => toggleCode(), 'quiet', 'code'); codeButton.id = 'loom-code-toggle';
  codeButton.setAttribute('aria-expanded', 'false'); codeButton.setAttribute('aria-controls', 'loom-code');
  const embedHint = el('span', '', 'loom-embed-hint'); embedHint.setAttribute('role', 'status');
  embedActions.append(copyButton, codeButton, embedHint);
  const codePanel = el('section', null, 'loom-code'); codePanel.id = 'loom-code'; codePanel.hidden = true;
  const pathInput = el('input'); pathInput.name = 'embedPath'; pathInput.value = embedPath; pathInput.spellcheck = false;
  pathInput.addEventListener('input', () => { embedPath = pathInput.value; updateEmbed(); });
  const source = el('textarea'); source.readOnly = true; source.rows = 11; source.setAttribute('aria-label', 'Embed code'); source.spellcheck = false;
  codePanel.append(field('Path to site root', pathInput, 'Set this relative to the source HTML file where you paste the embed. Use ./ for root index.html or ../../../ for fabric/themes/index/index.html. Publishing adjusts the paths for generated pages.'), source);
  testPane.append(previewHead, preview, embedActions, codePanel);
  columns.append(configPane, testPane);
  root.append(toolbar, columns);
  host.replaceChildren(root);

  const dirty = () => current !== null && serialise(current) !== clean;
  const normalFields = () => [{ name: 'id', label: 'ID', type: 'text' }, ...(schema.fields || []).filter(item => item.name !== 'id')];
  const defaultConfig = () => ({ name: '', type: 'randomiser', source: Object.keys(manifest.strings)[0] || '', filters: [], buttonLabel: 'Pick a knot' });

  function problem() {
    if (loadError || sourceError) return loadError || sourceError;
    if (!current?.source) return 'Create a String in Workbench before making a weave.';
    if (!Object.hasOwn(manifest.strings, current.source)) return 'Choose an existing String for this weave.';
    if (!current.name?.trim()) return 'Give this weave a name.';
    try { validateWeave(current, schema); return ''; }
    catch (error) { return error.message; }
  }
  function updateOptions() {
    selector.replaceChildren();
    if (!selected) selector.append(option('', current?.name?.trim() || 'New weave'));
    for (const item of saved) selector.append(option(item.id, item.name || item.id));
    if (selected && !saved.some(item => item.id === selected)) selector.append(option(selected, `${current.name || selected} — missing`));
    selector.value = selected;
  }
  function updateControls() {
    if (!alive) return;
    root.setAttribute('aria-busy', String(busy || refreshing || sourceLoading));
    saveButton.disabled = busy || refreshing || sourceLoading || !!problem() || (!!selected && !dirty());
    create.disabled = busy || refreshing || sourceLoading || !!loadError;
    selector.disabled = busy || refreshing || sourceLoading || !!loadError;
    remove.disabled = busy || refreshing || sourceLoading || !selected || !!loadError;
    discard.hidden = !dirty(); discard.disabled = busy || refreshing || sourceLoading;
    dirtyState.textContent = busy ? 'Saving…' : dirty() ? 'Unsaved' : selected ? 'Saved' : '';
    configPane.querySelectorAll('input,select,button').forEach(node => { node.disabled = busy || refreshing || sourceLoading || node.dataset.unavailable === 'true'; });
    updateEmbed();
    onDirty();
  }
  function updateEmbed() {
    const blocked = !selected ? 'Save this weave to create its embed.' : dirty() ? 'Save changes before copying the embed.' : problem();
    let text = '';
    try { if (!blocked) text = generateEmbed(selected, { basePath: embedPath }); }
    catch (error) { embedHint.textContent = error.message; source.value = ''; copyButton.disabled = true; return; }
    source.value = text;
    copyButton.disabled = busy || refreshing || sourceLoading || !!blocked;
    embedHint.textContent = blocked || '';
  }
  function toggleCode() {
    codePanel.hidden = !codePanel.hidden;
    codeButton.setAttribute('aria-expanded', String(!codePanel.hidden));
    codeButton.replaceChildren(icon('code'), el('span', codePanel.hidden ? 'View code' : 'Hide code'));
    if (!codePanel.hidden) updateEmbed();
  }
  async function copyEmbed() {
    updateEmbed();
    if (copyButton.disabled || !source.value) return;
    try { await globalThis.navigator.clipboard.writeText(source.value); notify('Embed copied.', 'success'); }
    catch {
      if (codePanel.hidden) toggleCode();
      source.focus(); source.select?.();
      notify('Select and copy the code shown below.');
    }
  }
  async function updatePreview() {
    const fingerprint = serialise({ current, schema, loadError, sourceError, routes: manifest.strings });
    if (fingerprint === previewFingerprint) return;
    previewFingerprint = fingerprint;
    const ticket = ++previewTicket;
    previewDispose?.(); previewDispose = undefined;
    const message = problem();
    if (message) { preview.replaceChildren(el('p', message, 'loom-preview-message')); return; }
    const surface = el('section', null, 'knott-weave');
    preview.replaceChildren(surface);
    try {
      const dispose = await mountWeave(surface, { knott, config: copy(current), basePath: siteBase, linkTarget: '_blank' });
      if (!alive || ticket !== previewTicket) dispose();
      else previewDispose = dispose;
    } catch (error) {
      if (alive && ticket === previewTicket) preview.replaceChildren(el('p', error.message, 'loom-preview-message'));
    }
  }
  async function changed() { updateControls(); await updatePreview(); }
  function textControl(name, value, action) {
    const input = el('input'); input.type = 'text'; input.name = name; input.value = value ?? '';
    input.addEventListener('input', async () => { action(input.value); await changed(); });
    return input;
  }
  function renderConfig() {
    configPane.replaceChildren();
    if (!current) return;
    const typeSelect = el('select'); typeSelect.name = 'type';
    Object.entries(types).forEach(([value, label]) => typeSelect.append(option(value, label)));
    typeSelect.value = current.type;
    typeSelect.addEventListener('change', async () => {
      const next = typeSelect.value;
      if (!alive || busy || refreshing || sourceLoading || !Object.hasOwn(types, next)) { typeSelect.value = current.type; return; }
      if (next === current.type) return;
      current.type = next;
      // Retain the actual condition inputs, including incomplete native number input.
      renderButtonText(); await changed();
    });
    configPane.append(field('Type', typeSelect, 'Randomiser picks one matching record. Filtered list shows every match. Counter shows how many records match. Changing type keeps this weave’s source and conditions.'));
    const name = textControl('name', current.name, value => { current.name = value; }); name.placeholder = 'Weave name';
    configPane.append(field('Name', name, 'The name shown above this weave. Renaming keeps its saved ID, so placed embeds continue to work.'));
    const sourceSelect = el('select'); sourceSelect.name = 'source';
    if (!Object.keys(manifest.strings).length) sourceSelect.append(option('', 'No Strings available'));
    else if (!Object.hasOwn(manifest.strings, current.source)) sourceSelect.append(option(current.source || '', 'Choose a String'));
    for (const [id, definition] of Object.entries(manifest.strings)) sourceSelect.append(option(id, definition.label || id));
    sourceSelect.value = current.source;
    sourceSelect.addEventListener('change', async () => {
      const next = sourceSelect.value;
      if (next === current.source) return;
      if ((current.filters?.length || current.selectedIds?.length) && !globalThis.confirm('Changing the String clears this weave’s conditions and selected records. Continue?')) { sourceSelect.value = current.source; return; }
      current.source = next; current.filters = []; delete current.selectedIds; delete current.display;
      await readSchema(); renderConfig(); await changed();
    });
    configPane.append(field('String', sourceSelect, 'The collection this weave reads. Conditions use fields from this String.'));
    const buttonSlot = el('div');
    function renderButtonText() {
      buttonSlot.hidden = current.type !== 'randomiser';
      buttonSlot.replaceChildren();
      if (!buttonSlot.hidden) buttonSlot.append(field('Button text', textControl('buttonLabel', current.buttonLabel || '', value => { current.buttonLabel = value; }), 'The action shown on the website. Leave blank to use “Pick a knot”.'));
    }
    renderButtonText(); configPane.append(buttonSlot);
    const conditions = el('section', null, 'loom-conditions');
    const conditionsHead = el('div', null, 'field-head loom-section-head');
    conditionsHead.append(el('h3', 'Conditions'), helpHint('Every condition must match. Without conditions, every record in the String is eligible. Numbers, dates and Yes/No values retain their types.', 'Help: Conditions'));
    const rules = el('div', null, 'loom-rules');
    conditions.append(conditionsHead, rules);
    const add = button('Add condition', async () => {
      const first = schema.fields?.[0] || normalFields()[0];
      current.filters ??= []; current.filters.push(initialRule(first));
      renderRules(); await changed(); [...rules.querySelectorAll('select')].at(-2)?.focus();
    }, 'quiet', 'plus');
    add.dataset.unavailable = String(!current.source || !!sourceError);
    conditions.append(add); configPane.append(conditions);
    function renderRules() {
      rules.replaceChildren();
      if (!current.filters?.length) rules.append(el('p', 'All records', 'loom-muted'));
      (current.filters || []).forEach((rule, index) => {
        const row = el('div', null, 'loom-rule');
        const fieldSelect = el('select'); fieldSelect.name = `rule-${index}-field`;
        const choices = normalFields();
        if (!choices.some(item => item.name === rule.field)) fieldSelect.append(option(rule.field, `${rule.field} — missing`));
        choices.forEach(item => fieldSelect.append(option(item.name, item.label || item.name)));
        fieldSelect.value = rule.field;
        const definition = choices.find(item => item.name === rule.field);
        fieldSelect.addEventListener('change', async () => {
          current.filters[index] = initialRule(choices.find(item => item.name === fieldSelect.value));
          renderRules(); await changed(); [...rules.querySelectorAll('select')].find(node => node.name === `rule-${index}-field`)?.focus();
        });
        const comparison = el('select'); comparison.name = `rule-${index}-operator`;
        const allowed = allowedOperators(definition?.type);
        if (!allowed.includes(rule.operator)) comparison.append(option(rule.operator, `${rule.operator} — unavailable`));
        allowed.forEach(key => comparison.append(option(key, operators[key])));
        comparison.value = rule.operator;
        comparison.addEventListener('change', async () => {
          rule.operator = comparison.value;
          if (emptyOperators.has(rule.operator)) delete rule.value;
          else if (!Object.hasOwn(rule, 'value')) rule.value = initialRule(definition || { name: rule.field }).value;
          renderRules(); await changed(); [...rules.querySelectorAll('select')].find(node => node.name === `rule-${index}-operator`)?.focus();
        });
        row.append(field('Field', fieldSelect), field('Comparison', comparison));
        if (!emptyOperators.has(rule.operator)) {
          let value;
          if (definition?.type === 'boolean') {
            value = el('select'); value.append(option(true, 'Yes'), option(false, 'No')); value.value = String(rule.value);
            value.addEventListener('change', async () => { rule.value = value.value === 'true'; await changed(); });
          } else if (definition?.type === 'select' || (definition?.type === 'reference' && references.has(definition.name))) {
            value = el('select'); value.append(option('', 'Choose…'));
            const options = definition.type === 'reference' ? references.get(definition.name) : (definition.options || []).map(item => typeof item === 'object' ? item : { value: item, label: item });
            if (rule.value && !options.some(item => String(item.value) === String(rule.value))) value.append(option(rule.value, `${rule.value} — missing`));
            options.forEach(item => value.append(option(item.value, String(item.label)))); value.value = rule.value ?? '';
            value.addEventListener('change', async () => { rule.value = value.value; await changed(); });
          } else {
            value = el('input'); value.type = definition?.type === 'number' ? 'number' : definition?.type === 'date' ? 'date' : 'text';
            if (definition?.type === 'number') value.step = 'any';
            value.value = rule.value ?? '';
            value.addEventListener('input', async () => { rule.value = definition?.type === 'number' ? value.value === '' ? null : Number(value.value) : value.value; await changed(); });
          }
          value.name = `rule-${index}-value`;
          row.append(field('Value', value));
        }
        const removeRule = button('Remove condition', async () => { current.filters.splice(index, 1); renderRules(); await changed(); add.focus(); }, 'quiet loom-remove-condition', 'xmark');
        row.append(removeRule); rules.append(row);
      });
    }
    renderRules();
    if (current.selectedIds?.length) {
      const selection = el('div', null, 'loom-legacy-selection');
      selection.append(el('p', `${current.selectedIds.length} selected records`, 'loom-muted'), helpHint('This saved weave also limits results to a list of record IDs. Its selection is retained until you clear it.', 'Help: Selected records'), button('Clear selection', async () => { delete current.selectedIds; renderConfig(); await changed(); }, 'quiet', 'xmark'));
      configPane.append(selection);
    }
    const primary = schema.presentation?.primary || schema.fields?.[0]?.name || 'id';
    if (current.display && current.display !== primary) {
      const label = normalFields().find(item => item.name === current.display)?.label || current.display;
      const display = el('div', null, 'loom-legacy-selection');
      display.append(el('p', `Result label: ${label}`, 'loom-muted'), button('Use primary field', async () => { delete current.display; renderConfig(); await changed(); }, 'quiet', 'eye'));
      configPane.append(display);
    }
  }
  async function readSchema() {
    const ticket = ++sourceTicket;
    sourceLoading = true; updateControls();
    sourceError = ''; references = new Map();
    try {
      if (!current?.source || !Object.hasOwn(manifest.strings, current.source)) { schema = { fields: [] }; return; }
      const next = await knott.schema(current.source);
      if (!alive || ticket !== sourceTicket) return;
      schema = next;
      const links = (schema.fields || []).filter(item => item.type === 'reference' && item.string);
      const results = await Promise.allSettled(links.map(async field => {
        const [records, structure] = await Promise.all([knott.get(field.string), knott.schema(field.string)]);
        return records.map(item => ({ value: item.id, label: item[field.display || structure.presentation?.primary || 'title'] ?? item.id }));
      }));
      if (!alive || ticket !== sourceTicket) return;
      results.forEach((result, index) => { if (result.status === 'fulfilled') references.set(links[index].name, result.value); });
    } catch (error) { if (alive && ticket === sourceTicket) { schema = { fields: [] }; sourceError = error.message; } }
    finally { if (alive && ticket === sourceTicket) { sourceLoading = false; updateControls(); } }
  }
  function canLeave() { return !dirty() || globalThis.confirm('Discard unsaved changes to this weave?'); }
  async function setCurrent(value) {
    current = copy(value || defaultConfig()); selected = value?.id || '';
    baselineRecord = value ? serialise(value) : null;
    clean = serialise(current); updateOptions();
    await readSchema(); if (!alive) return;
    renderConfig(); updateControls(); await updatePreview();
  }
  async function chooseNew() {
    if (busy || refreshing || sourceLoading || !canLeave()) return;
    await setCurrent(null); configPane.querySelector('input')?.focus();
  }
  selector.addEventListener('change', async () => {
    if (busy || refreshing || sourceLoading || !canLeave()) { selector.value = selected; return; }
    await setCurrent(saved.find(item => item.id === selector.value) || null);
  });
  async function discardChanges() {
    if (busy || refreshing || sourceLoading || !canLeave()) return;
    try {
      manifest = await knott.config(); filePath = manifest.weaves || 'fabric/weaves/saved.yaml';
      saved = await loadWeaves(knott);
      await setCurrent(saved.find(item => item.id === selected) || null);
    } catch (error) { notify(error.message, 'error'); }
  }
  async function latestForWrite() {
    const nextManifest = await knott.config();
    const path = nextManifest.weaves || 'fabric/weaves/saved.yaml';
    if (path !== filePath) throw new Error('The weave file location changed. Discard this form and reopen the weave before saving.');
    const latest = await loadWeaves(knott);
    const previous = latest.find(item => item.id === selected);
    if (selected && serialise(previous) !== baselineRecord) throw new Error('This weave changed elsewhere. Your form is still here. Discard it to load the saved version before editing again.');
    return { path, latest };
  }
  async function finishWrite() {
    busy = false; updateControls();
    if (pendingRefresh) { pendingRefresh = false; await refresh(); }
  }
  async function save() {
    if (busy || refreshing || sourceLoading || !current) return false;
    const message = problem();
    if (message) { notify(message, 'error'); return false; }
    if (selected && !dirty()) return true;
    busy = true; updateControls();
    try {
      const { path, latest } = await latestForWrite();
      const snapshot = copy(current); snapshot.name = snapshot.name.trim();
      if (!snapshot.id) snapshot.id = makeId(snapshot.name, latest);
      validateWeave(snapshot, schema);
      const index = latest.findIndex(item => item.id === snapshot.id);
      if (index >= 0) latest[index] = snapshot; else latest.push(snapshot);
      await knott.stageFile(path, stringify(latest));
      if (!alive) return false;
      saved = latest; current.id = snapshot.id; current.name = snapshot.name; selected = snapshot.id;
      baselineRecord = serialise(snapshot); clean = serialise(current); updateOptions();
      const name = [...configPane.querySelectorAll('input')].find(item => item.name === 'name'); if (name) name.value = current.name;
      notify(knott.status?.().storageAvailable === false ? 'Weave kept for this visit. Export drafts or publish before closing.' : 'Weave draft saved.', 'success');
      return true;
    } catch (error) { if (alive) notify(error.message, 'error'); return false; }
    finally { if (alive) await finishWrite(); }
  }
  async function removeCurrent() {
    if (busy || refreshing || sourceLoading || !selected || !globalThis.confirm(`Delete “${current.name || selected}”? Placed embeds will no longer have this configuration after publishing. Unsaved changes to this weave will also be discarded.`)) return;
    busy = true; updateControls();
    try {
      const { path, latest } = await latestForWrite();
      const next = latest.filter(item => item.id !== selected);
      await knott.stageFile(path, stringify(next));
      if (!alive) return;
      saved = next; await setCurrent(saved[0] || null);
      notify('Weave removal saved as a draft.', 'success');
    } catch (error) { if (alive) notify(error.message, 'error'); }
    finally { if (alive) await finishWrite(); }
  }
  async function refresh() {
    if (!alive) return;
    if (busy || refreshing) { pendingRefresh = true; return; }
    refreshing = true; updateControls();
    try {
      const nextManifest = await knott.config();
      const latest = await loadWeaves(knott);
      if (!alive) return;
      const stringsChanged = serialise(manifest.strings) !== serialise(nextManifest.strings);
      manifest = nextManifest; saved = latest; loadError = '';
      if (!current) {
        filePath = manifest.weaves || 'fabric/weaves/saved.yaml';
        await setCurrent(saved[0] || null);
      } else if (!dirty()) {
        filePath = manifest.weaves || 'fabric/weaves/saved.yaml';
        const item = selected ? saved.find(item => item.id === selected) : null;
        if ((selected && (!item || serialise(item) !== baselineRecord))) await setCurrent(item || saved[0] || null);
        else {
          const before = serialise(schema), previousReferences = serialise([...references]), previousSource = sourceError;
          await readSchema();
          if (stringsChanged || serialise(schema) !== before || previousReferences !== serialise([...references]) || previousSource !== sourceError) renderConfig();
          updateOptions(); await updatePreview();
        }
      } else {
        const before = serialise(schema), previousReferences = serialise([...references]);
        await readSchema();
        if (stringsChanged || serialise(schema) !== before || previousReferences !== serialise([...references])) renderConfig();
        updateOptions(); await updatePreview();
      }
    } catch (error) {
      if (!alive) return;
      loadError = error.message;
      if (!current) { current = defaultConfig(); clean = serialise(current); renderConfig(); }
      await updatePreview();
    } finally {
      if (alive) { refreshing = false; updateControls(); }
    }
    if (pendingRefresh && alive && !busy) { pendingRefresh = false; await refresh(); }
  }

  await refresh();
  unsubscribe = knott.subscribe?.('*', () => { void refresh(); });
  return {
    refresh,
    save,
    isDirty: () => busy || dirty(),
    focus() { selector.focus(); },
    destroy() {
      alive = false; previewTicket++; sourceTicket++;
      unsubscribe?.(); previewDispose?.(); host.replaceChildren();
    }
  };
}
