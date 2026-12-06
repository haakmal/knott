// Native-like form events and schema/core integration; browser layout is separate.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createKnott} from '../core/knott.js';
import {parse, stringify} from '../core/yaml.js';
import {validateWeave, mountWeave, mountWeaves, generateSnippet} from '../../fabric/weaves/runtime.js';

export class InputElement {
  constructor(tag, ownerDocument) { this.tagName=tag.toUpperCase(); this.ownerDocument=ownerDocument; this.children=[]; this.dataset={}; this.attributes={}; this.events=new Map(); this._text=''; this._value=''; this.className=''; this.checked=false; this.hidden=false; this.disabled=false; }
  set textContent(value) { this._text=String(value); this.children=[]; }
  get textContent() { return this._text+this.children.map(node=>node.textContent).join(''); }
  set value(value) { this._value=String(value); }
  get value() { return this._value; }
  append(...nodes) { this.children.push(...nodes); }
  replaceChildren(...nodes) { this._text=''; this.children=[]; this.append(...nodes); }
  setAttribute(name,value) { this.attributes[name]=String(value); }
  matches(selector) {
    if(selector==='[data-knott-weave]')return Object.hasOwn(this.dataset,'knottWeave');
    if(selector==='script[data-knott-config]')return this.tagName==='SCRIPT'&&Object.hasOwn(this.attributes,'data-knott-config');
    if(selector.startsWith('.'))return this.className.split(' ').includes(selector.slice(1));
    return this.tagName===selector.toUpperCase();
  }
  querySelectorAll(selector) { const values=this.children.flatMap(node=>[...(node.matches(selector)?[node]:[]),...node.querySelectorAll(selector)]); return {length:values.length,[Symbol.iterator]:()=>values[Symbol.iterator](),forEach:fn=>values.forEach(fn)}; }
  querySelector(selector) { return [...this.querySelectorAll(selector)][0]||null; }
  addEventListener(type,listener) { const listeners=this.events.get(type)||new Set();listeners.add(listener);this.events.set(type,listeners); }
  removeEventListener(type,listener) { this.events.get(type)?.delete(listener); }
  async fire(type) { const event={target:this,defaultPrevented:false,preventDefault(){this.defaultPrevented=true;}}; for(const listener of this.events.get(type)||[])await listener(event); return event; }
}
export const inputDocument={createElement(tag){return new InputElement(tag,inputDocument);}};
const root=()=>inputDocument.createElement('section');
const base=new URL('https://example.test/collection/');
const fixtures=new URL('./fixtures/project/',import.meta.url);
const paths=['knott.yaml','data/schemas/games.yaml','data/schemas/plays.yaml','data/strings/games.yaml','data/strings/plays.yaml','fabric/weaves/saved.yaml'];
export async function inputProject() {
  const files=new Map(await Promise.all(paths.map(async path=>[path,await readFile(new URL(path,fixtures),'utf8')])));
  const storageData=new Map(); let fail=false;
  const storage={getItem:key=>storageData.get(key)??null,setItem:(key,value)=>{if(fail)throw new Error('Quota');storageData.set(key,value);},removeItem:key=>storageData.delete(key)};
  const fetcher=async url=>{const path=new URL(url).pathname.slice(base.pathname.length);return {ok:files.has(path),status:files.has(path)?200:404,text:async()=>files.get(path)||''};};
  const create=(options={})=>createKnott({base,fetcher,storage,...options});
  return {files,create,store:create(),storage,storageData,failStorage(value){fail=value;}};
}
const control=(node,name)=>['input','select','textarea'].flatMap(tag=>[...node.querySelectorAll(tag)]).find(item=>item.name===name);
const button=(node,text)=>[...node.querySelectorAll('button')].find(item=>item.textContent===text);
const message=node=>node.querySelector('.knott-weave-status').textContent;
async function enter(node,name,value) { const input=control(node,name); assert.ok(input,`Missing field ${name}`); if(input.type==='checkbox')input.checked=value;else input.value=value;await input.fire('input'); }
const submit=node=>node.querySelector('form').fire('submit');
async function until(predicate) { for(let i=0;i<100;i++){if(predicate())return;await new Promise(resolve=>setTimeout(resolve,2));}assert.fail('State did not settle'); }
const createConfig={type:'form',source:'plays',name:'Log a play'};

test('input configurations validate selected fields, actions and omitted required defaults',()=>{
  const schema={fields:[{name:'title',type:'text',required:true},{name:'available',type:'boolean',required:true,default:false}]};
  assert.equal(validateWeave({type:'form',source:'games',fields:['title']},schema).type,'form');
  assert.throws(()=>validateWeave({type:'form',source:'games',fields:['available']},schema),/Include title/);
  assert.throws(()=>validateWeave({type:'form',source:'games',fields:[]},schema),/at least one/);
  assert.throws(()=>validateWeave({type:'form',source:'games',fields:['title','title']},schema),/duplicates/);
  assert.throws(()=>validateWeave({type:'form',source:'games',fields:['missing']},schema),/Input field not found/);
  assert.throws(()=>validateWeave({type:'form',source:'games',mode:'delete'},schema),/create or update/);
  assert.throws(()=>validateWeave({type:'form',source:'games',targetId:''},schema),/valid knot ID/);
  assert.equal(validateWeave({type:'form',source:'games',mode:'update',fields:['available']},schema).mode,'update');
  const inactive={type:'form',source:'games',fields:['title'],display:'removed_field',filters:[{field:'old_number',operator:'gte',value:null}]};
  assert.equal(validateWeave(inactive,schema),inactive);
  assert.throws(()=>validateWeave({...inactive,mode:'update'},schema),/Result field not found/);
  assert.throws(()=>validateWeave({...inactive,type:'filter'},schema),/Result field not found/);
  assert.match(generateSnippet({type:'form',source:'games'}),/mountWeaves\(document, \{ knott, writer: knott \}\)/);
});

test('a play form saves one typed, referenced draft and requires New entry before another create',async()=>{
  const {store,create}=await inputProject(),node=root(),count=(await store.get('plays')).length;
  const dispose=await mountWeave(node,{knott:create({storage:null}),writer:store,config:createConfig,basePath:'/collection/'});
  assert.equal(control(node,'game_id').querySelector('option').textContent,'Choose…');
  assert.ok([...control(node,'game_id').querySelectorAll('option')].some(option=>option.value==='azul'&&option.textContent==='Azul'));
  await enter(node,'game_id','azul');await enter(node,'date','2026-12-06');await enter(node,'players','3');
  await Promise.all([submit(node),submit(node)]);
  assert.equal((await store.get('plays')).length,count+1);
  const saved=(await store.get('plays')).at(-1); assert.equal(saved.game_id,'azul');assert.equal(saved.players,3);assert.equal(saved.date,'2026-12-06');
  assert.equal((await create().get('plays')).at(-1).id,saved.id);
  assert.equal((await create({storage:null}).get('plays')).length,count);
  assert.match(message(node),/Draft saved in this browser/);assert.equal(button(node,'Save draft').disabled,true);
  await submit(node);assert.equal((await store.get('plays')).length,count+1);
  assert.equal(node.querySelector('a').href,'/collection/knott/');
  await button(node,'New entry').fire('click');assert.equal(control(node,'date').value,'');assert.equal(button(node,'Save draft').disabled,false);
  dispose();assert.equal(node.textContent,'');
});

test('typed validation, invalid references and impossible dates keep form input without drafts',async()=>{
  const {store}=await inputProject(),node=root();await mountWeave(node,{knott:store,writer:store,config:createConfig});
  await submit(node);assert.match(message(node),/Game is required/);assert.equal(store.status().dirtyCount,0);
  await enter(node,'game_id','missing');await enter(node,'date','2026-12-06');await submit(node);
  assert.match(message(node),/referenced knot missing/);assert.equal(control(node,'game_id').value,'missing');
  await enter(node,'game_id','azul');await enter(node,'date','2026-02-30');await submit(node);assert.match(message(node),/valid calendar date/);
  await enter(node,'date','2026-12-06');await enter(node,'players','0');await submit(node);assert.match(message(node),/at least 1/);
  assert.equal(control(node,'players').value,'0');assert.equal(store.status().dirtyCount,0);
});

test('all existing field types round trip and required false booleans are valid',async()=>{
  const {files,create}=await inputProject(),manifest=parse(files.get('knott.yaml'));
  manifest.strings.entries={label:'Entries',data:'data/strings/entries.yaml',schema:'data/schemas/entries.yaml'};files.set('knott.yaml',stringify(manifest));files.set('data/strings/entries.yaml','[]\n');
  const fields=[{name:'title',type:'text',required:true},{name:'body',type:'markdown'},{name:'notes',type:'textarea'},{name:'website',type:'url'},{name:'image',type:'image'},{name:'category',type:'select',options:['A','B']},{name:'tags',type:'list'},{name:'active',type:'boolean',required:true},{name:'hidden_default',type:'number',required:true,default:4}];
  files.set('data/schemas/entries.yaml',stringify({fields}));const store=create(),node=root();
  await mountWeave(node,{knott:store,writer:store,config:{type:'form',source:'entries',fields:fields.slice(0,-1).map(field=>field.name)}});
  await enter(node,'title','<script>text</script>');await enter(node,'body','# Heading');await enter(node,'notes','One\nTwo');await enter(node,'website','https://example.test');await enter(node,'image','fabric/media/cover.jpg');await enter(node,'category','B');await enter(node,'tags',' first \n\nsecond');
  assert.equal(control(node,'active').required,false);await submit(node);
  const record=(await store.get('entries'))[0];assert.equal(record.active,false);assert.deepEqual(record.tags,['first','second']);assert.equal(record.hidden_default,4);assert.equal(record.title,'<script>text</script>');assert.equal(record.body,'# Heading');assert.equal(record.notes,'One\nTwo');assert.equal(record.website,'https://example.test');assert.equal(record.category,'B');assert.equal(record.image,'fabric/media/cover.jpg');assert.equal(node.querySelector('script'),null);
});

test('preview checks create and update input without calling add or update',async()=>{
  const {store}=await inputProject();let writes=0;
  const read={...store,add(){writes++;throw new Error('Unexpected write');},update(){writes++;throw new Error('Unexpected write');}};
  const node=root();await mountWeave(node,{knott:read,writer:()=>{throw new Error('Preview must not resolve writer');},preview:true,config:createConfig});
  await enter(node,'game_id','azul');await enter(node,'date','2026-12-06');await submit(node);
  assert.match(message(node),/Input is valid.*no draft was saved/);assert.equal(writes,0);assert.equal(store.status().dirtyCount,0);assert.equal(button(node,'Save draft'),undefined);assert.equal(button(node,'Check input').disabled,false);
  const edit=root();await mountWeave(edit,{knott:read,preview:true,config:{type:'form',source:'games',mode:'update',targetId:'azul',fields:['notes']}});
  await enter(edit,'notes','Preview notes');await submit(edit);assert.match(message(edit),/Input is valid/);assert.equal(writes,0);assert.notEqual((await store.get('games','azul')).notes,'Preview notes');
});

test('updates preserve hidden data and merge unrelated edits, then show the returned values',async()=>{
  const {store}=await inputProject();await store.update('games','azul',{slug:'azul-path',entryOnly:true,custom:{keep:7},notes:'Original'});
  const node=root();await mountWeave(node,{knott:store,writer:store,config:{type:'form',source:'games',mode:'update',targetId:'azul',fields:['notes','available']}});
  await enter(node,'notes','A new note');await store.update('games','azul',{available:false,min_players:2});
  await submit(node);assert.match(message(node),/Draft saved/);
  const record=await store.get('games','azul');assert.equal(record.notes,'A new note');assert.equal(record.available,false);assert.equal(record.min_players,2);assert.equal(record.id,'azul');assert.equal(record.slug,'azul-path');assert.equal(record.entryOnly,true);assert.deepEqual(record.custom,{keep:7});
  assert.equal(control(node,'available').checked,false);
  await enter(node,'available',true);await submit(node);assert.equal((await store.get('games','azul')).available,true);
});

test('successful update sync keeps a newly referenced ID selectable without replacing the field',async()=>{
  const {store}=await inputProject(),node=root();
  await mountWeave(node,{knott:store,writer:store,config:{type:'form',source:'plays',mode:'update',targetId:'play-01',fields:['game_id','date']}});
  const reference=control(node,'game_id');await enter(node,'date','2026-12-06');
  const added=await store.add('games',{title:'Added elsewhere'});
  await store.update('plays','play-01',{game_id:added.id});
  assert.ok(![...reference.querySelectorAll('option')].some(option=>option.value===added.id));
  await submit(node);assert.match(message(node),/Draft saved/);
  const saved=await store.get('plays','play-01');assert.equal(saved.game_id,added.id);assert.equal(saved.date,'2026-12-06');
  assert.equal(control(node,'game_id'),reference);assert.equal(reference.value,added.id);
  assert.ok([...reference.querySelectorAll('option')].some(option=>option.value===added.id));
  await button(node,'Refresh choices').fire('click');assert.equal(reference.value,added.id);
  assert.ok([...reference.querySelectorAll('option')].some(option=>option.value===added.id&&option.textContent==='Added elsewhere'));
});

test('a stale edit retains typed values and Reload entry explicitly retrieves the newer value',async()=>{
  const {store}=await inputProject(),node=root();await mountWeave(node,{knott:store,writer:store,config:{type:'form',source:'games',mode:'update',targetId:'azul',fields:['notes']}});
  await enter(node,'notes','My input');await store.update('games','azul',{notes:'Newer edit'});await submit(node);
  assert.match(message(node),/newer edit.*input is kept/);assert.equal(control(node,'notes').value,'My input');assert.equal((await store.get('games','azul')).notes,'Newer edit');
  await button(node,'Reload entry').fire('click');assert.equal(control(node,'notes').value,'Newer edit');
  await enter(node,'notes','Reconciled');await submit(node);assert.equal((await store.get('games','azul')).notes,'Reconciled');
});

test('update targets honour selected IDs and conditions and recheck eligibility at submit',async()=>{
  const {store}=await inputProject(),node=root();const config={type:'form',source:'games',mode:'update',fields:['notes'],selectedIds:['azul','wingspan'],filters:[{field:'available',operator:'eq',value:true}]};
  await mountWeave(node,{knott:store,writer:store,config});
  const target=control(node,'knott-entry');assert.deepEqual([...target.querySelectorAll('option')].map(option=>option.value),['','azul','wingspan']);assert.equal(button(node,'Save draft').disabled,true);
  target.value='azul';await target.fire('change');await enter(node,'notes','Should stay here');await store.update('games','azul',{available:false});await submit(node);
  assert.match(message(node),/no longer matches.*input is kept/);assert.equal(control(node,'notes').value,'Should stay here');assert.notEqual((await store.get('games','azul')).notes,'Should stay here');
  const missing=root();await mountWeave(missing,{knott:store,writer:store,config:{...config,targetId:'cascadia'}});assert.match(message(missing),/no longer available/);assert.equal(button(missing,'Save draft').disabled,true);
});

test('storage failures preserve input, permit a retry after recovery, and never accept memory-only writes',async()=>{
  const {store,failStorage,create}=await inputProject(),node=root();await mountWeave(node,{knott:store,writer:store,config:createConfig});
  await enter(node,'game_id','azul');await enter(node,'date','2026-12-06');failStorage(true);await submit(node);assert.match(message(node),/could not save/);assert.equal(control(node,'date').value,'2026-12-06');assert.equal(store.status().dirtyCount,0);
  failStorage(false);await submit(node);assert.match(message(node),/Draft saved/);assert.equal(store.status().storageAvailable,true);
  const volatile=create({storage:null}),blocked=root();await mountWeave(blocked,{knott:volatile,writer:volatile,config:createConfig});await enter(blocked,'game_id','azul');await enter(blocked,'date','2026-12-06');await submit(blocked);assert.match(message(blocked),/storage is unavailable/);assert.equal(volatile.status().dirtyCount,0);
  const missing=root();await mountWeave(missing,{knott:volatile,config:createConfig});assert.match(message(missing),/needs a draft writer/);assert.equal(button(missing,'Save draft').disabled,true);
});

test('saved forms keep typed input across unrelated data notifications and release their listeners',async()=>{
  const {store}=await inputProject();await store.stageFile('fabric/weaves/saved.yaml',stringify([{id:'input-notes',type:'form',source:'games',mode:'update',targetId:'azul',fields:['notes']}]))
  const node=root();node.dataset.knottWeave='input-notes';const dispose=await mountWeaves(node,{knott:store,writer:store});
  const input=control(node,'notes');await enter(node,'notes','Keep this while another draft changes');await store.update('games','wingspan',{notes:'Separate'});
  await new Promise(resolve=>setTimeout(resolve,10));assert.equal(control(node,'notes'),input);assert.equal(input.value,'Keep this while another draft changes');
  await submit(node);assert.match(message(node),/Draft saved/);await new Promise(resolve=>setTimeout(resolve,10));assert.equal(control(node,'notes'),input);
  dispose();assert.equal(input.events.get('input').size,0);assert.equal(node.textContent,'');assert.equal(node.dataset.knottMounted,undefined);
});

test('two forms share a lazy writer without overwriting each other’s edits',async()=>{
  const {store,create}=await inputProject(),a=root(),b=root(),reader=create({storage:null});let resolutions=0;
  const writer=()=>{resolutions++;return store;},config={type:'form',source:'games',mode:'update',targetId:'azul',fields:['notes']};
  await Promise.all([mountWeave(a,{knott:reader,writer,config}),mountWeave(b,{knott:reader,writer,config})]);
  await enter(a,'notes','First form');await enter(b,'notes','Second form');await submit(a);await submit(b);
  assert.equal(resolutions,2);assert.equal((await store.get('games','azul')).notes,'First form');assert.match(message(b),/newer edit/);assert.equal(control(b,'notes').value,'Second form');
});

test('Refresh choices picks up other form drafts without replacing typed fields or their baselines',async()=>{
  const {store}=await inputProject(),add=root(),play=root(),edit=root();
  await mountWeave(add,{knott:store,writer:store,config:{type:'form',source:'games',fields:['title']}});
  await mountWeave(play,{knott:store,writer:store,config:createConfig});
  await mountWeave(edit,{knott:store,writer:store,config:{type:'form',source:'games',mode:'update',fields:['notes'],filters:[{field:'available',operator:'eq',value:true}]}});
  const target=control(edit,'knott-entry');target.value='azul';await target.fire('change');await enter(edit,'notes','Typing while choices refresh');
  const notes=control(edit,'notes'),date=control(play,'date');await enter(play,'game_id','azul');await enter(play,'date','2026-12-06');await enter(play,'players','2');
  await enter(add,'title','New game');await submit(add);const added=(await store.get('games')).find(record=>record.title==='New game');
  assert.ok(added);assert.ok(![...control(play,'game_id').querySelectorAll('option')].some(option=>option.value===added.id));
  await button(play,'Refresh choices').fire('click');await button(edit,'Refresh choices').fire('click');
  assert.ok([...control(play,'game_id').querySelectorAll('option')].some(option=>option.value===added.id&&option.textContent==='New game'));
  assert.ok([...target.querySelectorAll('option')].some(option=>option.value===added.id));
  assert.equal(control(play,'date'),date);assert.equal(date.value,'2026-12-06');assert.equal(control(play,'game_id').value,'azul');assert.equal(control(edit,'notes'),notes);assert.equal(notes.value,'Typing while choices refresh');
  await store.update('games','azul',{notes:'Changed elsewhere',available:false});await button(edit,'Refresh choices').fire('click');
  assert.equal(target.value,'azul');assert.ok([...target.querySelectorAll('option')].some(option=>option.value==='azul'&&option.textContent.endsWith('— unavailable')));
  await submit(edit);assert.match(message(edit),/no longer matches/);assert.equal(notes.value,'Typing while choices refresh');
  await enter(play,'game_id',added.id);await submit(play);assert.equal((await store.get('plays')).at(-1).game_id,added.id);
});

test('a changed saved form configuration replaces the old form while the same configuration preserves it',async()=>{
  const {store}=await inputProject(),config={id:'input-notes',type:'form',source:'games',mode:'update',targetId:'azul',fields:['notes']};
  await store.stageFile('fabric/weaves/saved.yaml',stringify([config]));const node=root();node.dataset.knottWeave=config.id;const dispose=await mountWeaves(node,{knott:store,writer:store});
  const original=control(node,'notes');await store.stageFile('fabric/weaves/saved.yaml',stringify([{...config,fields:['available']}]))
  await until(()=>control(node,'available'));assert.equal(control(node,'notes'),undefined);assert.equal(original.events.get('input').size,0);dispose();
});
