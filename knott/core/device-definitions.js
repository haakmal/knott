import {withDeviceDefinitionLock} from './device-definition-lock.js?v=1.6.0-alpha.4.2';
import {withDeviceState} from './device-structure.js?v=1.6.0-alpha.4';
import {validateCompleteDeviceSnapshot} from './device-record-adapter.js?v=1.5.0-alpha.4';
import {exportDeviceBackup} from './device-backup.js?v=1.5.0-alpha.4';
import {sameData} from './layout.js';
import {parse,stringify} from './yaml.js';
import {assertThreadSchemas} from './saved-threads.js?v=1.5.0-alpha.2';
import {chainPath,assertSavedChains,validateChain} from './chains.js?v=1.5.0-alpha.4';
import {describeWeaveStage} from '../../fabric/weaves/chain.js?v=1.5.0-alpha.4';
import {assertPageAssets} from './pages.js?v=1.5.0-alpha.4';

// Local-only saved YAML, in the existing database's state store. The companion
// entry is committed with the project revision; record mutations never replace it.
const copy=structuredClone;
const fail=(message,code='DEVICE_DEFINITION')=>Object.assign(new Error(message),{code});
const paths=s=>[s.config.weaves||'fabric/weaves/saved.yaml',chainPath];
export function createDeviceDefinitionAccess({projectKey,indexedDB,client,locks=globalThis.navigator?.locks}={}){
  if(client?.kind!=='device'||typeof client.exportSnapshot!=='function')throw fail('An opened device client is required.');
  const options={projectKey,indexedDB,includeDefinitions:true};
  function state(raw,files){
    if(!raw||raw.projectKey!==projectKey)throw fail('Device project is missing or does not match.');
    if(raw._sync!=null)throw fail('Saved definition authoring is local-only. This project has a synchronisation receipt.','DEVICE_PAIRED');
    const {_sync,...snapshot}=raw;
    const definitions=files===undefined?{}:files;
    if(!definitions||Object.getPrototypeOf(definitions)!==Object.prototype||Object.entries(definitions).some(([p,v])=>!paths(snapshot).includes(p)||typeof v!=='string'))throw fail('Saved definitions are incompatible.');
    return {raw,snapshot,definitions};
  }
  async function read(){
    const current=await withDeviceState(options,'readonly',(raw,_store,files)=>state(raw,files));
    const opened=await client.exportSnapshot();
    if(!sameData(opened.config,current.snapshot.config)||!sameData(opened.schemas,current.snapshot.schemas))throw fail('Project structure changed. Reopen before authoring.','DEVICE_CONFLICT');
    return current;
  }
  async function backup(current){
    return exportDeviceBackup({kind:'device',exportSnapshot:async()=>copy(current.snapshot)},{definitions:current.definitions});
  }
  async function readFile(path,{optional=false}={}){
    const {snapshot,definitions}=await read();
    // This fixture has no installed theme contract. Never fetch from the repository.
    if(path==='fabric/themes/index/theme.yaml'&&optional)return null;
    if(!paths(snapshot).includes(path))throw fail('Device authoring cannot read repository files.');
    if(Object.hasOwn(definitions,path))return definitions[path];
    if(optional)return null;
    throw fail('Definition file not supplied.');
  }
  const compositionReviews=new WeakMap();
  async function readComposition(path,options={}){
    if(path==='knott.yaml')return stringify((await read()).snapshot.config);
    return readFile(path,options);
  }
  async function reviewComposition(source,expected){
    const base=await read();
    if(typeof source!=='string'||typeof expected!=='string'||expected!==stringify(base.snapshot.config))throw fail('Fabric configuration changed. Reopen and review the newer version. Your input is retained.','DEVICE_CONFLICT');
    const config=parse(source),plain=v=>v!==null&&typeof v==='object'&&Object.getPrototypeOf(v)===Object.prototype;
    if(!plain(config)||!plain(config.fabric))throw fail('Supply a Fabric configuration.');
    // Only the existing Page, Navigation and Thread sections are editable here.
    const fixed=c=>{const {fabric={},...rest}=c;const {pages,navigation,threads,...settings}=fabric;return {rest,settings};};
    if(!sameData(fixed(base.snapshot.config),fixed(config)))throw fail('Only Pages, Navigation and saved Threads may change. Other project settings are retained.');
    if((config.fabric.pages||[]).some(p=>p?.themeLayout!==undefined))throw fail('Theme layouts are not installed in this local test project. Choose Neutral.');
    const changed=!sameData(config,base.snapshot.config);
    if(changed&&base.snapshot.revision===Number.MAX_SAFE_INTEGER)throw fail('Device revision limit reached.');
    const snapshot={...base.snapshot,config,revision:base.snapshot.revision+(changed?1:0)};
    await validateCompleteDeviceSnapshot(snapshot);
    await assertThreadSchemas(config,n=>snapshot.schemas[n]);
    await backup({snapshot,definitions:base.definitions});
    await assertPageAssets(config,async p=>base.definitions[p]??null);
    const plan=Object.freeze({pages:(config.fabric.pages||[]).length,threads:(config.fabric.threads||[]).length,retained:Object.values(snapshot.records).reduce((n,r)=>n+r.length,0),changed});
    compositionReviews.set(plan,{base,snapshot});return plan;
  }
  async function applyComposition(plan){
    const entry=compositionReviews.get(plan);if(!entry)throw fail('Review the Fabric changes before applying.');
    await withDeviceState(options,'readwrite',(raw,store,files)=>{
      const now=state(raw,files);
      if(!sameData(now.raw,entry.base.raw)||!sameData(now.definitions,entry.base.definitions))throw fail('Project changed after Fabric review. Nothing was saved. Reopen and review again.','DEVICE_CONFLICT');
      if(plan.changed)store.put(Object.hasOwn(raw,'_sync')?{...entry.snapshot,_sync:raw._sync}:entry.snapshot,'project');
    });
    compositionReviews.delete(plan);return {reopen:plan.changed,revision:entry.snapshot.revision};
  }
  async function saveDefinition(path,source,{expected}={}){
    return withDeviceDefinitionLock(projectKey,()=>saveDefinitionLocked(path,source,expected),{locks});
  }
  async function saveDefinitionLocked(path,source,expected){
    const base=await read();
    if(!paths(base.snapshot).includes(path)||typeof source!=='string'||!(expected===null||typeof expected==='string'))throw fail('Supply a saved definition path, YAML and exact expected source.');
    if((base.definitions[path]??null)!==expected)throw fail('This definition changed while the edit was saving. Reopen and review the newer version. Your input is retained.','DEVICE_CONFLICT');
    if(base.snapshot.revision===Number.MAX_SAFE_INTEGER)throw fail('Device revision limit reached.');
    const definitions={...base.definitions,[path]:source};
    const snapshot={...base.snapshot,revision:base.snapshot.revision+1};
    await validateCompleteDeviceSnapshot(snapshot);
    // Reuse the portable backup validator for all saved Weaves and stage schemas.
    await backup({snapshot,definitions});
    if(Object.hasOwn(definitions,chainPath))for(const chain of assertSavedChains(parse(definitions[chainPath]))){
      const stages=chain.stages.map(stage=>describeWeaveStage(stage,stage.kind==='input'?null:snapshot.schemas[stage.weave.source]));
      for(const d of stages)for(const port of [...Object.values(d.inputs),...Object.values(d.outputs)])if(port.source&&!Object.hasOwn(snapshot.schemas,port.source))throw fail(`Unknown String: ${port.source}.`);
      validateChain(stages);
    }
    await assertPageAssets(snapshot.config,async p=>definitions[p]??null);
    if(source===expected)return;
    await withDeviceState(options,'readwrite',(raw,store,files)=>{
      const now=state(raw,files);
      if(!sameData(now.raw,base.raw)||!sameData(now.definitions,base.definitions))throw fail('Project changed during definition review. Nothing was saved. Retry after reviewing.','DEVICE_CONFLICT');
      store.put(definitions,'definitions');store.put(Object.hasOwn(raw,'_sync')?{...snapshot,_sync:raw._sync}:snapshot,'project');
    });
  }
  return Object.freeze({readFile,saveDefinition,readComposition,reviewComposition,applyComposition,async exportBackup(){return backup(await read());}});
}
