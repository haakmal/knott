import test from 'node:test';
import assert from 'node:assert/strict';
import {openAuthoringFixture,projectKey} from './device-authoring-fixture.js';
import {indexedDBModel} from './fixtures/indexeddb-model.js';
import {inspectDeviceBackup,restoreDeviceBackup} from '../core/device-backup.js';
import {openDeviceRecordAdapter} from '../core/device-record-adapter.js';
import {loadWeaves} from '../../fabric/weaves/runtime.js';
import {saveChain,loadChains} from '../workbench/loom-chains.js';
import {stringify} from '../core/yaml.js';
import {chainPath} from '../core/chains.js';
const path='fabric/weaves/saved.yaml',weave={id:'observations-count',name:'Observations count',type:'counter',source:'observations',filters:[]};
const chain={id:'sample-chain',name:'Sample chain',stages:[{id:'count',name:'Count',kind:'read',weave:{type:'counter',source:'observations'},connections:{}}]};
const snapshot=async ctx=>(await inspectDeviceBackup(await ctx.exportBackup())).snapshot;
const save=(ctx,items,expected=null)=>ctx.definitionAuthoring.saveDefinition(path,stringify(items),{expected});

test('existing saved Weave and Chain YAML persist independently of record changes and are included in a coherent backup',async()=>{
 const db=indexedDBModel();let ctx=await openAuthoringFixture({indexedDB:db});const before=await snapshot(ctx),events=[];ctx.records.subscribeRecordEvents(e=>events.push(e));
 assert.equal(ctx.capabilities.definitions,'local');assert.equal(ctx.authoring,null);assert.equal(ctx.records.saveDefinition,undefined);assert.deepEqual(await loadWeaves(ctx.definitionAuthoring),[]);
 await save(ctx,[weave]);await saveChain(ctx.definitionAuthoring,chain,null);assert.equal(events.length,0);let after=await snapshot(ctx);assert.deepEqual(after.records,before.records);assert.deepEqual(after.provenance,before.provenance);assert.equal(after.revision,before.revision+2);
 await ctx.records.update('observations','sample-a',{value:17});ctx.close();ctx=await openAuthoringFixture({indexedDB:db});assert.deepEqual(await loadWeaves(ctx.definitionAuthoring),[weave]);assert.deepEqual((await loadChains(ctx.definitionAuthoring)).items,[chain]);assert.equal((await ctx.records.get('observations','sample-a')).value,17);
 await ctx.structure.apply(await ctx.structure.review({kind:'add-string',id:'additional',label:'Additional',fields:[{name:'value',type:'number'}]}));ctx.close();ctx=await openAuthoringFixture({indexedDB:db});assert.deepEqual(await loadWeaves(ctx.definitionAuthoring),[weave]);
 const next={...weave,id:'new-count',name:'New count',source:'additional'};const raw=await ctx.readDefinition(path);await save(ctx,[weave,next],raw);const text=await ctx.exportBackup(),restored=await restoreDeviceBackup({text,projectKey:'recovery',indexedDB:db});assert.equal(restored.definitions[path],stringify([weave,next]));assert.equal(restored.definitions[chainPath],stringify([chain]));assert.equal((await restored.adapter.get('observations','sample-a')).value,17);restored.adapter.close();ctx.close();
});
test('saved definition writes reject malformed, invalid, duplicate or untracked definitions and have no effect on failure',async()=>{
 const db=indexedDBModel(),ctx=await openAuthoringFixture({indexedDB:db}),a=ctx.definitionAuthoring;const before=await ctx.exportBackup(),writes=db.commits;
 for(const bad of [[{...weave,source:'absent'}],[{...weave,filters:[{field:'absent',operator:'eq',value:1}]}],[weave,weave]])await assert.rejects(save(ctx,bad));
 await assert.rejects(a.saveDefinition(path,'not: a list',{expected:null}),/list/);await assert.rejects(a.saveDefinition('knott.yaml','{}',{expected:null}),/definition path/);await assert.rejects(a.readFile('knott.yaml'),/cannot read repository/);await assert.rejects(a.saveDefinition(path,stringify([weave])),/expected source/);
 await assert.rejects(a.saveDefinition(chainPath,stringify([{...chain,stages:[{...chain.stages[0],connections:{collection:{stage:'absent',port:'records'}}}]}]),{expected:null}),/connect|unknown/i);
 assert.equal(db.commits,writes);assert.equal(await ctx.exportBackup(),before);db.failWrite();await assert.rejects(save(ctx,[weave]),/Quota exceeded/);assert.equal(db.commits,writes);assert.equal(await ctx.exportBackup(),before);await save(ctx,[weave]);const saved=await ctx.exportBackup(),count=db.commits;await save(ctx,[weave],stringify([weave]));assert.equal(db.commits,count);assert.equal(await ctx.exportBackup(),saved);ctx.close();
});
test('concurrent definitions and stale structural contexts fail closed; no silent overwrite or record loss',async()=>{
 const db=indexedDBModel(),a=await openAuthoringFixture({indexedDB:db}),b=await openAuthoringFixture({indexedDB:db});await save(a,[weave]);await assert.rejects(save(b,[{...weave,name:'Stale'}]),{code:'DEVICE_CONFLICT'});const raw=await a.readDefinition(path);
 const results=await Promise.allSettled([save(a,[{...weave,name:'First'}],raw),save(b,[{...weave,name:'Second'}],raw)]);assert.equal(results.filter(r=>r.status==='fulfilled').length,1);assert.equal(results.find(r=>r.status==='rejected').reason.code,'DEVICE_CONFLICT');assert.equal((await a.records.get('observations')).length,1);
 const plan=await a.structure.review({kind:'add-string',id:'additional',label:'Additional',fields:[{name:'value',type:'number'}]});const latest=await b.readDefinition(path);await save(b,[weave],latest);await assert.rejects(a.structure.apply(plan),{code:'DEVICE_CONFLICT'});
 await a.structure.apply(await a.structure.review({kind:'add-string',id:'additional',label:'Additional',fields:[{name:'value',type:'number'}]}));await assert.rejects(b.readDefinition(path),/definitions changed|structure changed|missing or incompatible/);a.close();b.close();
});
test('paired projects are refused even when a receipt appears after opening',async()=>{
 const db=indexedDBModel(),ctx=await openAuthoringFixture({indexedDB:db}),before=await snapshot(ctx);const adapter=await openDeviceRecordAdapter({projectKey,config:before.config,schemas:before.schemas,indexedDB:db});await adapter.commitSync({expectedRevision:before.revision,expectedReceipt:null,receipt:{paired:true}});const writes=db.commits;await assert.rejects(save(ctx,[weave]),{code:'DEVICE_PAIRED'});await assert.rejects(ctx.exportBackup(),{code:'DEVICE_PAIRED'});assert.equal(db.commits,writes);adapter.close();ctx.close();
});
