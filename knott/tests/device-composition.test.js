import test from 'node:test';
import assert from 'node:assert/strict';
import {openAuthoringFixture,projectKey} from './device-authoring-fixture.js';
import {indexedDBModel} from './fixtures/indexeddb-model.js';
import {inspectDeviceBackup} from '../core/device-backup.js';
import {openDeviceRecordAdapter} from '../core/device-record-adapter.js';
import {parse,stringify} from '../core/yaml.js';
import {chainPath} from '../core/chains.js';
const path='fabric/weaves/saved.yaml',weave={id:'observations-count',name:'Observations count',type:'counter',source:'observations',filters:[]};
const chain={id:'sample-chain',name:'Sample chain',stages:[{id:'count',name:'Count',kind:'read',weave:{type:'counter',source:'observations'},connections:{}}]};
const page={id:'entry',title:'Entry',path:'entry',type:'composed',source:{},components:[{kind:'weave',id:weave.id,region:'main'},{kind:'chain',id:chain.id,region:'main'}]};
const thread={id:'samples',name:'Samples',source:'observations',filters:[{field:'value',operator:'eq',value:10}]};
const fabric={pages:[page],threads:[thread],navigation:[{label:'Entry',target:{kind:'page',id:'entry'}}]};
async function setup(db=indexedDBModel()){
 const ctx=await openAuthoringFixture({indexedDB:db});await ctx.definitionAuthoring.saveDefinition(path,stringify([weave]),{expected:null});await ctx.definitionAuthoring.saveDefinition(chainPath,stringify([chain]),{expected:null});return {db,ctx};
}
async function review(ctx,change=fabric){const raw=await ctx.compositionAuthoring.readFile('knott.yaml');return ctx.composition.review(stringify({...parse(raw),fabric:change}),raw);}
const backup=async ctx=>inspectDeviceBackup(await ctx.exportBackup());
test('existing Pages, ordered placements, navigation and saved Threads persist in the same snapshot, preserving data and definitions',async()=>{
 const {db,ctx}=await setup(),before=await backup(ctx),events=[];ctx.records.subscribeRecordEvents(e=>events.push(e));
 assert.equal(ctx.capabilities.composition,'reviewed-local');assert.equal(ctx.compositionAuthoring.stageConfiguration,undefined);assert.equal(ctx.records.readFile,undefined);
 const plan=await review(ctx);assert.deepEqual(plan,{pages:1,threads:1,retained:2,changed:true});assert.deepEqual(await backup(ctx),before);
 await assert.rejects(ctx.composition.apply({...plan}),/Review/);await ctx.composition.apply(plan);assert.equal(events.length,0);await assert.rejects(ctx.records.update('observations','sample-a',{value:20}),/definitions changed/);ctx.close();
 const reopened=await openAuthoringFixture({indexedDB:db}),after=await backup(reopened);assert.deepEqual(after.snapshot.config.fabric,fabric);assert.deepEqual(after.snapshot.records,before.snapshot.records);assert.deepEqual(after.snapshot.provenance,before.snapshot.provenance);assert.deepEqual(after.definitions,before.definitions);assert.equal(after.snapshot.revision,before.snapshot.revision+1);
 await assert.rejects(reopened.definitionAuthoring.saveDefinition(path,'[]',{expected:stringify([weave])}),/missing weave/);
 await assert.rejects(reopened.definitionAuthoring.saveDefinition(chainPath,'[]',{expected:stringify([chain])}),/missing chain/);
 await assert.rejects(review(reopened,{...fabric,pages:[]}),/Page|navigation/i);
 const writes=db.commits;await reopened.composition.apply(await review(reopened));assert.equal(db.commits,writes);await reopened.records.update('observations','sample-a',{value:20});assert.equal((await reopened.records.get('observations','sample-a')).value,20);reopened.close();
});
test('Fabric reviews reject invalid routes, references, filters, unsupported settings and arbitrary files without writes',async()=>{
 const {db,ctx}=await setup(),before=await ctx.exportBackup(),writes=db.commits;
 for(const next of [{...fabric,pages:[{...page,path:'knott'}]},{...fabric,pages:[{...page,components:[{kind:'weave',id:'missing',region:'main'}]}]},{...fabric,threads:[{...thread,filters:[{field:'missing',operator:'eq',value:10}]}]},{...fabric,pages:[{...page,themeLayout:{theme:'index',id:'other'}}]},{...fabric,theme:'other'}])await assert.rejects(review(ctx,next));
 const raw=await ctx.compositionAuthoring.readFile('knott.yaml'),config=parse(raw);await assert.rejects(ctx.composition.review(stringify({...config,weaves:'other.yaml',fabric}),raw),/Only Pages/);await assert.rejects(ctx.compositionAuthoring.readFile('data/strings/observations.yaml'),/repository files/);await assert.rejects(ctx.composition.review(stringify({...config,fabric}),raw+'\n'),{code:'DEVICE_CONFLICT'});
 assert.equal(db.commits,writes);assert.equal(await ctx.exportBackup(),before);const plan=await review(ctx);db.failWrite();await assert.rejects(ctx.composition.apply(plan),/Quota exceeded/);assert.equal(await ctx.exportBackup(),before);ctx.close();
});
test('stale reviews refuse changes to records, companion definitions, composition and sync receipts',async()=>{
 const {db,ctx}=await setup(),other=await openAuthoringFixture({indexedDB:db});let plan=await review(ctx);await other.records.update('observations','sample-a',{value:12});await assert.rejects(ctx.composition.apply(plan),{code:'DEVICE_CONFLICT'});
 plan=await review(ctx);await other.definitionAuthoring.saveDefinition(path,stringify([{...weave,name:'New count'}]),{expected:stringify([weave])});await assert.rejects(ctx.composition.apply(plan),{code:'DEVICE_CONFLICT'});
 plan=await review(ctx);await other.composition.apply(await review(other));await assert.rejects(ctx.composition.apply(plan),{code:'DEVICE_CONFLICT'});ctx.close();other.close();
 const reopened=await openAuthoringFixture({indexedDB:db}),{snapshot}=await backup(reopened);plan=await review(reopened,{...fabric,navigation:[]});const adapter=await openDeviceRecordAdapter({projectKey,config:snapshot.config,schemas:snapshot.schemas,indexedDB:db});await adapter.commitSync({expectedRevision:snapshot.revision,expectedReceipt:null,receipt:{paired:true}});await assert.rejects(reopened.composition.apply(plan),{code:'DEVICE_PAIRED'});await assert.rejects(review(reopened),{code:'DEVICE_PAIRED'});reopened.close();adapter.close();
});
