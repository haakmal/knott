import test from 'node:test';
import assert from 'node:assert/strict';
import {indexedDBModel} from './fixtures/indexeddb-model.js';
import {openAuthoringFixture,projectKey} from './device-authoring-fixture.js';
import {openDeviceRecordAdapter} from '../core/device-record-adapter.js';
import {createDeviceStructureAccess,readLocalDeviceStructure} from '../core/device-structure.js';
import {inspectDeviceBackup,restoreDeviceBackup} from '../core/device-backup.js';
const newString={kind:'add-string',id:'additional',label:'Additional observations',fields:[{name:'value',type:'number',required:true}]};
const append=async(ctx,field,string='observations')=>{const expected=await ctx.records.schema(string);return {kind:'append-fields',string,expected,schema:{...structuredClone(expected),fields:[...structuredClone(expected.fields),field]}};};
const snapshot=async ctx=>(await inspectDeviceBackup(await ctx.exportBackup())).snapshot;

test('review is read-only; adding a String and Fields preserves records, IDs and provenance across reopening and recovery',async()=>{
  const db=indexedDBModel();let ctx=await openAuthoringFixture({indexedDB:db});await ctx.records.update('observations','sample-a',{value:16});const before=await snapshot(ctx),writes=db.commits,events=[];ctx.records.subscribeRecordEvents(e=>events.push(e));
  const input=structuredClone(newString),plan=await ctx.structure.review(input);input.fields[0].name='tampered';assert.equal(db.commits,writes);assert.equal(plan.retained,2);assert.ok(Object.isFrozen(plan.fields));await assert.rejects(ctx.structure.apply({...plan}),/Review/);assert.equal(db.commits,writes);
  assert.deepEqual(await ctx.structure.apply(plan),{revision:before.revision+1,reopen:true});assert.equal(db.commits,writes+1);assert.equal(events.length,0);await assert.rejects(ctx.structure.apply(plan),/Review/);await assert.rejects(ctx.records.get('observations'),{code:'DEVICE_FORMAT'});ctx.close();
  ctx=await openAuthoringFixture({indexedDB:db});let after=await snapshot(ctx);assert.deepEqual(after.records,{...before.records,additional:[]});assert.deepEqual(after.provenance,before.provenance);assert.deepEqual(after.schemas.observations,before.schemas.observations);assert.equal(after.schemas.additional.fields[0].name,'value');
  const review=await ctx.structure.review(await append(ctx,{name:'context',type:'text'}));await ctx.structure.apply(review);ctx.close();ctx=await openAuthoringFixture({indexedDB:db});after=await snapshot(ctx);assert.deepEqual(after.records,{...before.records,additional:[]});assert.deepEqual(after.provenance,before.provenance);assert.equal(after.schemas.observations.fields.at(-1).name,'context');assert.equal(Object.hasOwn(after.records.observations[0],'context'),false);
  await ctx.records.add('additional',{id:'new',value:5});await ctx.records.update('observations','sample-a',{context:'fictional'});const restored=await restoreDeviceBackup({text:await ctx.exportBackup(),projectKey:'recovery',indexedDB:db});assert.equal((await restored.adapter.get('additional','new')).value,5);assert.equal((await restored.adapter.get('observations','sample-a')).context,'fictional');restored.adapter.close();ctx.close();
});
test('additive review rejects destructive or invalid definitions without writes',async()=>{
  const db=indexedDBModel(),ctx=await openAuthoringFixture({indexedDB:db}),before=await snapshot(ctx),writes=db.commits;
  const change=await append(ctx,{name:'extra',type:'text'});change.schema.fields[0].label='Changed';await assert.rejects(ctx.structure.review(change),/Only appended/);
  await assert.rejects(ctx.structure.review(await append(ctx,{name:'required',type:'number',required:true,default:1})),/must be optional/);
  await assert.rejects(ctx.structure.review(await append(ctx,{name:'ref',type:'reference',string:'missing'})),/reference/i);
  await assert.rejects(ctx.structure.review(await append(ctx,{name:'ref',type:'reference',string:'categories',display:'missing'})),/display Field/);
  await assert.rejects(ctx.structure.review({...newString,id:'observations'}),/already exists/);await assert.rejects(ctx.structure.review({...newString,id:'../bad'}),/valid String/);await assert.rejects(ctx.structure.review({kind:'remove-string',id:'observations'}),/Only additive/);
  assert.equal(db.commits,writes);assert.deepEqual(await snapshot(ctx),before);ctx.close();
});
test('review CAS refuses intervening record or structure changes and failed storage writes are atomic',async()=>{
  const db=indexedDBModel(),a=await openAuthoringFixture({indexedDB:db}),b=await openAuthoringFixture({indexedDB:db});const stale=await a.structure.review(newString);await b.records.update('observations','sample-a',{value:22});let writes=db.commits;await assert.rejects(a.structure.apply(stale),{code:'DEVICE_CONFLICT'});assert.equal(db.commits,writes);
  const plan=await a.structure.review(newString);db.failWrite();await assert.rejects(a.structure.apply(plan),/Quota exceeded/);assert.equal(db.commits,writes);assert.equal((await a.records.config()).strings.additional,undefined);assert.equal((await a.records.get('observations','sample-a')).value,22);
  const other=await b.structure.review({...newString,id:'different'});await a.structure.apply(plan);writes=db.commits;await assert.rejects(b.structure.apply(other),{code:'DEVICE_CONFLICT'});assert.equal(db.commits,writes);await assert.rejects(b.records.update('observations','sample-a',{value:30}),/incompatible|definitions changed/);a.close();b.close();const c=await openAuthoringFixture({indexedDB:db});assert.equal((await c.records.get('observations','sample-a')).value,22);assert.equal((await c.records.config()).strings.different,undefined);c.close();
});
test('paired or pending synchronisation is a hard barrier, including a receipt written after review',async()=>{
  const db=indexedDBModel(),ctx=await openAuthoringFixture({indexedDB:db}),plan=await ctx.structure.review(newString),base=await snapshot(ctx);
  const adapter=await openDeviceRecordAdapter({projectKey,config:base.config,schemas:base.schemas,indexedDB:db});const state=await adapter.syncState();await adapter.commitSync({expectedRevision:state.snapshot.revision,expectedReceipt:null,receipt:{paired:true}});const writes=db.commits;
  await assert.rejects(ctx.structure.apply(plan),{code:'DEVICE_PAIRED'});await assert.rejects(ctx.structure.review(newString),{code:'DEVICE_PAIRED'});await assert.rejects(readLocalDeviceStructure({projectKey,indexedDB:db}),{code:'DEVICE_PAIRED'});assert.equal(db.commits,writes);assert.deepEqual(await adapter.exportSnapshot(),base);adapter.close();ctx.close();
});
test('required Fields may be added to an empty String, but stored undeclared properties cannot be reinterpreted',async()=>{
  const db=indexedDBModel();let ctx=await openAuthoringFixture({indexedDB:db});await ctx.records.update('observations','sample-a',{legacy:'kept'});await assert.rejects(ctx.structure.review(await append(ctx,{name:'legacy',type:'text'})),/Stored property/);await ctx.structure.apply(await ctx.structure.review(newString));ctx.close();ctx=await openAuthoringFixture({indexedDB:db});await ctx.structure.apply(await ctx.structure.review(await append(ctx,{name:'date',type:'date',required:true},'additional')));ctx.close();ctx=await openAuthoringFixture({indexedDB:db});await assert.rejects(ctx.records.add('additional',{value:2}),/required/);await ctx.records.add('additional',{value:2,date:'2026-12-31'});assert.equal((await ctx.records.get('additional')).length,1);assert.equal((await ctx.records.get('observations','sample-a')).legacy,'kept');ctx.close();
});
