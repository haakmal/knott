import test from 'node:test';
import assert from 'node:assert/strict';
import {commitKnotEdit} from '../workbench/knot-edit.js';
import {openAuthoringFixture,projectKey} from './device-authoring-fixture.js';
import {indexedDBModel} from './fixtures/indexeddb-model.js';
import {inspectDeviceBackup} from '../core/device-backup.js';
import {repositoryProjectContext} from '../core/project-context.js';
import {createKnott} from '../core/knott.js';
import {readFile} from 'node:fs/promises';
const name='observations';
async function editor(ctx,id='sample-a'){
  const schema=await ctx.records.schema(name),base=await ctx.records.get(name,id);
  return {context:ctx,string:name,schema,originalId:id,base,data:structuredClone(base)};
}

test('device editor commits a whole inspector buffer once, emits durable record events and retains data on reopen',async()=>{
  const db=indexedDBModel(),ctx=await openAuthoringFixture({indexedDB:db}),events=[];
  const unsubscribe=ctx.records.subscribeRecordEvents(e=>events.push(e));
  const edit=await editor(ctx);edit.data.value=12;edit.data.notes='Fictional correction';const writes=db.commits;
  const record=await commitKnotEdit(edit);assert.equal(db.commits,writes+1);assert.equal(events.length,1);assert.equal(events[0].writeMode,'direct');assert.equal(events[0].origin.source,'workbench');assert.equal(events[0].origin.origin,'save');assert.deepEqual(events[0].changedFields,['notes','value']);assert.deepEqual(await ctx.records.get(name,'sample-a'),record);assert.equal(edit.base.value,10);
  const fresh=await editor(ctx);await commitKnotEdit(fresh);assert.equal(db.commits,writes+1);assert.equal(events.length,1);
  const reopened=await openAuthoringFixture({indexedDB:db});assert.deepEqual(await reopened.records.get(name,'sample-a'),record);
  const backup=await inspectDeviceBackup(await reopened.exportBackup());assert.equal(backup.snapshot.projectKey,projectKey);assert.equal(backup.snapshot.records.observations[0].value,12);assert.equal(backup.snapshot.provenance[0].lastOrigin,'save');unsubscribe();
});

test('device editor refuses stale, invalid, removed-property and failed transactions without altering its buffer or emitting events',async()=>{
  const db=indexedDBModel(),ctx=await openAuthoringFixture({indexedDB:db}),other=await openAuthoringFixture({indexedDB:db}),events=[];
  const unsubscribe=ctx.records.subscribeRecordEvents(e=>events.push(e));
  const stale=await editor(ctx);stale.data.value=20;await other.records.update(name,'sample-a',{notes:'A newer revision'});let before=db.commits;
  await assert.rejects(commitKnotEdit(stale),{code:'STALE_KNOT'});assert.equal(db.commits,before);assert.equal(stale.data.value,20);assert.equal((await ctx.records.get(name,'sample-a')).value,10);
  const invalid=await editor(ctx);invalid.data.category='missing';await assert.rejects(commitKnotEdit(invalid),/referenced knot/);assert.equal(db.commits,before);
  const omitted=await editor(ctx);delete omitted.data.notes;await assert.rejects(commitKnotEdit(omitted),/Removing a stored property/);assert.equal(db.commits,before);
  const changedId=await editor(ctx);changedId.data.id='another';await assert.rejects(commitKnotEdit(changedId),/stable/);
  const wrongDraft=await editor(ctx);wrongDraft.draftId='repository-draft';await assert.rejects(commitKnotEdit(wrongDraft),/Repository drafts/);
  const failure=await editor(ctx);failure.data.value=30;db.failWrite();await assert.rejects(commitKnotEdit(failure),/Quota exceeded/);assert.equal(db.commits,before);assert.equal(failure.data.value,30);assert.equal((await ctx.records.get(name,'sample-a')).value,10);assert.equal(events.length,0);
  await commitKnotEdit(failure);assert.equal(db.commits,before+1);assert.equal(events.length,1);unsubscribe();
});

test('device creation follows the same schema-driven editor boundary and does not write to a repository',async()=>{
  const db=indexedDBModel(),ctx=await openAuthoringFixture({indexedDB:db}),schema=await ctx.records.schema(name),before=db.commits;
  const data={title:'Second sample',value:4,date:'2026-12-31',category:'sample-category',notes:''};
  const result=await commitKnotEdit({context:ctx,string:name,schema,data});assert.equal(db.commits,before+1);assert.ok(result.id);assert.equal(data.id,undefined);assert.equal((await ctx.records.get(name)).length,2);assert.equal(ctx.authoring,null);
  await assert.rejects(commitKnotEdit({context:ctx,string:name,schema:{...schema,fields:[]},data}),/structure changed/);assert.equal(db.commits,before+1);
});

test('repository editor preserves full YAML replacement, staged draft semantics and conflict checks',async()=>{
  const projectURL=new URL('./fixtures/project/',import.meta.url),map=new Map();
  const client=createKnott({base:projectURL,compiled:null,storage:{getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)},fetcher:async url=>{try{const text=await readFile(url,'utf8');return {ok:true,text:async()=>text};}catch{return {ok:false,status:404};}}});
  const context=repositoryProjectContext({client,projectURL}),string='games',schema=await client.schema(string),base=await client.get(string,'azul'),data=structuredClone(base);data.notes='Fictional draft';const args={context,string,schema,base,data,originalId:base.id,dataPath:(await client.config()).strings[string].data};
  const saved=await commitKnotEdit(args);assert.equal(saved.notes,'Fictional draft');assert.equal(client.changes().length,1);assert.equal((await client.get(string,base.id)).notes,'Fictional draft');
  await assert.rejects(commitKnotEdit({...args,data:{...data,notes:'Stale draft'}}),/underlying knot changed/);assert.equal((await client.get(string,base.id)).notes,'Fictional draft');
});
