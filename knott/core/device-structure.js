import {validateCompleteDeviceSnapshot} from './device-record-adapter.js?v=1.5.0-alpha.4';
import {assertSchema,validKey} from './validation.js?v=1.5.0-alpha.2';
import {sameData} from './layout.js';
import {validateData} from './yaml.js';
import {referenceSpecs} from './structured-list.js';
import {validateConditions} from './conditions.js?v=04.14.1';
import {chainPath} from './chains.js?v=1.5.0-alpha.4';

// Structural transactions use the existing format-1 device database and CAS
// revision. No additional store, record writer, or automatic migration. The
// stable record adapter is deliberately left untouched during this checkpoint.
const copy=structuredClone;
const fail=(message,code='DEVICE_STRUCTURE')=>Object.assign(new Error(message),{code});
export async function withDeviceState({projectKey,indexedDB=globalThis.indexedDB,includeDefinitions=false},mode,operation){
  if(typeof projectKey!=='string'||!projectKey.trim()||projectKey.length>512||!indexedDB?.open)throw fail('An explicit device project and IndexedDB are required.');
  const db=await new Promise((resolve,reject)=>{let blocked=false;const req=indexedDB.open(`knott:device:v1:${projectKey}`,1);
    req.onupgradeneeded=()=>{if(blocked){req.transaction.abort();return;}req.result.createObjectStore('state');};
    req.onblocked=()=>{blocked=true;reject(fail('Device database is blocked. Close other connections and retry.','DEVICE_STORAGE'));};
    req.onerror=()=>reject(req.error||fail('Could not open device storage.','DEVICE_STORAGE'));
    req.onsuccess=()=>{if(blocked)req.result.close();else resolve(req.result);};});
  db.onversionchange=()=>db.close();
  try{return await new Promise((resolve,reject)=>{let tx,result,error;
    try{tx=db.transaction('state',mode);const store=tx.objectStore('state'),req=store.get('project');
      tx.oncomplete=()=>resolve(result);tx.onabort=()=>reject(error||tx.error||fail('Structure transaction aborted. Nothing was saved.','DEVICE_STORAGE'));
      const run=files=>{try{result=operation(req.result,store,files);}catch(e){error=e;tx.abort();}};
      req.onsuccess=()=>{if(!includeDefinitions){run();return;}const defs=store.get('definitions');defs.onsuccess=()=>run(defs.result);};
    }catch(e){reject(e);}});}finally{db.close();}
}
function localSnapshot(raw,projectKey){
  if(!raw||raw.projectKey!==projectKey)throw fail('Device project is missing or does not match.');
  if(raw._sync!=null)throw fail('This project has a synchronisation receipt. Structural changes to paired projects are not supported yet.','DEVICE_PAIRED');
  const {_sync,...snapshot}=raw;return snapshot;
}
/** Read persisted definitions explicitly. Absence is not a replacement request. */
export async function readLocalDeviceStructure(options){
  const raw=await withDeviceState(options,'readonly',s=>s);
  if(raw===undefined)return null;
  const snapshot=localSnapshot(raw,options.projectKey);await validateCompleteDeviceSnapshot(snapshot);
  return {config:copy(snapshot.config),schemas:copy(snapshot.schemas)};
}
function ensureNewFields(old,next,rows){
  assertSchema(next);const {fields:before,...oldMeta}=old,{fields:after,...newMeta}=next;
  if(!sameData(oldMeta,newMeta)||after.length<=before.length||!before.every((f,i)=>sameData(f,after[i])))throw fail('Only appended Fields are supported. Existing Fields, order and presentation must remain unchanged.');
  for(const f of after.slice(before.length)){
    if(rows.length&&f.required)throw fail('New Fields in a populated String must be optional. Existing Knots are not backfilled.');
    if(rows.some(row=>Object.hasOwn(row,f.name)))throw fail(`Stored property already exists: ${f.name}. Review it before assigning a Field.`);
  }
  return after.slice(before.length).map(f=>f.name);
}
export function checkPaths(config){const paths=new Set([config.weaves||'fabric/weaves/saved.yaml',chainPath,'knott.yaml']);for(const d of Object.values(config.strings))for(const p of [d.schema,d.data]){if(typeof p!=='string'||paths.has(p))throw fail('String definition paths must be distinct.');paths.add(p);}}
export async function validateReferences(snapshot){for(const schema of Object.values(snapshot.schemas))for(const {field} of referenceSpecs(schema)){const target=snapshot.schemas[field.string];if(!target)throw fail(`Unknown reference String: ${field.string}.`);validateConditions(field.filters||[],target);if(field.display&&field.display!=='id'&&!target.fields.some(f=>f.name===field.display))throw fail(`Unknown reference display Field: ${field.display}.`);}}
/** Review against the opened record client; only an opaque issued review may
 * be applied. Any record, definition or receipt change invalidates review. */
export function createDeviceStructureAccess({projectKey,indexedDB,client}={}){
  if(client?.kind!=='device'||typeof client.exportSnapshot!=='function')throw fail('An opened device record client is required.');
  const options={projectKey,indexedDB},reviews=new WeakMap();
  async function review(change){
    validateData(change);change=copy(change);const base=await client.exportSnapshot();
    if(base.projectKey!==projectKey)throw fail('Device project identity differs.');
    const raw=await withDeviceState(options,'readonly',s=>s),current=localSnapshot(raw,projectKey);
    if(!sameData(base,current))throw fail('Project changed during review. Reopen and retry.','DEVICE_CONFLICT');
    await validateCompleteDeviceSnapshot(base);const next=copy(base);let summary;
    if(change.kind==='add-string'){
      const {id,label,fields}=change;
      if(!validKey(id)||typeof label!=='string'||!label.trim()||!Array.isArray(fields)||!fields.length)throw fail('Supply a valid String key, label and Fields.');
      if(Object.hasOwn(next.config.strings,id))throw fail(`String already exists: ${id}.`);
      next.config.strings[id]={label:label.trim(),schema:`data/schemas/${id}.yaml`,data:`data/strings/${id}.yaml`};
      next.schemas[id]={presentation:{primary:fields.find(f=>f.type!=='relation')?.name||'id',secondary:[]},fields:copy(fields)};
      next.records[id]=[];summary={kind:change.kind,string:id,fields:fields.map(f=>f.name),retained:Object.values(base.records).reduce((n,r)=>n+r.length,0)};
    }else if(change.kind==='append-fields'){
      const {string,schema,expected}=change;if(!Object.hasOwn(base.schemas,string)||!sameData(base.schemas[string],expected))throw fail('String structure changed. Reopen before reviewing.','DEVICE_CONFLICT');
      const fields=ensureNewFields(base.schemas[string],schema,base.records[string]);next.schemas[string]=copy(schema);summary={kind:change.kind,string,fields,retained:Object.values(base.records).reduce((n,r)=>n+r.length,0)};
    }else throw fail('Only additive String and Field changes are supported.');
    if(base.revision===Number.MAX_SAFE_INTEGER)throw fail('Device revision limit reached.');
    next.revision=base.revision+1;checkPaths(next.config);await validateCompleteDeviceSnapshot(next);await validateReferences(next);
    const plan=Object.freeze({...summary,fields:Object.freeze([...summary.fields]),revision:base.revision});reviews.set(plan,{raw,next});return plan;
  }
  async function apply(plan){
    const entry=reviews.get(plan);if(!entry)throw fail('Review this structure change before applying.');
    await withDeviceState(options,'readwrite',(raw,store)=>{localSnapshot(raw,projectKey);if(!sameData(raw,entry.raw))throw fail('Project changed after review. Nothing was saved. Reopen and review again.','DEVICE_CONFLICT');store.put(Object.hasOwn(raw,'_sync')?{...entry.next,_sync:raw._sync}:entry.next,'project');});
    reviews.delete(plan);return {revision:entry.next.revision,reopen:true};
  }
  return Object.freeze({review,apply});
}
