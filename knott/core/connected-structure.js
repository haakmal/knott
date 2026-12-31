import {validateCompleteDeviceSnapshot} from './device-record-adapter.js?v=1.5.0-alpha.4';
import {snapshotDigest,validateSyncEnvelope,reconcileSnapshots,syncLimit} from './device-sync.js?v=1.5.0-alpha.4';
import {withDeviceState,checkPaths,validateReferences} from './device-structure.js?v=1.6.0-alpha.3.1';
import {sameData} from './layout.js';
import {validKey} from './validation.js?v=1.5.0-alpha.2';
import {validateData} from './yaml.js';

const copy=structuredClone;
const fail=(message,code='CONNECTED_STRUCTURE')=>Object.assign(new Error(message),{code});
const definitions=s=>({config:s.config,schemas:s.schemas});
const compatible=(a,b)=>a.projectKey===b.projectKey&&sameData(definitions(a),definitions(b));
const count=s=>Object.values(s.records).reduce((n,rows)=>n+rows.length,0);
const nextRevision=(...values)=>{const r=Math.max(...values);if(r===Number.MAX_SAFE_INTEGER)throw fail('Device revision limit reached.');return r+1;};
const bounded=s=>{if(new TextEncoder().encode(JSON.stringify(s)).length>syncLimit-1024)throw fail('Extended snapshot exceeds the synchronisation size limit.');};
const plain=v=>v!==null&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype;
const safePath=p=>typeof p==='string'&&p.split('/').every(s=>/^[A-Za-z0-9_-][A-Za-z0-9_.-]*$/.test(s));

/** Project the same records onto strictly additive definitions. No implicit
 * defaults, record backfills, field renames, metadata changes, or events.
 * Existing Strings may gain ONLY optional fields: offline devices may have
 * recorded into a collection that the server believes is empty. */
export async function projectAdditiveStructure(snapshot,target){
  await validateCompleteDeviceSnapshot(snapshot);validateData(target);
  if(!plain(target)||Object.keys(target).length!==2||!plain(target.config)||!plain(target.config.strings)||!plain(target.schemas))throw fail('Supply existing Knott configuration and schemas.');
  const {strings:before,...oldConfig}=snapshot.config,{strings:after,...newConfig}=target.config;
  if(!sameData(oldConfig,newConfig))throw fail('Project configuration other than additive Strings must remain unchanged.');
  const addedStrings=[],addedFields=[];
  for(const name of Object.keys(before)){
    if(!Object.hasOwn(after,name)||!sameData(before[name],after[name])||!Object.hasOwn(target.schemas,name))throw fail('Existing Strings and their configuration must remain unchanged.');
    const {fields:oldFields,...oldMeta}=snapshot.schemas[name],{fields:newFields,...newMeta}=target.schemas[name]??{};
    if(!Array.isArray(newFields)||!sameData(oldMeta,newMeta)||newFields.length<oldFields.length||!oldFields.every((f,i)=>sameData(f,newFields[i])))throw fail('Existing Fields, order and presentation must remain unchanged.');
    for(const f of newFields.slice(oldFields.length)){
      if(f.required)throw fail('New Fields in existing connected Strings must be optional, including currently empty Strings.');
      if(snapshot.records[name].some(row=>Object.hasOwn(row,f.name)))throw fail(`Stored property already exists: ${name}.${f.name}. Review it before assigning a Field.`);
      addedFields.push({string:name,field:f.name});
    }
  }
  for(const name of Object.keys(after))if(!Object.hasOwn(before,name)){
    const d=after[name];if(!validKey(name)||!plain(d)||typeof d.label!=='string'||!d.label.trim()||!safePath(d.schema)||!safePath(d.data))throw fail('Invalid new String definition or path.');
    addedStrings.push(name);
  }
  if(!addedStrings.length&&!addedFields.length)throw fail('No additive definition change was found.');
  const next=copy({...snapshot,...target,records:Object.fromEntries(Object.keys(after).map(name=>[name,snapshot.records[name]??[]]))});
  checkPaths(next.config);await validateCompleteDeviceSnapshot(next);await validateReferences(next);bounded(next);
  return {snapshot:next,addedStrings,addedFields,retained:count(snapshot)};
}

/** Authoritative server preparation. Records and provenance are unchanged.
 * Callers must protect application of this reviewed result with server CAS. */
export async function reviewServerStructure(envelope,target){
  await validateSyncEnvelope(envelope);const result=await projectAdditiveStructure(envelope.snapshot,target);
  result.snapshot.revision=nextRevision(envelope.snapshot.revision);
  const proposed={...envelope,revision:nextRevision(envelope.revision),snapshot:result.snapshot};
  const digest=await snapshotDigest(envelope.snapshot),nextDigest=await snapshotDigest(result.snapshot);
  return {...result,proposed,review:{serverId:envelope.serverId,revision:envelope.revision,digest,nextDigest}};
}

/** Read current persisted definitions for an explicitly selected project.
 * Does not author, pair, migrate or replace any existing state. */
export async function readStoredDeviceStructure(options){
  const raw=await withDeviceState(options,'readonly',s=>s);if(raw===undefined)return null;
  const {_sync,...snapshot}=raw;if(snapshot.projectKey!==options.projectKey)throw fail('Device project identity differs.');
  await validateCompleteDeviceSnapshot(snapshot);return copy(definitions(snapshot));
}

/** Explicitly review a server-authorised additive change against a verified
 * common baseline. Reuse ordinary whole-record reconciliation after projecting
 * both old copies onto the extended definitions. This operation NEVER writes
 * to the server; the normal sync adapter pushes later, after reopening. */
export function createConnectedStructureAccess({projectKey,indexedDB,transport}={}){
  if(typeof transport?.read!=='function')throw fail('Supply an authenticated snapshot transport.');
  const options={projectKey,indexedDB},plans=new WeakMap();
  async function review(){
    const raw=await withDeviceState(options,'readonly',s=>s);if(!raw||raw.projectKey!==projectKey)throw fail('Open and pair the device before reviewing definitions.');
    const {_sync:receipt,...local}=raw;await validateCompleteDeviceSnapshot(local);
    if(!receipt||!receipt.baseline||receipt.pending!==null||!Number.isSafeInteger(receipt.revision)||receipt.revision<0)throw fail('A verified, settled synchronisation receipt is required. Keep both backups if a push is uncertain.','SYNC_CONFLICT');
    await validateCompleteDeviceSnapshot(receipt.baseline);
    if(!compatible(receipt.baseline,local)||await snapshotDigest(receipt.baseline)!==receipt.digest)throw fail('The common snapshot cannot be verified. Keep both backups.','SYNC_CONFLICT');
    const remote=await validateSyncEnvelope(await transport.read());
    if(remote.serverId!==receipt.serverId||remote.snapshot.projectKey!==projectKey||remote.revision<=receipt.revision)throw fail('Server identity or revision does not match a newer reviewed project.','SYNC_IDENTITY');
    const target=definitions(remote.snapshot),common=await projectAdditiveStructure(receipt.baseline,target),projected=await projectAdditiveStructure(local,target);
    const merged=await reconcileSnapshots(common.snapshot,projected.snapshot,remote.snapshot);
    merged.revision=nextRevision(local.revision,remote.snapshot.revision,merged.revision);bounded(merged);await validateCompleteDeviceSnapshot(merged);
    const digest=await snapshotDigest(remote.snapshot),nextReceipt={serverId:remote.serverId,revision:remote.revision,digest,baseline:copy(remote.snapshot),pending:null};
    const plan=Object.freeze({addedStrings:Object.freeze([...projected.addedStrings]),addedFields:Object.freeze(projected.addedFields.map(f=>Object.freeze({...f}))),localRecords:count(local),remoteRecords:count(remote.snapshot),mergedRecords:count(merged),serverRevision:remote.revision});
    plans.set(plan,{raw,merged,nextReceipt});return plan;
  }
  async function apply(plan){
    const entry=plans.get(plan);if(!entry)throw fail('Review the connected structure before applying.');
    const remote=await validateSyncEnvelope(await transport.read()),r=entry.nextReceipt;
    if(remote.serverId!==r.serverId||remote.revision!==r.revision||await snapshotDigest(remote.snapshot)!==r.digest)throw fail('Server changed after review. Nothing was saved. Review again.','SYNC_CONFLICT');
    await withDeviceState(options,'readwrite',(raw,store)=>{
      if(!sameData(raw,entry.raw))throw fail('Device changed after review. Nothing was saved. Review again.','DEVICE_CONFLICT');
      store.put({...entry.merged,_sync:entry.nextReceipt},'project');
    });
    plans.delete(plan);return {reopen:true,revision:entry.merged.revision,serverRevision:r.revision};
  }
  return Object.freeze({review,apply});
}
