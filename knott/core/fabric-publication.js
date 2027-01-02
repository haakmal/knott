import {inspectDeviceBackup,exportDeviceBackup} from './device-backup.js?v=1.5.0-alpha.4';
import {validateCompleteDeviceSnapshot} from './device-record-adapter.js?v=1.5.0-alpha.4';
import {checkPaths,validateReferences,withDeviceState,readLocalDeviceStructure} from './device-structure.js?v=1.6.0-alpha.4';
import {openDeviceProject} from './device-project.js?v=1.5.0-alpha.4';
import {deviceProjectContext} from './project-context.js?v=1.6.0-alpha.4.2';
import {applicationPagePlan} from './local-application-fabric.js?v=1.6.0-alpha.4.2';

// Local publication defaults to an empty project. An explicit selection can
// seed complete Knots; provenance and unselected records are never copied.
export async function inspectFabricPublication(text){
  const {snapshot,definitions}=await inspectDeviceBackup(text);
  await validateCompleteDeviceSnapshot(snapshot);
  checkPaths(snapshot.config);await validateReferences(snapshot);
  if(snapshot.revision!==0||(snapshot.provenance??[]).length||!(snapshot.projectKey==='knott-fabric-publication'||/^knott-fabric-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(snapshot.projectKey)))throw Error('Export application definitions, not a record backup.');
  const c=snapshot.config;
  // Only the neutral local project contract is published in this checkpoint.
  if(Object.keys(c).some(k=>!['strings','weaves','fabric'].includes(k))||Object.keys(c.fabric||{}).some(k=>!['pages','navigation','threads','theme'].includes(k))||Object.values(c.strings).some(s=>Object.keys(s).some(k=>!['label','schema','data'].includes(k))))throw Error('This checkpoint publishes neutral local Fabric projects only.');
  const plan=await applicationPagePlan(c,async p=>definitions[p]??null);
  if(!plan.initial||plan.routes.some(r=>r.unavailable)||plan.navigation.some(n=>!n.id))throw Error('Publish at least one supported Page; remove unsupported Pages or navigation destinations first.');
  return {snapshot,definitions,plan};
}
export async function exportFabricPublication(text,{selection=[]}={}){
  const {snapshot,definitions}=await inspectDeviceBackup(text);
  await validateCompleteDeviceSnapshot(snapshot);
  if(!Array.isArray(selection)||selection.length>10000)throw Error('Selection must be an array of explicit String and Knot identities.');
  const requested=new Map(Object.keys(snapshot.records).map(n=>[n,new Set()]));
  for(const item of selection){
    if(!item||typeof item!=='object'||Array.isArray(item)||Object.keys(item).length!==2||typeof item.string!=='string'||typeof item.id!=='string'||!requested.has(item.string)||!snapshot.records[item.string].some(r=>r.id===item.id)||requested.get(item.string).has(item.id))throw Error('Unknown, duplicate or invalid selected Knot.');
    requested.get(item.string).add(item.id);
  }
  const seed={...snapshot,projectKey:'knott-fabric-publication',revision:0,records:Object.fromEntries(Object.entries(snapshot.records).map(([n,rows])=>[n,rows.filter(r=>requested.get(n).has(r.id))])),provenance:[]};
  // No implicit transitive export: a missing dependency requires an explicit
  // additional selection, or removal of the dependent Knot from the selection.
  try{await validateCompleteDeviceSnapshot(seed);}catch(e){throw Error('Selected publication is incomplete or invalid: '+e.message);}
  const output=await exportDeviceBackup({kind:'device',exportSnapshot:async()=>seed},{definitions});
  await inspectFabricPublication(output);return output;
}

// First use seeds BOTH the snapshot and saved YAML atomically. A reopened
// project reads persisted definitions, not the original package. No restore,
// merge or replacement of existing state. A racing first open preserves the
// first committed seed, and any subsequently changed data.
export async function openPublishedFabricProject({projectKey,loadSeed,indexedDB=globalThis.indexedDB,locks}={}){
  if(typeof projectKey!=='string'||!/^knott-fabric-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(projectKey)||typeof loadSeed!=='function')throw Error('Supply a published Fabric identity and seed loader.');
  const options={projectKey,indexedDB,includeDefinitions:true};
  let stored=await readLocalDeviceStructure(options);
  if(!stored){
    const {snapshot,definitions}=await inspectFabricPublication(await loadSeed());
    if(snapshot.projectKey!==projectKey)throw Error('Application seed identity differs.');
    await withDeviceState(options,'readwrite',(raw,store,files)=>{
      if(raw!==undefined)return;
      if(files!==undefined)throw Error('Orphaned saved definitions. No project was replaced.');
      store.put(snapshot,'project');store.put(definitions,'definitions');
    });
    stored=await readLocalDeviceStructure(options);
  }
  if(!stored)throw Error('Application project could not be opened.');
  const project=await openDeviceProject({scope:{querySelectorAll:()=>[]},projectKey,config:stored.config,schemas:stored.schemas,indexedDB});
  try{return await deviceProjectContext({project,projectKey,localStructure:true,localDefinitions:true,indexedDB,locks});}catch(e){project.close();throw e;}
}
