/** Small data operations shared by the Loom and ordinary HTML pages. */
const own = (object, key) => Object.hasOwn(object, key) ? object[key] : undefined;
const empty = value => value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0);
const folded = value => String(value).toLocaleLowerCase();

export const operators = Object.freeze({
  eq: 'is', neq: 'is not', gt: 'is greater than', gte: 'is at least',
  lt: 'is less than', lte: 'is at most', contains: 'contains', empty: 'is empty', filled: 'has a value'
});

export function filterKnots(knots, filters = []) {
  if (!Array.isArray(knots) || !Array.isArray(filters)) throw new TypeError('Knots and conditions must be lists.');
  for (const rule of filters) {
    if (!rule || typeof rule.field !== 'string' || !Object.hasOwn(operators, rule.operator)) throw new Error('A filter condition is incomplete.');
  }
  return knots.filter(knot => filters.every(rule => {
    const value = own(knot, rule.field), target = rule.value;
    switch (rule.operator) {
      case 'eq': return value === target;
      case 'neq': return value !== target;
      case 'empty': return empty(value);
      case 'filled': return !empty(value);
      case 'contains': return Array.isArray(value)
        ? value.some(item => folded(item) === folded(target))
        : typeof value === 'string' && folded(value).includes(folded(target ?? ''));
      case 'gt': return !empty(value) && value > target;
      case 'gte': return !empty(value) && value >= target;
      case 'lt': return !empty(value) && value < target;
      case 'lte': return !empty(value) && value <= target;
      default: return false;
    }
  }));
}

export function select(knots, config = {}) {
  const chosen = new Set(config.selectedIds ?? []);
  return filterKnots(chosen.size ? knots.filter(knot => chosen.has(knot.id)) : knots, config.filters ?? []);
}

export function randomPick(knots, {random = Math.random, weight = () => 1} = {}) {
  if (!knots.length) return null;
  const weights = knots.map(knot => Number(weight(knot)));
  if (weights.some(value => !Number.isFinite(value) || value < 0)) throw new RangeError('Weights must be finite, non-negative numbers.');
  const total = weights.reduce((sum, value) => sum + value, 0);
  if (!total) return null;
  if (!Number.isFinite(total)) throw new RangeError('The total weight is too large.');
  const value = random();
  if (!Number.isFinite(value) || value < 0 || value >= 1) throw new RangeError('Random source must return a number from 0 up to, but not including, 1.');
  let position = value * total;
  for (let index = 0; index < knots.length; index++) {
    position -= weights[index];
    if (position < 0) return knots[index];
  }
  return knots.findLast((_, index) => weights[index] > 0) ?? null;
}

export const counter = knots => knots.length;
export function runWeave(config, knots, options = {}) {
  const matches = select(knots, config);
  let result;
  if (config.type === 'randomiser') result = randomPick(matches, options);
  else if (config.type === 'counter') result = counter(matches);
  else if (config.type === 'filter') result = matches;
  else throw new Error(`Unknown weave type: ${config.type}`);
  return {inputCount: knots.length, matchingCount: matches.length, matches, result};
}

function textValue(value) {
  if (value === null || value === undefined || value === '') return 'Untitled knot';
  return Array.isArray(value) ? value.join(', ') : typeof value === 'object' ? JSON.stringify(value) : String(value);
}
function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
}

/** Mount a read-only weave. Returns an unsubscribe/cleanup function. */
export async function mountWeave(root, {knott, config, onResult = () => {}}) {
  let alive = true, ticket = 0;
  const title = element('h3', config.name || 'Untitled weave', 'knott-weave-title');
  const output = element('div', undefined, 'knott-weave-output');
  output.setAttribute('aria-live', 'polite');
  const status = element('p', 'Loading knots…', 'knott-weave-status');
  const action = element('button', config.buttonLabel || 'Pick a knot', 'knott-weave-action');
  action.type = 'button';
  action.disabled = true;
  root.replaceChildren(title, output, status);
  if (config.type === 'randomiser') root.append(action);

  async function render(pick = false) {
    const current = ++ticket;
    action.disabled = true;
    try {
      const knots = await knott.get(config.source);
      if (!alive || current !== ticket) return;
      const matches = select(knots, config);
      output.replaceChildren();
      const result = config.type === 'randomiser' && !pick
        ? {inputCount: knots.length, matchingCount: matches.length, matches, result: null}
        : runWeave(config, knots);
      status.textContent = `${matches.length} matching ${matches.length === 1 ? 'knot' : 'knots'} of ${knots.length}`;
      if (config.type === 'randomiser') {
        output.append(element('p', matches.length ? (result.result ? textValue(own(result.result, config.display)) : 'Ready when you are.') : 'No matching knots.', 'knott-weave-selection'));
      } else if (config.type === 'counter') {
        output.append(element('p', String(result.result), 'knott-weave-count'));
      } else if (config.type === 'filter') {
        if (!matches.length) output.append(element('p', 'No matching knots.'));
        else {
          const list = element('ul', undefined, 'knott-weave-list');
          for (const knot of matches) list.append(element('li', textValue(own(knot, config.display))));
          output.append(list);
        }
      }
      action.disabled = !matches.length;
      onResult(result);
    } catch (error) {
      if (!alive || current !== ticket) return;
      output.replaceChildren(element('p', 'Unable to load this weave.'));
      status.textContent = error.message;
      action.disabled = true;
    }
  }
  action.addEventListener('click', () => render(true));
  const unsubscribe = knott.subscribe?.(config.source, () => render(false));
  await render(false);
  return () => {alive = false; ticket++; unsubscribe?.(); root.replaceChildren();};
}

/** Every wrapper is mounted once, so several copied snippets can share a page. */
export async function mountWeaves(scope = document, {knott}) {
  const disposers = [];
  const roots = [...scope.querySelectorAll('[data-knott-weave]:not([data-knott-mounted])')];
  roots.forEach(root => {root.dataset.knottMounted = 'true';});
  for (const root of roots) {
    try {
      const source = root.querySelector('script[data-knott-config]');
      if (!source) throw new Error('This weave is missing its configuration.');
      const config = JSON.parse(source.textContent);
      disposers.push(await mountWeave(root, {knott, config}));
    } catch (error) {root.replaceChildren(element('p', error.message));}
  }
  return () => disposers.forEach(dispose => dispose());
}

// JSON is inert inside its HTML script; < is escaped to prevent a closing tag.
const codeJSON = value => JSON.stringify(value, null, 2).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');
export function generateSnippet(config, {basePath = './'} = {}) {
  if (typeof basePath !== 'string') throw new Error('Use a relative path to your Knott folder, such as ./ or ../.');
  let path = basePath.trim();
  if (!path || path.startsWith('/') || /[\\\x00-\x1f?#]/.test(path) || /^[a-z][a-z0-9+.-]*:/i.test(path)) throw new Error('Use a relative path to your Knott folder, such as ./ or ../.');
  if (path === '.' || path === '..') path += '/';
  if (!path.startsWith('./') && !path.startsWith('../')) path = `./${path}`;
  const prefix = path.endsWith('/') ? path : `${path}/`;
  const core = codeJSON(`${prefix}knott/core/knott.js`);
  const runtime = codeJSON(`${prefix}fabric/weaves/runtime.js`);
  return `<!-- Paste into an HTML page served beside Knott, or adjust the import paths. -->\n<section class="knott-weave" data-knott-weave>\n  <script type="application/json" data-knott-config>\n${codeJSON(config)}\n  </script>\n</section>\n<script type="module">\n  import { knott } from ${core};\n  import { mountWeaves } from ${runtime};\n\n  // Each copied section is mounted once. Style .knott-weave in your own CSS.\n  await mountWeaves(document, { knott });\n</script>`;
}
