import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createKnott} from '../core/knott.js';
import {repositoryProjectContext,deviceProjectContext} from '../core/project-context.js';
import {openDeviceProject} from '../core/device-project.js';
import {runAggregate} from '../core/aggregate.js';
import {indexedDBModel} from './fixtures/indexeddb-model.js';
import {inspectDeviceBackup} from '../core/device-backup.js';
const base=new URL('./fixtures/project/',import.meta.url);
function source(){const map=new Map();return createKnott({base,compiled:null,storage:{getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v)},fetcher:async url=>{try{const text=await readFile(url,'utf8');return {ok:true,text:async()=>text};}catch{return {ok:false,status:404};}}});}
const observation=id=>({id,game_id:'azul',date:'2026-12-31',players:2});
const aggregate={source:'plays',operation:'count'};
test('repository context preserves existing authoring client, identity and staged records',async()=>{
 const client=source(),ctx=repositoryProjectContext({client,projectURL:base});
 assert.equal(ctx.authoring,client);assert.equal(ctx.identity,base.href);assert.equal(ctx.capabilities.recordWrites,'staged');assert.equal(ctx.capabilities.structure,'staged');assert.equal(ctx.records.stageFile,undefined);assert.ok(Object.isFrozen(ctx.capabilities));assert.deepEqual(client.changes(),[]);
 await ctx.records.add('plays',observation('repo-context'));assert.equal(client.changes().length,1);assert.equal((await client.get('plays','repo-context')).players,2);assert.deepEqual(await runAggregate(ctx.records,aggregate),await runAggregate(client,aggregate));
 assert.throws(()=>repositoryProjectContext({client,projectURL:'https://u:p@example.test/project/'}),/project root/);assert.throws(()=>repositoryProjectContext({client:{},projectURL:base}),/requires/);
});
test('device context uses the same record contract without Git, schema writes or implicit sync',async()=>{
 const client=source(),repo=repositoryProjectContext({client,projectURL:base}),config=await client.config(),names=Object.keys(config.strings),schemas=Object.fromEntries(await Promise.all(names.map(async n=>[n,await client.schema(n)]))),records=Object.fromEntries(await Promise.all(names.map(async n=>[n,await client.get(n)])));
 const weavePath=config.weaves||'fabric/weaves/saved.yaml',definitions={[weavePath]:'[]'},indexedDB=indexedDBModel(),projectKey='context-fixture';
 const p=await openDeviceProject({scope:{querySelectorAll:()=>[]},projectKey,config,schemas,records,definitions,indexedDB});
 try{const writes=indexedDB.commits,ctx=await deviceProjectContext({project:p,projectKey});assert.equal(indexedDB.commits,writes);assert.equal(ctx.identity,projectKey);assert.equal(ctx.authoring,null);assert.equal(ctx.capabilities.structure,'unavailable');assert.equal(ctx.capabilities.definitions,'read-only');assert.equal(ctx.capabilities.publication,'unavailable');assert.equal(ctx.records.commitSync,undefined);assert.equal(ctx.records.stageFile,undefined);assert.equal(ctx.records.setSchema,undefined);assert.deepEqual(await runAggregate(ctx.records,aggregate),await runAggregate(repo.records,aggregate));assert.equal(await ctx.readDefinition(weavePath),'[]');await assert.rejects(ctx.readDefinition('knott.yaml'),/cannot read repository files/);
 await assert.rejects(deviceProjectContext({project:p,projectKey:'wrong'}),/identity/);await ctx.records.add('plays',observation('device-context'));assert.equal(await repo.records.get('plays','device-context'),null);assert.deepEqual(client.changes(),[]);const backup=await inspectDeviceBackup(await ctx.exportBackup());assert.equal(backup.snapshot.projectKey,projectKey);assert.ok(backup.snapshot.records.plays.some(r=>r.id==='device-context'));assert.ok(!Object.hasOwn(backup.snapshot,'_sync'));assert.equal(typeof ctx.synchronise,'function');
 }finally{p.close();}
});
