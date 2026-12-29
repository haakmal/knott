// Authored destinations are independent of source data and existing routes.
import { stringPath, knotSlug, isEntryOnly, normalizeBasePath } from './routes.js';
import { isObject, validKey } from './validation.js';
const reserved = new Set(['knott','data','fabric','docs','dist']);
const segment = /^[a-z0-9][a-z0-9_-]*$/;
export const pageLayouts = Object.freeze(['list','table','editorial']);
export function authoredPages(config) {
  const pages = config.fabric?.pages ?? [];
  if (!Array.isArray(pages)) throw new Error('Fabric pages must be a list.');
  const ids = new Set(), routes = new Set();
  for (const p of pages) {
    if (!isObject(p) || !validKey(p.id) || ids.has(p.id)) throw new Error('Each Page needs a unique lowercase ID.');
    if (typeof p.title !== 'string' || !p.title.trim()) throw new Error('Enter a Page title.');
    if (typeof p.path !== 'string' || !p.path || p.path.split('/').some(s=>!segment.test(s)) || reserved.has(p.path.split('/')[0])) throw new Error(`Invalid or reserved Page path: ${p.path}. Use lowercase URL segments without surrounding slashes.`);
    if (routes.has(p.path)) throw new Error(`Duplicate publishing path: ${p.path}.`);
    if (!['collection','content'].includes(p.type) || !isObject(p.source) || !Object.hasOwn(config.strings,p.source.string)) throw new Error(`Choose a valid Page source for ${p.title}.`);
    if (p.type==='collection' && !pageLayouts.includes(p.layout ?? 'list')) throw new Error('Choose a supported collection layout.');
    if (p.type==='content' && (typeof p.source.knot!=='string'||!p.source.knot)) throw new Error('Choose a Knot for the Content Page.');
    ids.add(p.id); routes.add(p.path);
  }
  return pages;
}
export function pageHref(page,basePath='/') {return `${normalizeBasePath(basePath)}${page.path}/`;}
export async function assertAuthoredPages(config,getRecords) {
  const pages=authoredPages(config);
  if (!pages.length) return pages;
  const paths=new Set(), records=new Map();
  async function load(name){if(!records.has(name))records.set(name,await getRecords(name));return records.get(name);}
  for(const name of Object.keys(config.strings)) {
    const route=stringPath(config,name);if(route===null)continue;
    paths.add(route);for(const record of await load(name))if(!isEntryOnly(record))paths.add(`${route}/${knotSlug(record)}`);
  }
  for(const p of pages){
    if(paths.has(p.path))throw new Error(`Duplicate publishing path or page slug: ${p.path}.`);
    if(p.type==='content' && !(await load(p.source.string)).some(r=>r.id===p.source.knot))throw new Error(`Page ${p.title} refers to a missing Knot. Change or remove that Page first.`);
    paths.add(p.path);
  }
  return pages;
}
