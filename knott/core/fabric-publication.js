import {inspectDeviceBackup,exportDeviceBackup} from './device-backup.js?v=1.5.0-alpha.4';
import {validateCompleteDeviceSnapshot} from './device-record-adapter.js?v=1.5.0-alpha.4';
import {checkPaths,validateReferences,withDeviceState,readLocalDeviceStructure} from './device-structure.js?v=1.6.0-alpha.4';
import {openDeviceProject} from './device-project.js?v=1.5.0-alpha.4';
import {deviceProjectContext} from './project-context.js?v=1.6.0-alpha.4.2';
import {applicationPagePlan} from './local-application-fabric.js?v=1.6.0-alpha.4.2';

// Local publication is a new, empty project. The same snapshot/definition
// representation is used; neither existing records nor provenance are published.
export async function inspectFabricPublication(text){
  const {snapshot,definitions}=await inspectDeviceBackup(text);
  await validateCompleteDeviceSnapshot(snapshot);
  checkPaths(snapshot.config);await validateReferences(snapshot);
  if(snapshot.revision!==0||Object.values(snapshot.records).some(rows=>rows.length)||(snapshot.provenance??[]).length)throw Error('Export application definitions, not a record backup.');
  const c=snapshot.config;
  // Only the neutral local project contract is published in this checkpoint.
  if(Object.keys(c).some(k=>!['strings','weaves','fabric'].includes(k))||Object.keys(c.fabric||{}).some(k=>!['pages','navigation','threads','theme'].includes(k))||Object.values(c.strings).some(s=>Object.keys(s).some(k=>!['label','schema','data'].includes(k))))throw Error('This checkpoint publishes neutral local Fabric projects only.');
  const plan=await applicationPagePlan(c,async p=>definitions[p]??null);
  if(!plan.initial||plan.routes.some(r=>r.unavailable)||plan.navigation.some(n=>!n.id))throw Error('Publish at least one supported Page; remove unsupported Pages or navigation destinations first.');
  return {snapshot,definitions,plan};
}
export async function exportFabricPublication(text){
  const {snapshot,definitions}=await inspectDeviceBackup(text);
  await validateCompleteDeviceSnapshot(snapshot);
  const seed={...snapshot,projectKey:'knott-fabric-publication',revision:0,records:Object.fromEntries(Object.keys(snapshot.records).map(n=>[n,[]])),provenance:[]};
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
