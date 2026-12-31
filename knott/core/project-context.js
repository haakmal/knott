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
export async function deviceProjectContext({project,projectKey}={}){
  if(typeof projectKey!=='string'||!projectKey.trim()||projectKey.length>512)throw new Error('Supply the explicit device project key.');
  const client=assertRecordAdapter(project?.client);
  if(client.kind!=='device'||client.writeMode!=='direct')throw new Error('Device project identity does not match the opened adapter.');
  requireMethods(client,['readFile','exportSnapshot']);requireMethods(project,['exportBackup','synchronise']);
  if((await client.exportSnapshot()).projectKey!==projectKey)throw new Error('Device project identity does not match the opened adapter.');
  return Object.freeze({kind:'device',identity:projectKey,records:recordBoundary(client),authoring:null,
    // A synchronisation operation is available, not evidence of a connection.
    capabilities:Object.freeze({recordWrites:'direct',structure:'unavailable',definitions:'read-only',publication:'unavailable',backup:'snapshot',synchronisation:true}),
    readDefinition:client.readFile.bind(client),exportBackup:project.exportBackup.bind(project),synchronise:project.synchronise.bind(project)});
}
