import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm,stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {openDeviceRecordAdapter,validateCompleteDeviceSnapshot} from '../core/device-record-adapter.js';
import {exportDeviceBackup,inspectDeviceBackup} from '../core/device-backup.js';
import {exportFabricPublication,inspectFabricPublication,openPublishedFabricProject} from '../core/fabric-publication.js';
import {reviewFabric,publishFabric} from '../fabric-publication.mjs';
import {reviewSequenceConflicts,resolveSequenceConflicts} from '../core/sequence-review.js';
import {reviewSequenceBackups,resolveSequenceBackups} from '../sequence-recovery.mjs';
import {reviewKnotRemoval,removalWarnings} from '../workbench/knot-removal-review.js';
import {resolveFormation} from '../core/formation.js';
import {reconcileSnapshots} from '../core/device-sync.js';
import {indexedDBModel} from './fixtures/indexeddb-model.js';
import {stringify} from '../core/yaml.js';
const schemas={categories:{fields:[{name:'title',type:'text'}]},profiles:{fields:[{name:'title',type:'text'},{name:'category',type:'reference',string:'categories',required:true},{name:'capacity',type:'number'},{name:'definition',type:'formation'}]},entries:{fields:[{name:'title',type:'text'},{name:'profile',type:'reference',string:'profiles',required:true},{name:'session',type:'incrementing',required:true,sequence:{scope:'profile',start:1,step:1,reuse:true}},{name:'state',type:'formation',formationSource:'profile.definition',required:true}]}};
const config={strings:Object.fromEntries(Object.keys(schemas).map(n=>[n,{label:n,schema:`data/schemas/${n}.yaml`,data:`data/strings/${n}.yaml`}])),fabric:{pages:[{id:'entry',title:'Entry',path:'entry',type:'composed',source:{},components:[{kind:'weave',id:'record-state',region:'main'}]}]}};
const definition=[{id:'items',label:'Items',repeat:true,bindings:{maxItems:'capacity'},fields:[{name:'score',label:'Score',type:'number'},{name:'category',label:'Category',type:'reference',string:'categories'}]}];
const records={categories:[{id:'c',title:'Public category'},{id:'hidden',title:'PRIVATE CATEGORY'}],profiles:[{id:'p',title:'Sample profile',category:'c',capacity:2,definition},{id:'secret',title:'PRIVATE PROFILE',category:'hidden',capacity:1,definition}],entries:[]};
const definitions={'fabric/weaves/saved.yaml':stringify([{id:'record-state',name:'Record state',type:'form',source:'entries',fields:['title','profile','session','state']}])};
const open=()=>openDeviceRecordAdapter({projectKey:'integrity',config,schemas,records,indexedDB:indexedDBModel()});
const backup=s=>exportDeviceBackup({kind:'device',exportSnapshot:async()=>s},{definitions});
async function draft(client,title,group,score){const row={title,profile:'p',session:group?{allocate:'reuse',group}:{allocate:'new'}};row.state={...await resolveFormation(schemas.entries.fields[3],schemas.entries,row,n=>client.get(n),n=>client.schema(n),await client.get('entries')),values:{items:[{id:'item',score,category:'c'}]}};return client.add('entries',row);}
test('explicit publication seed retains complete selected definitions and dependencies, not private entries or provenance',async()=>{
 const source=await open(),dir=await mkdtemp(join(tmpdir(),'knott-selection-'));try{
 await draft(source,'PRIVATE ENTRY',null,0);const text=await backup(await source.exportSnapshot());
 await assert.rejects(exportFabricPublication(text,{selection:[{string:'profiles',id:'p'}]}),/incomplete|invalid/);
 for(const selection of [[{string:'profiles',id:'no'}],[{string:'profiles',id:'p'},{string:'profiles',id:'p'}],[{string:'profiles',id:'p',extra:true}]])await assert.rejects(exportFabricPublication(text,{selection}),/selected Knot/);
 const selection=[{string:'profiles',id:'p'},{string:'categories',id:'c'}];const empty=await inspectFabricPublication(await exportFabricPublication(text));assert.equal(empty.snapshot.records.profiles.length,0);
 const selected=await exportFabricPublication(text,{selection}),parsed=await inspectFabricPublication(selected);assert.deepEqual(parsed.snapshot.records,{categories:[records.categories[0]],profiles:[records.profiles[0]],entries:[]});assert.deepEqual(parsed.snapshot.provenance,[]);assert.ok(!selected.includes('PRIVATE'));
 const file=join(dir,'selected.json'),sourceFile=join(dir,'source.json'),selectionFile=join(dir,'selection.json'),dest=join(dir,'App');await writeFile(sourceFile,text);await writeFile(selectionFile,JSON.stringify(selection));
 const cli=spawnSync(process.execPath,['knott/applications.mjs','select-fabric',sourceFile,selectionFile,file],{encoding:'utf8'});assert.equal(cli.status,0,cli.stderr);assert.equal(await readFile(file,'utf8'),selected);
 const review=await reviewFabric(file,'Selected Fabric');assert.equal(review.records,2);assert.deepEqual(review.selected,[{string:'categories',id:'c'},{string:'profiles',id:'p'}]);
 const result=await publishFabric(file,'Selected Fabric',dest,review.reviewToken);const seed=await readFile(join(dest,'knott/apps/fabric/seed.json'),'utf8');assert.ok(!seed.includes('PRIVATE'));assert.equal(result.records,2);
 const indexedDB=indexedDBModel(),projectKey=result.projectKey,locks={request:(_n,_o,fn)=>fn()};let ctx=await openPublishedFabricProject({projectKey,indexedDB,locks,loadSeed:async()=>seed});
 const saved=await draft(ctx.records,'Local entry',null,0);assert.equal(saved.state.values.items[0].score,0);ctx.close();ctx=await openPublishedFabricProject({projectKey,indexedDB,locks,loadSeed:async()=>{throw Error('Should not read seed twice');}});assert.equal((await ctx.records.get('entries')).length,1);ctx.close();assert.equal((await source.get('entries')).length,1);
 }finally{source.close();await rm(dir,{recursive:true,force:true});}
});
test('sequence review keeps every independent entry, permits explicit combine or separate and never writes inputs',async()=>{
 const a=await open(),b=await open();try{const base=await a.exportSnapshot();const one=await draft(a,'Local',null,0);const two=await draft(b,'Incoming',null,2);await draft(b,'Incoming continuation',two.session.group,3);const local=await a.exportSnapshot(),incoming=await b.exportSnapshot(),original=structuredClone([base,local,incoming]);
 await assert.rejects(reconcileSnapshots(base,local,incoming),{code:'SYNC_CONFLICT'});const [conflict]=await reviewSequenceConflicts(base,local,incoming);assert.equal(conflict.number,1);assert.equal(conflict.canCombine,true);assert.equal(conflict.separateNumber,2);assert.equal(conflict.incoming.ids.length,2);
 for(const action of ['combine','separate']){const {snapshot}=await resolveSequenceConflicts(base,local,incoming,[{id:conflict.id,action}]);await validateCompleteDeviceSnapshot(snapshot);assert.equal(snapshot.records.entries.length,3);assert.equal(snapshot.records.entries.find(r=>r.id===one.id).session.number,1);for(const r of incoming.records.entries){const after=snapshot.records.entries.find(x=>x.id===r.id);assert.deepEqual(after.state,r.state);assert.equal(after.session.number,action==='combine'?1:2);assert.equal(after.session.group,action==='combine'?one.session.group:two.session.group);}}
 await assert.rejects(resolveSequenceConflicts(base,local,incoming,[]),/every conflict/);assert.deepEqual([base,local,incoming],original);
 const dir=await mkdtemp(join(tmpdir(),'knott-recovery-'));try{const files=['base','local','incoming'].map(n=>join(dir,n+'.json'));for(let i=0;i<3;i++)await writeFile(files[i],await backup(original[i]));const review=await reviewSequenceBackups(...files),decision=join(dir,'decision.json'),output=join(dir,'recovered.json');await writeFile(decision,JSON.stringify([{id:review.conflicts[0].id,action:'separate'}]));await assert.rejects(resolveSequenceBackups(files,decision,output,'wrong'),/Review token/);await assert.rejects(stat(output),{code:'ENOENT'});await resolveSequenceBackups(files,decision,output,review.reviewToken);assert.equal((await inspectDeviceBackup(await readFile(output,'utf8'))).snapshot.records.entries.length,3);await assert.rejects(resolveSequenceBackups(files,decision,output,review.reviewToken),{code:'EEXIST'});for(let i=0;i<3;i++)assert.deepEqual((await inspectDeviceBackup(await readFile(files[i],'utf8'))).snapshot,original[i]);}finally{await rm(dir,{recursive:true,force:true});}
 }finally{a.close();b.close();}
});
test('combining incompatible retained formations refuses, separating preserves both; ordinary record conflicts are not resolved',async()=>{
 const a=await open(),b=await open();try{const base=await a.exportSnapshot();await draft(a,'Local',null,1);await b.update('profiles','p',{capacity:3});await draft(b,'Incoming',null,2);const local=await a.exportSnapshot(),incoming=await b.exportSnapshot();const [c]=await reviewSequenceConflicts(base,local,incoming);assert.equal(c.canCombine,false);assert.match(c.combineReason,/violate|conflict/);await assert.rejects(resolveSequenceConflicts(base,local,incoming,[{id:c.id,action:'combine'}]),/violate|conflict/);const {snapshot}=await resolveSequenceConflicts(base,local,incoming,[{id:c.id,action:'separate'}]);assert.deepEqual(snapshot.records.entries.map(r=>r.state.groups[0].maxItems).sort(),[2,3]);await a.update('profiles','p',{capacity:4});await assert.rejects(reviewSequenceConflicts(base,await a.exportSnapshot(),incoming),{code:'SYNC_CONFLICT'});}finally{a.close();b.close();}
});
test('deletion review reports direct and repeated historical References, and only last grouping members',async()=>{
 const client=await open();try{const a=await draft(client,'First',null,0),b=await draft(client,'Second',a.session.group,1);const refs=await reviewKnotRemoval(client,'categories',['c']);assert.deepEqual(refs.references.map(r=>r.field).sort(),['category','state.items.category','state.items.category']);assert.match(removalWarnings(refs)[0],/3 stored Reference/);assert.equal((await reviewKnotRemoval(client,'entries',[a.id])).groups.length,0);assert.equal((await reviewKnotRemoval(client,'entries',[a.id,b.id])).groups[0].number,1);await assert.rejects(client.remove('categories','c'));assert.equal((await client.get('categories')).length,2);}finally{client.close();}
});
