import {authoredPages,assertPageAssets,pageRegions} from './pages.js?v=1.5.0-alpha.4';
import {siteNavigation} from './navigation.js?v=1.5.0-alpha.2';
import {pageThread,createPageThreadRegistry} from './saved-threads.js?v=1.5.0-alpha.2';
import {inspectDeviceBackup} from './device-backup.js?v=1.5.0-alpha.4';
import {sameData} from './layout.js';
import {chainPath} from './chains.js?v=1.5.0-alpha.4';
import {isWatcherChain} from './watcher-config.js?v=1.5.0-alpha.4';
import {withDeviceDefinitionLock} from './device-definition-lock.js?v=1.6.0-alpha.4.2';
import {mountWeaves} from '../../fabric/weaves/runtime.js?v=0.6.0-rc.5&patch=1.5.0-alpha.3';
import {mountSavedChains} from '../../fabric/weaves/chain-embed.js?v=1.5.0-alpha.4';

// Reuse authored Pages, stable placements and existing navigation. This is
// deliberately a neutral, local-only delivery contract, not a second editor.
export async function applicationPagePlan(config,readFile){
  const pages=authoredPages(config),catalogues=await assertPageAssets(config,readFile);
  const routes=pages.map(page=>{
    let unavailable='';
    if(!['composed','interaction'].includes(page.type))unavailable='Source Pages are not supported in this neutral application checkpoint.';
    else if(page.themeLayout||config.fabric?.theme&&config.fabric.theme!=='index')unavailable='Installed theme layouts are not supported in this neutral application checkpoint.';
    else if((page.components||[]).some(c=>c.kind==='chain'&&isWatcherChain(catalogues.chains.find(w=>w.id===c.id))))unavailable='Watcher Chains are not enabled in this application checkpoint.';
    return {id:page.id,title:page.title,path:page.path,unavailable,thread:pageThread(config,page),placements:pageRegions.flatMap(region=>(page.components||[]).filter(c=>c.region===region))};
  });
  const first=routes.find(p=>!p.unavailable)?.id??routes[0]?.id??null;
  const managed=siteNavigation(config,pages);
  const navigation=managed===null?routes.map(p=>({label:p.title,id:p.id})):managed.map(({label,target})=>({label,id:target.kind==='page'?target.id:target.kind==='home'?first:null}));
  const initial=navigation.find(n=>n.id&&!routes.find(p=>p.id===n.id)?.unavailable)?.id??first;
  return {routes,navigation,initial};
}

// Capture a coherent definition snapshot. Existing record writes and events
// stay in the shared record adapter. A Web Lock serialises definition saves
// with application writes; the adapter's own CAS protects schema/config changes.
export async function openLocalApplicationFabric(context,{locks=globalThis.navigator?.locks}={}){
  if(context?.kind!=='device'||context.capabilities?.composition!=='reviewed-local'||context.capabilities.synchronisation!==false)throw new Error('A local authoring project is required.');
  const {snapshot,definitions}=await inspectDeviceBackup(await context.exportBackup());
  if(snapshot.projectKey!==context.identity)throw new Error('Project identity changed.');
  const allowed=new Set([snapshot.config.weaves||'fabric/weaves/saved.yaml',chainPath]);
  const readFile=async(path,{optional=false}={})=>{
    if(!allowed.has(path))throw new Error('Application cannot read repository files.');
    if(Object.hasOwn(definitions,path))return definitions[path];
    if(optional)return null;
    throw new Error('Saved definition not supplied.');
  };
  const plan=await applicationPagePlan(snapshot.config,readFile);
  let pending=0,closed=false;
  const assertOpen=()=>{if(closed)throw new Error('Application project is closed.');};
  async function assertCurrent(){
    assertOpen();const next=await inspectDeviceBackup(await context.exportBackup());
    if(!sameData(next.snapshot.config,snapshot.config)||!sameData(next.snapshot.schemas,snapshot.schemas)||!sameData(next.definitions,definitions))throw new Error('Saved definitions changed. Reopen the application before recording.');
  }
  async function write(method,args){
    assertOpen();pending++;
    try{return await withDeviceDefinitionLock(context.identity,async()=>{await assertCurrent();return context.records[method](...args);},{locks,required:true});}
    finally{pending--;}
  }
  const client=Object.freeze({...context.records,readFile,add:(...args)=>write('add',args),update:(...args)=>write('update',args),remove:(...args)=>write('remove',args)});
  return Object.freeze({plan,client,assertCurrent,get pending(){return pending;},get writable(){return typeof locks?.request==='function';},close(){if(pending)throw new Error('Wait for the current save to finish.');if(!closed){closed=true;context.close();}}});
}

// Render only the selected Page. The same existing runtimes execute its saved
// Weaves and Chains. The caller owns the project and the page disposer.
export async function mountApplicationPage(root,{application,pageId,basePath='/',mountWeaveScope=mountWeaves,mountChainScope=mountSavedChains}={}){
  const page=application.plan.routes.find(p=>p.id===pageId);
  if(!page)throw new Error('Choose an authored Page.');
  if(page.unavailable)throw new Error(page.unavailable);
  await application.assertCurrent();
  const doc=root.ownerDocument||globalThis.document;
  const nodes=pageRegions.map(region=>{
    const host=doc.createElement('div');host.dataset.knottRegion=region;
    for(const placement of page.placements.filter(c=>c.region===region)){
      const node=doc.createElement('section');
      if(placement.kind==='weave'){node.className='knott-weave';node.dataset.knottWeave=placement.id;if(placement.thread)node.dataset.knottThread=page.thread.id;}
      else {node.dataset.knottChain=placement.id;node.setAttribute('data-knott-chain',placement.id);}
      host.append(node);
    }
    return host;
  });
  root.replaceChildren(...nodes);
  const threads=createPageThreadRegistry({knott:application.client,definition:page.thread});
  const options={knott:application.client,writer:application.client,threads,basePath};
  let stopWeaves,stopChains,disposed=false;
  const dispose=()=>{if(disposed)return;disposed=true;try{stopChains?.();}finally{try{stopWeaves?.();}finally{threads.dispose();root.replaceChildren();}}};
  try{stopWeaves=await mountWeaveScope(root,options);stopChains=await mountChainScope(root,options);return dispose;}
  catch(error){dispose();throw error;}
}
