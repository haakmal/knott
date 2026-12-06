// Optional, small renderer shared by the three example pages.
// The Knott API returns ordinary records; no theme registration is needed.
import { knott } from '../core/knott.js';

export function displayValue(value) {
  if (value === null || value === undefined || value === '') return '—';
  if (Array.isArray(value)) return value.length ? value.join(', ') : '—';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

export async function loadString(store, name) {
  const config = await store.config();
  const strings = config.strings ?? {};
  const key = name || Object.keys(strings)[0];
  if (!key) return { title: config.project?.name || 'Knott', columns: [], rows: [] };
  if (!Object.hasOwn(strings, key)) throw new Error(`String not found: ${key}`);
  const [schema, knots] = await Promise.all([store.schema(key), store.get(key)]);
  const primary = schema.presentation?.primary || schema.fields[0]?.name || 'id';
  const keys = [...new Set([primary, ...(schema.presentation?.secondary ?? [])])];
  const columns = keys.map(key => ({ key, label: schema.fields.find(f => f.name === key)?.label || key }));
  const rows = knots.map(knot => columns.map((column, i) => {
    const value = knot[column.key];
    return i === 0 && (value == null || value === '' || (Array.isArray(value) && !value.length))
      ? displayValue(knot.id) : displayValue(value);
  }));
  return { title: strings[key].label || key, columns, rows };
}

function element(doc, tag, text, className) {
  const node = doc.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

export function renderKnots(doc, model, view) {
  if (view === 'table') {
    const wrap = element(doc, 'div', undefined, 'table-scroll');
    wrap.tabIndex = 0;
    wrap.setAttribute('role', 'region');
    wrap.setAttribute('aria-label', `${model.title} table`);
    const table = element(doc, 'table');
    const head = element(doc, 'thead'), header = element(doc, 'tr');
    for (const column of model.columns) {
      const th = element(doc, 'th', column.label); th.scope = 'col'; header.append(th);
    }
    head.append(header);
    const body = element(doc, 'tbody');
    for (const row of model.rows) {
      const tr = element(doc, 'tr');
      row.forEach((value, i) => {
        const cell = element(doc, i === 0 ? 'th' : 'td', value);
        if (i === 0) cell.scope = 'row';
        tr.append(cell);
      });
      body.append(tr);
    }
    table.append(head, body); wrap.append(table); return wrap;
  }
  const list = element(doc, view === 'editorial' ? 'ol' : 'ul', undefined, 'knot-list');
  for (const row of model.rows) {
    const item = element(doc, 'li');
    if (view === 'editorial') {
      const content = element(doc, 'div');
      content.append(element(doc, 'div', row[0], 'knot-title'));
      const details = element(doc, 'dl', undefined, 'knot-details');
      model.columns.slice(1).forEach((column, i) => {
        const pair = element(doc, 'div');
        pair.append(element(doc, 'dt', column.label), element(doc, 'dd', row[i + 1]));
        details.append(pair);
      });
      if (model.columns.length > 1) content.append(details);
      item.append(content);
    } else item.textContent = row[0];
    list.append(item);
  }
  return list;
}

// Keep loading and error states explicit, and ignore outdated async reads.
export function mountIndex(root, store = knott) {
  const doc = root.ownerDocument, title = root.querySelector('#title');
  const status = root.querySelector('#status'), target = root.querySelector('#knots');
  let revision = 0;
  async function render() {
    const current = ++revision;
    try {
      const model = await loadString(store, root.dataset.string);
      if (current !== revision) return;
      title.textContent = model.title; doc.title = model.title;
      target.replaceChildren();
      if (model.rows.length) target.append(renderKnots(doc, model, root.dataset.view));
      status.textContent = model.rows.length ? '' : 'No records.';
      status.hidden = !!model.rows.length;
    } catch (error) {
      if (current !== revision) return;
      target.replaceChildren(); status.hidden = false;
      status.textContent = `Could not load data: ${error.message}`;
    }
  }
  const unsubscribe = store.subscribe('*', render);
  const ready = render();
  return { ready, dispose() { revision++; unsubscribe(); } };
}

if (typeof document !== 'undefined') {
  const root = document.querySelector('main[data-string][data-view]');
  if (root) mountIndex(root);
}
