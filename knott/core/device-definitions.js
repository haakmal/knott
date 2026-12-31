import {withDeviceState} from './device-structure.js?v=1.6.0-alpha.4';
import {validateCompleteDeviceSnapshot} from './device-record-adapter.js?v=1.5.0-alpha.4';
import {exportDeviceBackup} from './device-backup.js?v=1.5.0-alpha.4';
import {sameData} from './layout.js';
import {parse} from './yaml.js';
import {chainPath,assertSavedChains,validateChain} from './chains.js?v=1.5.0-alpha.4';
import {describeWeaveStage} from '../../fabric/weaves/chain.js?v=1.5.0-alpha.4';
import {assertPageAssets} from './pages.js?v=1.5.0-alpha.4';

// Local-only saved YAML, in the existing database's state store. The companion
// entry is committed with the project revision; record mutations never replace it.
const copy=structuredClone;
const fail=(message,code='DEVICE_DEFINITION')=>Object.assign(new Error(message),{code});
const paths=s=>[s.config.weaves||'fabric/weaves/saved.yaml',chainPath];
export function createDeviceDefinitionAccess({projectKey,indexedDB,client}={}){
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
  async function saveDefinition(path,source,{expected}={}){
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
  return Object.freeze({readFile,saveDefinition,async exportBackup(){return backup(await read());}});
}
