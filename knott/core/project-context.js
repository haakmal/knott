import {assertRecordAdapter,createRepositoryRecordAdapter,recordAdapterContract} from './record-adapter.js?v=1.5.0-alpha.3';

// A context identifies an already opened project. It neither selects nor opens
// storage, changes definitions, authenticates, migrates data, nor publishes.
// The repository authoring client remains the existing client, not a shim that
// pretends device storage supports Git operations.
const repositoryMethods=['setSchema','createString','removeString','setPublishing','setFabric','setStringPublishing','readFile','stageFile','configurationFiles','stageConfiguration','files','changes','syncDrafts','resetDrafts','reconcileChanges','acceptChanges'];
function requireMethods(client,methods){for(const name of methods)if(typeof client?.[name]!=='function')throw new TypeError(`Project context requires ${name}().`);}
function recordBoundary(adapter){
  assertRecordAdapter(adapter);
  const result={contractVersion:adapter.contractVersion,kind:adapter.kind,writeMode:adapter.writeMode};
  for(const name of [...recordAdapterContract.methods,'subscribeRecordEvents','provenance'])if(typeof adapter[name]==='function')result[name]=adapter[name].bind(adapter);
  return Object.freeze(assertRecordAdapter(result));
}
export function repositoryProjectContext({client,projectURL}={}){
  const url=new URL(projectURL);
  if(!['http:','https:','file:'].includes(url.protocol)||url.username||url.password||url.search||url.hash||!url.pathname.endsWith('/'))throw new Error('Supply a project root URL without credentials, query or fragment.');
  requireMethods(client,repositoryMethods);
  const records=recordBoundary(createRepositoryRecordAdapter(client));
  return Object.freeze({kind:'repository',identity:url.href,records,authoring:client,
    capabilities:Object.freeze({recordWrites:'staged',structure:'staged',definitions:'staged',publication:'repository',backup:'drafts',synchronisation:false})});
}
export async function deviceProjectContext({project,projectKey,localStructure=false,localDefinitions=false,indexedDB,locks}={}){
  if(typeof projectKey!=='string'||!projectKey.trim()||projectKey.length>512)throw new Error('Supply the explicit device project key.');
  const client=assertRecordAdapter(project?.client);
  if(client.kind!=='device'||client.writeMode!=='direct')throw new Error('Device project identity does not match the opened adapter.');
  requireMethods(client,['readFile','exportSnapshot']);requireMethods(project,['exportBackup','synchronise']);
  if((await client.exportSnapshot()).projectKey!==projectKey)throw new Error('Device project identity does not match the opened adapter.');
  const structural=localStructure===true;
  // Explicit local-only opt-in. A project that supports ordinary synchronisation
  // must not expose local schema writes through the same context.
  let structure;
  if(structural){requireMethods(project,['close']);const {createDeviceStructureAccess}=await import('./device-structure.js?v=1.6.0-alpha.4');structure=createDeviceStructureAccess({projectKey,indexedDB,client});}
  if(localDefinitions&&!structural)throw new Error('Saved definition authoring requires a local-only project.');
  const records=recordBoundary(client);
  let definitions;
  if(localDefinitions){const {createDeviceDefinitionAccess}=await import('./device-definitions.js?v=1.6.0-alpha.4.2');definitions=createDeviceDefinitionAccess({projectKey,indexedDB,client,locks});}
  return Object.freeze({kind:'device',identity:projectKey,records,authoring:null,
    capabilities:Object.freeze({recordWrites:'direct',structure:structural?'reviewed-local':'unavailable',definitions:definitions?'local':'read-only',composition:definitions?'reviewed-local':'unavailable',publication:'unavailable',backup:'snapshot',synchronisation:!structural}),
    readDefinition:definitions?.readFile||client.readFile.bind(client),exportBackup:definitions?.exportBackup||project.exportBackup.bind(project),
    ...(definitions?{definitionAuthoring:Object.freeze({...records,readFile:definitions.readFile,saveDefinition:definitions.saveDefinition}),compositionAuthoring:Object.freeze({...records,readFile:definitions.readComposition}),composition:Object.freeze({review:definitions.reviewComposition,apply:definitions.applyComposition})}:{}),
    ...(structural?{structure,close:project.close.bind(project)}:{synchronise:project.synchronise.bind(project)})});
}
