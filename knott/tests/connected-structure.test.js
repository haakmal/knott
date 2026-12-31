import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {openStructureTestService,maintainStructureTest} from '../server/structure-test.mjs';
import {createConnectedStructureAccess,readStoredDeviceStructure,projectAdditiveStructure,reviewServerStructure} from '../core/connected-structure.js';
import {openDeviceRecordAdapter} from '../core/device-record-adapter.js';
import {createSnapshotTransport,createDeviceSync,snapshotDigest} from '../core/device-sync.js';
import {indexedDBModel} from './fixtures/indexeddb-model.js';
import {exportDeviceBackup,restoreDeviceBackup} from '../core/device-backup.js';
import {seed,projectKey,extendedDefinitions} from './connected-structure/fixture.js';
const token='fictional-structure-test-token-1234567890';
const sync=(a,r,options)=>createDeviceSync(a,r).sync(options);
async function device(db=indexedDBModel()){
  const definitions=await readStoredDeviceStructure({projectKey,indexedDB:db});
  const adapter=await openDeviceRecordAdapter({...seed,...definitions,records:{},indexedDB:db});
  return {db,adapter,access:transport=>createConnectedStructureAccess({projectKey,indexedDB:db,transport})};
}
async function fixture(t){
  const dir=await mkdtemp(join(tmpdir(),'knott-structure-')),dbPath=join(dir,'fictional.sqlite');let service,url;
  const start=async()=>{service=await openStructureTestService({dbPath,token});url=await service.listen(0);};
  const stop=async()=>{if(service){await service.close();service=null;}};await start();
  const transport=()=>createSnapshotTransport({endpoint:url+'/api/snapshot',token});
  t.after(async()=>{await stop();await rm(dir,{recursive:true,force:true});});
  return {dbPath,start,stop,transport,get url(){return url;},async extend(){await stop();const plan=await maintainStructureTest({dbPath});const result=await maintainStructureTest({dbPath,applyToken:plan.reviewToken});await start();return result;}};
}
async function prepare(f){const a=await device(),b=await device(),r=f.transport();await sync(a.adapter,r);await a.adapter.add('samples',{id:'shared',value:1});await sync(a.adapter,r);await sync(b.adapter,r,{adoptRemote:true});return [a,b];}
async function reopen(d){d.adapter.close();return device(d.db);}

test('real SQLite authority and two isolated devices retain divergent records, new String and optional Field',async t=>{
  const f=await fixture(t);let [a,b]=await prepare(f);try{
    await a.adapter.add('samples',{id:'online',value:2});await b.adapter.add('samples',{id:'offline',value:3});await sync(a.adapter,f.transport());const before=await f.transport().read(),offline=await b.adapter.exportSnapshot();
    await assert.rejects(maintainStructureTest({dbPath:f.dbPath}),/locked/);const update=await f.extend();const r=f.transport(),after=await r.read();assert.equal(after.serverId,before.serverId);assert.equal(after.revision,before.revision+1);assert.deepEqual(after.snapshot.records,{...before.snapshot.records,additional:[]});assert.deepEqual(after.snapshot.provenance,before.snapshot.provenance);
    assert.equal((await stat(update.backup)).mode&0o077,0);const backup=new DatabaseSync(update.backup);try{assert.deepEqual(JSON.parse(backup.prepare('SELECT snapshot FROM state WHERE id=1').get().snapshot),before.snapshot);}finally{backup.close();}
    await assert.rejects(sync(b.adapter,r),{code:'SYNC_PROJECT'});assert.deepEqual(await b.adapter.exportSnapshot(),offline);
    // Older clients cannot write old definitions at the current server revision.
    await assert.rejects(r.write(after.serverId,after.revision,offline),/422/);assert.deepEqual(await r.read(),after);
    const access=a.access(r),writes=a.db.commits,plan=await access.review();assert.equal(a.db.commits,writes);assert.deepEqual(plan.addedStrings,['additional']);assert.deepEqual(plan.addedFields,[{string:'samples',field:'context'}]);await assert.rejects(access.apply({...plan}),/Review/);let events=0;a.adapter.subscribeRecordEvents(()=>events++);await access.apply(plan);assert.equal(events,0);assert.equal(a.db.commits,writes+1);await assert.rejects(a.adapter.get('samples'),/incompatible|definitions changed/);a=await reopen(a);
    await a.adapter.add('additional',{id:'new-string',value:4});await a.adapter.add('samples',{id:'new-field',value:5,context:'fictional'});await sync(a.adapter,r);
    const review=b.access(r),pending=await review.review();assert.equal(pending.localRecords,2);assert.equal(pending.remoteRecords,4);assert.equal(pending.mergedRecords,5);await review.apply(pending);b=await reopen(b);assert.equal((await b.adapter.get('samples','offline')).value,3);assert.deepEqual(await b.adapter.provenance('samples','offline'),offline.provenance.find(e=>e.id==='offline'));
    await sync(b.adapter,r);await sync(a.adapter,r);assert.deepEqual((await a.adapter.exportSnapshot()).records,(await b.adapter.exportSnapshot()).records);assert.equal((await a.adapter.get('additional','new-string')).value,4);assert.equal((await a.adapter.get('samples','new-field')).context,'fictional');assert.equal((await r.read()).snapshot.records.samples.length,4);
    const recovered=await restoreDeviceBackup({text:await exportDeviceBackup(b.adapter),projectKey:'connected-recovery',indexedDB:indexedDBModel()});assert.equal((await recovered.adapter.get('samples','offline')).value,3);recovered.adapter.close();
  }finally{a.adapter.close();b.adapter.close();}
});

test('review rejects destructive definitions, required append to empty existing collection and property reinterpretation',async()=>{
  let d=extendedDefinitions();d.schemas.samples.fields[1].required=true;await assert.rejects(projectAdditiveStructure(seed,d),/must be optional/);
  d=extendedDefinitions();d.schemas.samples.fields[0].label='Changed';await assert.rejects(projectAdditiveStructure(seed,d),/remain unchanged/);
  d=extendedDefinitions();d.config.strings.samples.label='Changed';await assert.rejects(projectAdditiveStructure(seed,d),/remain unchanged/);
  d=extendedDefinitions();d.config.strings.additional.data=d.config.strings.samples.data;await assert.rejects(projectAdditiveStructure(seed,d),/distinct/);
  d=extendedDefinitions();d.config.strings.additional.schema='../secret';await assert.rejects(projectAdditiveStructure(seed,d),/path/);
  d=extendedDefinitions();d.schemas.additional.fields.push({name:'ref',type:'reference',string:'missing'});await assert.rejects(projectAdditiveStructure(seed,d),/reference/i);
  const local=structuredClone(seed);local.records.samples.push({id:'legacy',value:1,context:'old property'});await assert.rejects(projectAdditiveStructure(local,extendedDefinitions()),/Stored property/);
  await assert.rejects(projectAdditiveStructure(seed,{config:seed.config,schemas:seed.schemas}),/No additive/);
});

test('same-record conflicts refuse structural review and keep both copies',async t=>{
  const f=await fixture(t),[a,b]=await prepare(f);try{await a.adapter.update('samples','shared',{value:2});await b.adapter.update('samples','shared',{value:3});await sync(a.adapter,f.transport());await f.extend();const r=f.transport(),remote=await r.read(),local=await b.adapter.syncState(),writes=b.db.commits;await assert.rejects(b.access(r).review(),e=>e.code==='SYNC_CONFLICT'&&e.conflicts[0].id==='shared');assert.equal(b.db.commits,writes);assert.deepEqual(await r.read(),remote);assert.deepEqual(await b.adapter.syncState(),local);}finally{a.adapter.close();b.adapter.close();}
});

test('stale review, cancelled review, storage failure, and remote revision change are non-destructive',async t=>{
  const f=await fixture(t);let [a,b]=await prepare(f);try{await f.extend();const r=f.transport(),access=b.access(r),plan=await access.review(),before=await b.adapter.syncState(),writes=b.db.commits;assert.deepEqual(await b.adapter.syncState(),before);b.db.failWrite();await assert.rejects(access.apply(plan),/Quota exceeded/);assert.equal(b.db.commits,writes);assert.deepEqual(await b.adapter.syncState(),before);
    await b.adapter.add('samples',{id:'after-review',value:2});await assert.rejects(access.apply(plan),{code:'DEVICE_CONFLICT'});const next=await access.review(),current=await b.adapter.syncState();const aa=a.access(r);await aa.apply(await aa.review());a=await reopen(a);await a.adapter.add('additional',{id:'remote-change',value:3});await sync(a.adapter,r);await assert.rejects(access.apply(next),/Server changed/);assert.deepEqual(await b.adapter.syncState(),current);
    await access.apply(await access.review());b=await reopen(b);assert.equal((await b.adapter.get('samples','after-review')).value,2);assert.equal((await b.adapter.get('additional','remote-change')).value,3);
  }finally{a.adapter.close();b.adapter.close();}
});

test('unpaired, pending, unverified baseline and wrong server identity are rejected',async t=>{
  const f=await fixture(t),[a,b]=await prepare(f),unpaired=await device();try{await f.extend();const r=f.transport();await assert.rejects(unpaired.access(r).review(),/settled/);const state=await b.adapter.syncState();const set=async receipt=>{const now=await b.adapter.syncState();await b.adapter.commitSync({expectedRevision:now.snapshot.revision,expectedReceipt:now.receipt,receipt});};
    await set({...state.receipt,pending:{digest:state.receipt.digest,revision:state.receipt.revision+1}});await assert.rejects(b.access(r).review(),/settled/);
    await set({...state.receipt,baseline:null});await assert.rejects(b.access(r).review(),/settled/);
    await set({...state.receipt,digest:'0'.repeat(64)});await assert.rejects(b.access(r).review(),/cannot be verified/);
    await set(state.receipt);const other={read:async()=>({...await r.read(),serverId:'00000000-0000-0000-0000-000000000123'})};await assert.rejects(b.access(other).review(),{code:'SYNC_IDENTITY'});
  }finally{a.adapter.close();b.adapter.close();unpaired.adapter.close();}
});

test('server review is CAS-bound, private backup is created only on apply, fixture assets are isolated',async t=>{
  const f=await fixture(t),a=await device();try{const url=f.url;assert.equal((await fetch(url+'/knott/tests/connected-structure/')).status,200);assert.equal((await fetch(url+'/knott/core/connected-structure.js')).status,200);assert.equal((await fetch(url+'/knott/index.html')).status,404);assert.equal((await fetch(url+'/api/snapshot')).status,401);
    await sync(a.adapter,f.transport());await f.stop();const old=await maintainStructureTest({dbPath:f.dbPath});await assert.rejects(maintainStructureTest({dbPath:f.dbPath,applyToken:'wrong'}),/stale/);await assert.rejects(stat(f.dbPath+'.before-structure-0.sqlite'),{code:'ENOENT'});await f.start();await a.adapter.add('samples',{value:7});await sync(a.adapter,f.transport());await f.stop();await assert.rejects(maintainStructureTest({dbPath:f.dbPath,applyToken:old.reviewToken}),/stale/);const newReview=await maintainStructureTest({dbPath:f.dbPath});assert.notEqual(old.reviewToken,newReview.reviewToken);assert.equal(newReview.retained,1);const applied=await maintainStructureTest({dbPath:f.dbPath,applyToken:newReview.reviewToken});assert.equal(applied.applied,true);await f.start();assert.equal((await f.transport().read()).snapshot.records.samples.length,1);
  }finally{a.adapter.close();}
});
