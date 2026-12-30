import {assertRecordAdapter} from './record-adapter.js';
import {assertSchema,assertRecords,isObject} from './validation.js?v=04.14.1';
import {validateData} from './yaml.js';
import {fieldDefaults} from './field-values.js?v=04.14.1';
import {referenceSpecs} from './structured-list.js';
import {assertRelationSchemas,resolveRelations} from './relations.js';
import {sameData} from './layout.js';
import {assertAuthoredPages} from './pages.js?v=1.2.0';
import {isEntryOnly,knotSlug,slugify,stringPath} from './routes.js';

const copy = structuredClone;
const storeName = 'state', stateKey = 'project';
const plain = value => isObject(value) && Object.getPrototypeOf(value) === Object.prototype;
const errorWith = (message,code) => Object.assign(new Error(message),{code});
const conflict = () => errorWith('Device records changed during the operation. Reopen and try again.','DEVICE_CONFLICT');

/** Opt-in, bounded project snapshot store. No production callers, file writes,
 * network, automatic imports, fallback storage or schema migration. */
export async function openDeviceRecordAdapter({projectKey,config,schemas,records={},indexedDB=globalThis.indexedDB}={}) {
  if(typeof projectKey!=='string'||!projectKey.trim()||projectKey.length>512)throw new Error('An explicit device project key is required.');
  if(!indexedDB?.open)throw errorWith('IndexedDB is unavailable. Nothing was saved.','DEVICE_STORAGE');
  validateData(config);validateData(schemas);validateData(records);
  if(!plain(config)||!plain(config.strings)||!plain(schemas)||!plain(records))throw new Error('Supply project configuration, schemas and optional initial records.');
  const names=Object.keys(config.strings);
  if(Object.keys(schemas).length!==names.length||names.some(n=>!Object.hasOwn(schemas,n))||Object.keys(records).some(n=>!names.includes(n)))throw new Error('Device schemas and initial records must match the project Strings.');
  const manifest=copy(config),structures=copy(schemas);
  for(const name of names){
    assertSchema(structures[name]);
    for(const {field} of referenceSpecs(structures[name]))if(!names.includes(field.string))throw new Error(`Unknown reference string: ${field.string}.`);
  }
  await assertRelationSchemas(names,n=>structures[n]);
  const seed={format:1,projectKey,revision:0,config:manifest,schemas:structures,records:Object.fromEntries(names.map(n=>[n,copy(Object.hasOwn(records,n)?records[n]:[])]))};
  function known(name){if(!names.includes(name))throw new Error(`Unknown string: ${name}`);}
  async function validate(snapshot,name){
    const get=n=>{known(n);return snapshot.records[n];};
    for(const n of name===undefined?names:[name])await assertRecords(get(n),structures[n],get);
    await assertAuthoredPages(manifest,get);
    const paths=new Set();
    for(const n of names){const path=stringPath(manifest,n);if(path===null)continue;
      for(const endpoint of [path,...get(n).filter(r=>!isEntryOnly(r)).map(r=>`${path}/${knotSlug(r)}`)]){
        if(paths.has(endpoint))throw new Error(`Duplicate publishing path or page slug: ${endpoint}.`);paths.add(endpoint);
      }
    }
  }
  function assertSnapshot(s){
    if(!s||s.format!==1||s.projectKey!==projectKey||!Number.isSafeInteger(s.revision)||s.revision<0||!plain(s.records)||Object.keys(s.records).length!==names.length||names.some(n=>!Array.isArray(s.records[n])))throw errorWith('Device data is missing or incompatible. No records were replaced.','DEVICE_FORMAT');
    if(!sameData(s.config,manifest)||!sameData(s.schemas,structures))throw errorWith('Device project definitions changed. Migration is not supported in this checkpoint.','DEVICE_SCHEMA');
    return s;
  }
  const db=await new Promise((resolve,reject)=>{
    let blocked=false;const req=indexedDB.open(`knott:device:v1:${projectKey}`,1);
    req.onupgradeneeded=()=>{if(blocked){req.transaction.abort();return;}req.result.createObjectStore(storeName);};
    req.onblocked=()=>{blocked=true;reject(errorWith('Device database is blocked by another connection.','DEVICE_STORAGE'));};
    req.onerror=()=>reject(req.error||errorWith('Could not open device storage.','DEVICE_STORAGE'));
    req.onsuccess=()=>{if(blocked)req.result.close();else resolve(req.result);};
  });
  let closed=false,available=true,warning='';const listeners=new Map();
  function close(){if(!closed){closed=true;available=false;db.close();listeners.clear();}}
  db.onversionchange=()=>{warning='Device database changed. Reopen the adapter.';close();};
  db.onclose=()=>{closed=true;available=false;warning='Device database connection closed.';listeners.clear();};
  function notify(name,type){for(const topic of new Set([name,'*']))for(const cb of listeners.get(topic)||[]){try{cb({string:name,type});}catch(error){console.warn('Knott subscriber failed:',error);}}}
  // Never await validation inside an active IDB transaction. Read a detached
  // snapshot, validate outside, then compare and put in one readwrite tx.
  function transaction(mode,operate){
    if(closed)return Promise.reject(errorWith('Device storage is closed.','DEVICE_STORAGE'));
    return new Promise((resolve,reject)=>{
      let tx,result,failure;
      const fail=error=>{failure=error;try{tx.abort();}catch{reject(error);}};
      try{tx=db.transaction(storeName,mode);const store=tx.objectStore(storeName),req=store.get(stateKey);
        tx.oncomplete=()=>{available=true;warning='';resolve(result);};
        tx.onabort=()=>reject(failure||tx.error||errorWith('Device transaction aborted. Nothing was saved.','DEVICE_STORAGE'));
        req.onsuccess=()=>{try{result=operate(req.result,store);}catch(error){fail(error);}};
      }catch(error){reject(error);}
    }).catch(error=>{if(error.code!=='DEVICE_CONFLICT'){available=false;warning=['DEVICE_FORMAT','DEVICE_SCHEMA'].includes(error.code)?error.message:'Device storage could not complete the operation. Nothing was saved.';}throw error;});
  }
  const read=()=>transaction('readonly',s=>assertSnapshot(s));
  try{
    // Seed is used only if absent; opening again cannot overwrite records.
    const existing=await transaction('readonly',s=>s);
    if(existing===undefined){await validate(seed);await transaction('readwrite',(s,store)=>{if(s===undefined)store.add(seed,stateKey);else assertSnapshot(s);});}
    await validate(await read());
  }catch(error){close();throw error;}
  async function mutate(name,operation){
    known(name);
    for(let attempt=0;attempt<5;attempt++){
      const snapshot=await read(),before=snapshot.revision;
      const result=operation(snapshot.records[name],snapshot);
      if(result.unchanged)return copy(result.value);
      snapshot.records[name]=result.records;
      await validate(snapshot,name);
      if(before===Number.MAX_SAFE_INTEGER)throw new Error('Device revision limit reached.');
      snapshot.revision=before+1;
      try{await transaction('readwrite',(current,store)=>{if(assertSnapshot(current).revision!==before)throw conflict();store.put(snapshot,stateKey);});}
      catch(error){if(error.code==='DEVICE_CONFLICT'&&attempt<4)continue;throw error;}
      notify(name,'change');return copy(result.value);
    }
    throw conflict();
  }
  function expect(options){
    if(!plain(options)||Reflect.ownKeys(options).some(k=>k!=='expected'))throw new Error('Update options must contain only expected.');
    const desc=Object.getOwnPropertyDescriptor(options,'expected');if(desc&&!Object.hasOwn(desc,'value'))throw new Error('Expected fields must be ordinary values.');
    if(desc?.value===undefined)return [];
    if(!plain(desc.value))throw new Error('Expected fields must be supplied as a plain object.');
    return Reflect.ownKeys(desc.value).map(k=>{const d=Object.getOwnPropertyDescriptor(desc.value,k);if(typeof k!=='string'||!Object.hasOwn(d,'value'))throw new Error('Expected fields must use text keys and ordinary values.');validateData({[k]:d.value===undefined?null:d.value});return [k,copy(d.value)];});
  }
  const adapter={contractVersion:1,kind:'device',writeMode:'direct',close,
    async config(){return copy(manifest);},async schema(name){known(name);return copy(structures[name]);},
    async get(name,id){known(name);const rows=(await read()).records[name];return id===undefined?rows:rows.find(r=>r.id===id)??null;},
    async relations(name,{basePath='/'}={}){known(name);const s=await read();return resolveRelations({config:()=>manifest,schema:n=>structures[n],get:n=>s.records[n]},name,structures[name],{basePath,config:manifest,records:s.records[name]});},
    async refresh(name){const rows=await adapter.get(name);notify(name,'refresh');return rows;},
    async add(name,data){known(name);if(!plain(data))return Promise.reject(new Error('A knot must be an object.'));validateData(data);const record={...fieldDefaults(structures[name]),...copy(data),id:data.id||globalThis.crypto.randomUUID()};
      return mutate(name,rows=>{const next=copy(record);if(manifest.strings[name].publish?.enabled&&!isEntryOnly(next)&&!next.slug){const candidate=slugify(next[structures[name].presentation?.primary||structures[name].fields.find(f=>f.type!=='relation')?.name]||next.id)||slugify(next.id);const occupied=new Set(rows.filter(r=>!isEntryOnly(r)).map(knotSlug));let slug=candidate,suffix=2;while(occupied.has(slug))slug=`${candidate}-${suffix++}`;next.slug=slug;}return {records:[...rows,next],value:next};});},
    async update(name,id,patch,options={}){if(!plain(patch))throw new Error('An update must be an object.');validateData(patch);patch=copy(patch);if(Object.hasOwn(patch,'id')&&patch.id!==id)throw new Error('A knot id is stable and cannot be changed.');const expected=expect(options);
      return mutate(name,rows=>{const i=rows.findIndex(r=>r.id===id);if(i<0)throw new Error(`Knot not found: ${id}.`);for(const [field,value] of expected)if(!sameData(Object.hasOwn(rows[i],field)?rows[i][field]:undefined,value))throw errorWith('This knot changed after the form opened. Reload before saving again.','STALE_KNOT');const next={...rows[i],...patch,id};if(sameData(rows[i],next))return {unchanged:true,value:rows[i]};rows[i]=next;return {records:rows,value:next};});},
    async remove(name,id){return mutate(name,(rows,s)=>{if(!rows.some(r=>r.id===id))throw new Error(`Knot not found: ${id}.`);const next=rows.filter(r=>r.id!==id);for(const n of names){const specs=referenceSpecs(structures[n]).filter(spec=>spec.field.string===name);const found=(n===name?next:s.records[n]).find(r=>specs.some(spec=>spec.values(r).includes(id)));if(found)throw new Error(`This knot is referenced by ${n} (${found.id}). Remove or change that reference first.`);}return {records:next,value:true};});},
    subscribe(name,callback){if(typeof callback!=='function')throw new Error('Subscribe needs a callback.');if(name!=='*')known(name);if(!listeners.has(name))listeners.set(name,new Set());listeners.get(name).add(callback);return ()=>listeners.get(name)?.delete(callback);},
    status(){return {storageAvailable:available&&!closed,storageWarning:warning,dirtyCount:0};}
  };
  return Object.freeze(assertRecordAdapter(adapter));
}
