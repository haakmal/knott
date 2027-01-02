import test from 'node:test';
import assert from 'node:assert/strict';
import {assertSchema,assertRecords} from '../core/validation.js';
import {assertBindingSchemas,resolveBoundField} from '../core/field-bindings.js';
import {createKnott} from '../core/knott.js';
import {openDeviceRecordAdapter,validateCompleteDeviceSnapshot} from '../core/device-record-adapter.js';
import {indexedDBModel} from './fixtures/indexeddb-model.js';
import {stringify} from '../core/yaml.js';
import {validateInputWeave} from '../../fabric/weaves/input-config.js';
import {openAuthoringFixture} from './device-authoring-fixture.js';
const profileSchema={fields:[{name:'title',type:'text',required:true},{name:'limit',type:'number',integer:true,min:0},{name:'choices',type:'list'}]};
const entrySchema={fields:[{name:'profile',type:'reference',string:'profiles',required:true},{name:'floor',type:'number'},{name:'value',type:'number',bindings:{min:'floor',max:'profile.limit'}},{name:'choice',type:'select',bindings:{options:'profile.choices'}},{name:'items',type:'structured-list',bindings:{maxItems:'profile.limit'},fields:[{name:'person',type:'text',required:true}]}]};
const profiles=[{id:'a',title:'A',limit:2,choices:['Red','Blue']},{id:'b',title:'B',limit:0,choices:['Green']}];
const entry={id:'entry',profile:'a',floor:0,value:2,choice:'Red',items:[{id:'one',person:'Alex'},{id:'two',person:'Sam'}]};
const schemas={profiles:profileSchema,entries:entrySchema};
const records={profiles,entries:[entry]};
const config={strings:Object.fromEntries(Object.keys(schemas).map(n=>[n,{label:n,schema:`data/schemas/${n}.yaml`,data:`data/strings/${n}.yaml`}]))};
const verify=record=>assertRecords([record],entrySchema,n=>records[n]);
test('typed Field bindings resolve fixed identities, numerical zero, choice lists and group cardinality',async()=>{
 assertSchema(entrySchema);await assertBindingSchemas(Object.keys(schemas),n=>schemas[n]);await verify(entry);
 const empty={...entry,profile:'b',value:0,choice:'Green',items:[]};await verify(empty);
 assert.equal(resolveBoundField(entrySchema.fields[2],entrySchema,empty,n=>records[n]).max,0);
 for(const [patch,pattern] of [[{value:3},/at most 2/],[{value:-1},/at least 0/],[{choice:'Green'},/options/],[{items:[...entry.items,{id:'three',person:'Pat'}]},/at most 2 items/],[{profile:'b'},/at most 0/],[{floor:3},/minimum exceeds maximum/],[{floor:null},/numerical limit/],[{profile:'missing'},/numerical limit/]])await assert.rejects(verify({...entry,...patch}),pattern);
 assert.deepEqual(records,{profiles,entries:[entry]});
});
test('schema binding paths are explicit and typed even in an empty String',async()=>{
 for(const edit of [s=>s.fields[2].bindings.min='value',s=>s.fields[2].bindings.min='profile.limit.more',s=>s.fields[2].bindings.min='profile.constructor',s=>s.fields[2].bindings.min='profile',s=>s.fields[2].max=10,s=>s.fields[2].bindings.default='floor',s=>s.fields[1].bindings={max:'value'},s=>s.fields[4].fields[0].bindings={max:'floor'},s=>s.fields[4].minItems=-1]){const s=structuredClone(entrySchema);edit(s);assert.throws(()=>assertSchema(s));}
 for(const path of ['profile.title','profile.missing']){const s=structuredClone(entrySchema);s.fields[2].bindings.max=path;assertSchema(s);await assert.rejects(assertBindingSchemas(['entries','profiles'],n=>n==='entries'?s:profileSchema),/number Field/);}
 assert.throws(()=>assertSchema({fields:[{name:'a',type:'number',bindings:{min:'b'}},{name:'b',type:'number',bindings:{max:'a'}}]}),/Circular/);
 const invalidOptions=structuredClone(profiles);invalidOptions[0].choices=['Red','Red'];await assert.rejects(assertRecords([entry],entrySchema,()=>invalidOptions),/distinct/);
 const badLimit=structuredClone(profiles);badLimit[0].limit=1.5;await assert.rejects(assertRecords([{...entry,value:1}],entrySchema,()=>badLimit),/numerical limit/);
});
test('fixed and bound cardinality validate empty lists and preserve conditional hidden fields',async()=>{
 const schema={fields:[{name:'active',type:'boolean'},{name:'minimum',type:'number'},{name:'items',type:'structured-list',bindings:{minItems:'minimum'},maxItems:3,visibleWhen:[{field:'active',operator:'eq',value:true}],fields:[{name:'text',type:'text'}]}]};
 await assertRecords([{id:'a',active:false}],schema,()=>[]);
 await assert.rejects(assertRecords([{id:'a',active:true,minimum:1,items:[]}],schema,()=>[]),/at least 1 items/);
 await assertRecords([{id:'a',active:true,minimum:1,items:[{id:'one',text:'x'}]}],schema,()=>[]);
 const fixed=structuredClone(schema);delete fixed.fields[2].bindings;fixed.fields[2].minItems=1;
 await assertRecords([{id:'a',active:false}],fixed,()=>[]);await assert.rejects(assertRecords([{id:'a',active:true}],fixed,()=>[]),/at least 1 items/);
});
test('device CAS rejects incompatible source changes and retains records, revisions and events',async()=>{
 const db=indexedDBModel(),a=await openDeviceRecordAdapter({projectKey:'bindings',config,schemas,records,indexedDB:db});const b=await openDeviceRecordAdapter({projectKey:'bindings',config,schemas,indexedDB:db});
 try{const before=await a.exportSnapshot(),events=[];a.subscribeRecordEvents(e=>events.push(e));const writes=db.commits;
 await assert.rejects(a.update('profiles','a',{limit:1}),/at most 1/);await assert.rejects(a.update('profiles','a',{choices:['Blue']}),/options/);await assert.rejects(a.add('entries',{...entry,id:'bad',value:3}),/at most 2/);assert.equal(db.commits,writes);assert.deepEqual(await a.exportSnapshot(),before);assert.deepEqual(events,[]);
 await a.update('profiles','a',{limit:3});await b.add('entries',{...entry,id:'valid',value:3});assert.equal((await a.get('entries','valid')).value,3);
 const snapshot=await a.exportSnapshot();await validateCompleteDeviceSnapshot(snapshot);const broken=structuredClone(snapshot);broken.records.profiles[0].limit=0;await assert.rejects(validateCompleteDeviceSnapshot(broken),/at most 0/);
 }finally{a.close();b.close();}
});
test('repository staging rejects invalid dependent data and schema edits without writing drafts',async()=>{
 const files={'knott.yaml':config};for(const [n,def] of Object.entries(config.strings)){files[def.schema]=schemas[n];files[def.data]=records[n];}
 const client=createKnott({base:'https://example.test/',storage:null,compiled:null,fetcher:async url=>{const key=new URL(url).pathname.slice(1);return Object.hasOwn(files,key)?{ok:true,text:async()=>stringify(files[key])}:{ok:false,status:404};}});
 await assert.rejects(client.update('profiles','a',{limit:1}),/at most 1/);assert.deepEqual(client.changes(),[]);
 const changed=structuredClone(profileSchema);changed.fields[1].type='text';await assert.rejects(client.setSchema('profiles',changed),/number Field|must be text/);assert.deepEqual(client.changes(),[]);
 await client.update('profiles','a',{limit:3});await client.add('entries',{...entry,id:'valid',value:3});assert.equal((await client.get('entries','valid')).value,3);
 const changes=client.changes();await assert.rejects(client.stageFile(config.strings.profiles.data,stringify([{...profiles[0],limit:1},profiles[1]])),/at most 1/);assert.deepEqual(client.changes(),changes);
});
test('local additive structure can author bindings and reopen with definitions preserved',async()=>{
 const db=indexedDBModel();let ctx=await openAuthoringFixture({indexedDB:db});
 try{await ctx.structure.apply(await ctx.structure.review({kind:'add-string',id:'profiles',label:'Profiles',fields:profileSchema.fields}));ctx.close();ctx=await openAuthoringFixture({indexedDB:db});await ctx.records.add('profiles',profiles[0]);
 const invalid=structuredClone(entrySchema);invalid.fields[2].bindings.max='profile.title';await assert.rejects(ctx.structure.review({kind:'add-string',id:'entries',label:'Entries',fields:invalid.fields}),/number Field/);
 await ctx.structure.apply(await ctx.structure.review({kind:'add-string',id:'entries',label:'Entries',fields:entrySchema.fields}));ctx.close();ctx=await openAuthoringFixture({indexedDB:db});await ctx.records.add('entries',entry);assert.deepEqual(await ctx.records.get('entries'),[entry]);assert.deepEqual((await ctx.records.schema('entries')).fields,entrySchema.fields);
 }finally{ctx.close();}
});
test('contextual create forms are accepted; compact controls remain refused',()=>{
 assert.doesNotThrow(()=>validateInputWeave({type:'input',source:'entries',control:'form',mode:'create',fields:['profile','value','choice']},entrySchema));
 assert.throws(()=>validateInputWeave({type:'input',source:'entries',control:'number',mode:'update',fields:['value']},entrySchema),/Contextual Fields/);
});
