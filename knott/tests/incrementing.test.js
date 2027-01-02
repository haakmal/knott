import test from 'node:test';
import assert from 'node:assert/strict';
import {assertSchema,assertRecords} from '../core/validation.js';
import {allocateSequences,nextSequence,sequenceGroups} from '../core/incrementing.js';
import {openDeviceRecordAdapter,validateCompleteDeviceSnapshot} from '../core/device-record-adapter.js';
import {indexedDBModel} from './fixtures/indexeddb-model.js';
import {createKnott} from '../core/knott.js';
import {stringify} from '../core/yaml.js';
import {reconcileSnapshots} from '../core/device-sync.js';
import {validateInputWeave} from '../../fabric/weaves/input-config.js';
import {openAuthoringFixture} from './device-authoring-fixture.js';
const schema={fields:[{name:'title',type:'text'},{name:'game',type:'reference',string:'games',required:true},{name:'session',type:'incrementing',required:true,sequence:{scope:'game',start:1,step:1,reuse:true}}]};
const schemas={games:{fields:[{name:'title',type:'text'}]},states:schema};
const config={strings:Object.fromEntries(Object.keys(schemas).map(n=>[n,{label:n,schema:`data/schemas/${n}.yaml`,data:`data/strings/${n}.yaml`}]))};
const records={games:[{id:'a',title:'A'},{id:'b',title:'B'}],states:[]};
const entry=(id,game='a',session={allocate:'new'})=>({id,title:id,game,session});
const reuse=group=>({allocate:'reuse',group});
const open=(db=indexedDBModel())=>openDeviceRecordAdapter({projectKey:'sequence',config,schemas,records,indexedDB:db});
test('sequence schema requires an explicit compatible scope and safe integer settings',()=>{
 assertSchema(schema);for(const patch of [{scope:'title'},{scope:'missing'},{start:-1},{step:0},{step:1.5},{reuse:'true'},{other:1}]){const s=structuredClone(schema);Object.assign(s.fields[2].sequence,patch);assert.throws(()=>assertSchema(s));}
 const s=structuredClone(schema);s.fields[2].default=1;assert.throws(()=>assertSchema(s));
 assert.throws(()=>assertSchema({fields:[{name:'rows',type:'structured-list',fields:[schema.fields[2]]}]}));
});
test('device sequence allocation, continuation, scoped numbering, edits and deletion',async()=>{
 const a=await open();try{
 const one=await a.add('states',entry('one'));const again=await a.add('states',entry('again','a',reuse(one.session.group)));assert.deepEqual(one.session,again.session);
 const two=await a.add('states',entry('two'));const b=await a.add('states',entry('b','b'));assert.equal(two.session.number,2);assert.equal(b.session.number,1);assert.notEqual(b.session.group,one.session.group);
 await a.update('states','one',{title:'edited'});assert.deepEqual((await a.get('states','one')).session,one.session);
 await assert.rejects(a.update('states','one',{game:'b'}),/read-only/);await assert.rejects(a.update('states','one',{session:two.session}),/read-only/);
 await a.remove('states','two');const replacement=await a.add('states',entry('replacement'));assert.equal(replacement.session.number,2);assert.notEqual(replacement.session.group,two.session.group);await assert.rejects(a.add('states',entry('stale','a',reuse(two.session.group))),/no longer exists/);
 await a.remove('states','one');assert.equal((await a.add('states',entry('more','a',reuse(again.session.group)))).session.number,1);
 await a.remove('states','again');await a.remove('states','more');assert.equal((await a.add('states',entry('third'))).session.number,3);
 await validateCompleteDeviceSnapshot(await a.exportSnapshot());
 }finally{a.close();}
});
test('concurrent same-device allocation retries against the committed records',async()=>{
 const db=indexedDBModel(),a=await open(db),b=await open(db);try{const result=await Promise.all([a.add('states',entry('a1')),b.add('states',entry('a2'))]);assert.deepEqual(result.map(r=>r.session.number).sort(),[1,2]);assert.equal((await a.get('states')).length,2);}finally{a.close();b.close();}
});
test('offline semantic conflicts cannot silently merge independent groups; intentional reuse can merge',async()=>{
 const a=await open(),b=await open();try{const base=await a.exportSnapshot();await a.add('states',entry('a1'));await b.add('states',entry('b1'));const local=await a.exportSnapshot(),remote=await b.exportSnapshot();await assert.rejects(reconcileSnapshots(base,local,remote),{code:'SYNC_CONFLICT'});assert.deepEqual(await a.exportSnapshot(),local);assert.deepEqual(await b.exportSnapshot(),remote);
 const same=structuredClone(remote);same.records.states[0].session=local.records.states[0].session;const merged=await reconcileSnapshots(base,local,same);assert.equal(merged.records.states.length,2);
 }finally{a.close();b.close();}
});
test('repository commits allocate from live staged rows and reject collisions or edits',async()=>{
 const files={'knott.yaml':config};for(const [n,def] of Object.entries(config.strings)){files[def.schema]=schemas[n];files[def.data]=records[n];}
 const client=createKnott({base:'https://example.test/',storage:null,compiled:null,fetcher:async url=>{const key=new URL(url).pathname.slice(1);return Object.hasOwn(files,key)?{ok:true,text:async()=>stringify(files[key])}:{ok:false,status:404};}});
 const one=await client.add('states',entry('one'));const two=await client.add('states',entry('two'));assert.equal(two.session.number,2);const same=await client.add('states',entry('same','a',reuse(one.session.group)));assert.deepEqual(same.session,one.session);
 const before=client.changes();await assert.rejects(client.stageFile(config.strings.states.data,stringify([...await client.get('states'),{...one,id:'collision',session:{number:1,group:'other'}}])),/sequence conflict/);await assert.rejects(client.update('states','one',{game:'b'}),/read-only/);assert.deepEqual(client.changes(),before);
 const changed=structuredClone(schema);changed.fields[2].sequence.scope=null;await assert.rejects(client.setSchema('states',changed),/configuration cannot change/);
 await client.remove('states','two');assert.equal((await client.add('states',entry('replacement'))).session.number,2);
});
test('String-scoped sequences support zero, positive steps and unique allocations',async()=>{
 const s=structuredClone(schema);s.fields[2].sequence={scope:null,start:0,step:5,reuse:false};const rows=[];for(const id of ['a','b'])rows.push(allocateSequences(s,rows,entry(id)));assert.deepEqual(rows.map(r=>r.session.number),[0,5]);await assertRecords(rows,s,()=>records.games);assert.throws(()=>allocateSequences(s,rows,entry('c','a',reuse(rows[0].session.group))));assert.equal(nextSequence(s.fields[2],sequenceGroups(s.fields[2],rows,{})),10);
 await assert.rejects(assertRecords([...rows,{...rows[0],id:'duplicate'}],s,()=>records.games),/conflict/);assert.throws(()=>validateInputWeave({type:'input',source:'states',control:'form',mode:'create',fields:['title','game']},s),/Incrementing Fields/);
});
test('local authoring reviews the new Field without changing old fixture records',async()=>{
 const db=indexedDBModel();let ctx=await openAuthoringFixture({indexedDB:db});try{const before=await ctx.records.get('observations');const fields=[{name:'title',type:'text'},{name:'session',type:'incrementing',sequence:{scope:null,start:1,step:1,reuse:true},required:true}];await ctx.structure.apply(await ctx.structure.review({kind:'add-string',id:'sessions',label:'Sessions',fields}));ctx.close();ctx=await openAuthoringFixture({indexedDB:db});const a=await ctx.records.add('sessions',{title:'A',session:{allocate:'new'}});assert.equal(a.session.number,1);assert.deepEqual(await ctx.records.get('observations'),before);}finally{ctx.close();}
});
