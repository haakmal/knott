import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {openAuthoringFixture} from './device-authoring-fixture.js';
import {indexedDBModel} from './fixtures/indexeddb-model.js';
import {openLocalApplicationFabric,mountApplicationPage,applicationPagePlan} from '../core/local-application-fabric.js';
import {parse,stringify} from '../core/yaml.js';
import {chainPath} from '../core/chains.js';
import {inspectDeviceBackup} from '../core/device-backup.js';
import {assets,version} from './device-fabric/shell-assets.js';
import {applicationShellAssets} from './application-shell-graph.js';
import {offlineShellPlan,shellRequest} from '../core/offline-shell.js';
import {createDevServer} from '../dev.mjs';

// Simulate the native lock's exclusive ordering; real browser testing remains required.
function locksModel(){const queues=new Map();return {request(name,options,task){assert.equal(options.mode,'exclusive');const next=(queues.get(name)||Promise.resolve()).then(task);queues.set(name,next.catch(()=>{}));return next;}};}
const path='fabric/weaves/saved.yaml';
const count={id:'additional-count',name:'Additional count',type:'counter',source:'additional'};
const input={id:'additional-input',name:'Record additional',type:'form',source:'additional',fields:['value']};
const chain={id:'sample-chain',name:'Sample chain',stages:[{id:'count',name:'Count',kind:'read',weave:{type:'counter',source:'additional'},connections:{}}]};
const page={id:'entry',title:'Entry',path:'entry',type:'composed',source:{},components:[{kind:'weave',id:count.id,region:'after'},{kind:'weave',id:input.id,region:'main'}]};
const history={id:'history',title:'History',path:'history',type:'interaction',source:{},components:[{kind:'weave',id:count.id,region:'main'}]};
const chainPage={id:'chain',title:'Chain',path:'chain',type:'interaction',source:{},components:[{kind:'chain',id:chain.id,region:'main'}]};
const fabric={pages:[page,history,chainPage],navigation:[{label:'History',target:{kind:'page',id:'history'}},{label:'Entry',target:{kind:'page',id:'entry'}},{label:'Chain',target:{kind:'page',id:'chain'}}]};
async function setup(){const db=indexedDBModel(),locks=locksModel();let ctx=await openAuthoringFixture({indexedDB:db,locks});await ctx.structure.apply(await ctx.structure.review({kind:'add-string',id:'additional',label:'Additional',fields:[{name:'value',label:'Value',type:'number',required:true}]}));ctx.close();ctx=await openAuthoringFixture({indexedDB:db,locks});await ctx.definitionAuthoring.saveDefinition(path,stringify([count,input]),{expected:null});await ctx.definitionAuthoring.saveDefinition(chainPath,stringify([chain]),{expected:null});const raw=await ctx.compositionAuthoring.readFile('knott.yaml');await ctx.composition.apply(await ctx.composition.review(stringify({...parse(raw),fabric}),raw));ctx.close();return {db,locks,open:()=>openAuthoringFixture({indexedDB:db,locks})};}

// Minimal DOM harness, not browser conformance. Exercise the actual shared
// Weave renderer and native-like form submit rather than a mock record form.
class Element{
 constructor(tag,ownerDocument){this.tagName=tag.toUpperCase();this.ownerDocument=ownerDocument;this.children=[];this.dataset={};this.attributes={};this.events=new Map();this._text='';this._value='';this.className='';this.checked=false;this.hidden=false;this.disabled=false;}
 set textContent(v){this._text=String(v);this.children=[];}get textContent(){return this._text+this.children.map(n=>n.textContent).join('');}
 set value(v){this._value=String(v);}get value(){return this._value;}
 append(...nodes){this.children.push(...nodes);}replaceChildren(...nodes){this._text='';this.children=[];this.append(...nodes);}
 setAttribute(k,v){this.attributes[k]=String(v);}getAttribute(k){return this.attributes[k]??null;}
 matches(s){if(s==='[data-knott-weave]')return Object.hasOwn(this.dataset,'knottWeave');if(s==='[data-knott-chain]')return Object.hasOwn(this.dataset,'knottChain');if(s==='script[data-knott-config]')return this.tagName==='SCRIPT'&&Object.hasOwn(this.attributes,'data-knott-config');if(s.startsWith('.'))return this.className.split(' ').includes(s.slice(1));return this.tagName===s.toUpperCase();}
 querySelectorAll(s){return this.children.flatMap(n=>[...(n.matches(s)?[n]:[]),...n.querySelectorAll(s)]);}querySelector(s){return this.querySelectorAll(s)[0]||null;}
 addEventListener(k,fn){const set=this.events.get(k)||new Set();set.add(fn);this.events.set(k,set);}removeEventListener(k,fn){this.events.get(k)?.delete(fn);}
 async fire(k){for(const fn of this.events.get(k)||[])await fn({target:this,preventDefault(){}});}
}
const doc={createElement:t=>new Element(t,doc)};
async function until(predicate){for(let i=0;i<150;i++){if(predicate())return;await new Promise(r=>setTimeout(r,5));}assert.fail('Runtime did not settle.');}

test('authored Pages render saved Weaves and record into the same project, using the actual Input runtime',async()=>{
 const f=await setup(),ctx=await f.open(),before=await inspectDeviceBackup(await ctx.exportBackup()),app=await openLocalApplicationFabric(ctx,{locks:f.locks});
 assert.deepEqual(app.plan.navigation.map(n=>n.label),['History','Entry','Chain']);assert.equal(app.plan.initial,'history');assert.deepEqual(app.plan.routes[0].placements.map(c=>c.id),[input.id,count.id]);
 const root=doc.createElement('main');let stop=await mountApplicationPage(root,{application:app,pageId:'entry'});
 assert.deepEqual(root.children.map(n=>n.dataset.knottRegion),['before','main','after']);assert.equal(root.querySelector('.knott-weave-count').textContent,'0');
 const field=root.querySelectorAll('input').find(n=>n.name==='value');assert.ok(field);field.value='25';await field.fire('input');await root.querySelector('form').fire('submit');await until(()=>root.querySelector('.knott-weave-count')?.textContent==='1');
 const other=await f.open();const data=await other.records.get('additional');assert.equal(data.length,1);assert.equal(data[0].value,25);const after=await inspectDeviceBackup(await other.exportBackup());assert.deepEqual(after.definitions,before.definitions);assert.deepEqual(after.snapshot.config,before.snapshot.config);assert.deepEqual(after.snapshot.records.observations,before.snapshot.records.observations);assert.equal(after.snapshot.provenance.at(-1).origin,input.id);other.close();
 stop();assert.equal(root.children.length,0);stop=await mountApplicationPage(root,{application:app,pageId:'history'});assert.equal(root.querySelector('.knott-weave-count').textContent,'1');assert.equal(root.querySelector('form'),null);stop();app.close();
 const reopened=await f.open();assert.equal((await reopened.records.get('additional')).length,1);reopened.close();
});
test('saved definition changes are locked against application writes, and stale application writes refuse',async()=>{
 const f=await setup(),ctx=await f.open(),editor=await f.open(),app=await openLocalApplicationFabric(ctx,{locks:f.locks});
 const original=await editor.readDefinition(path);const changed=stringify([{...count,name:'Changed count'},input]);
 // Queue the edit first, then a write: the stale application must not save.
 const save=editor.definitionAuthoring.saveDefinition(path,changed,{expected:original});const write=app.client.add('additional',{value:10});assert.equal(app.pending,1);await save;await assert.rejects(write,/Saved definitions changed/);assert.equal(app.pending,0);assert.deepEqual(await editor.records.get('additional'),[]);
 await assert.rejects(app.client.readFile('knott.yaml'),/cannot read repository/);app.close();
 // Reverse ordering: an already issued record write completes before a definition save.
 const next=await f.open(),fresh=await openLocalApplicationFabric(next,{locks:f.locks});const record=fresh.client.add('additional',{value:11});const edit=editor.definitionAuthoring.saveDefinition(path,original,{expected:changed});assert.equal((await record).value,11);await edit;assert.equal((await editor.records.get('additional')).length,1);await assert.rejects(fresh.client.add('additional',{value:12}),/Saved definitions changed/);fresh.close();editor.close();
});
test('no Web Locks, unsupported Page types, external navigation and absent placements are handled explicitly',async()=>{
 const f=await setup(),ctx=await f.open(),app=await openLocalApplicationFabric(ctx,{locks:null});assert.equal(app.writable,false);await assert.rejects(app.client.add('additional',{value:10}),/Web Locks/);assert.deepEqual(await ctx.records.get('additional'),[]);
 const config=await ctx.records.config(),read=ctx.readDefinition;const source={id:'source',title:'Source',path:'source',type:'collection',source:{string:'additional'}};
 const plan=await applicationPagePlan({...config,fabric:{pages:[source,page],navigation:[{label:'Source',target:{kind:'page',id:'source'}},{label:'Other',target:{kind:'external',url:'https://example.test'}}]}},read);assert.match(plan.routes[0].unavailable,/Source Pages/);assert.equal(plan.navigation[1].id,null);assert.equal(plan.initial,'entry');
 await assert.rejects(applicationPagePlan({...config,fabric:{pages:[{...page,components:[{kind:'weave',id:'missing',region:'main'}]}]}},read),/missing weave/);
 const empty=await applicationPagePlan({...config,fabric:{pages:[]}},read);assert.equal(empty.initial,null);assert.deepEqual(empty.navigation,[]);
 const watch={id:'watch-chain',name:'Watch',stages:[{id:'watch',name:'Watch',kind:'watcher',weave:{type:'watcher',source:'additional',event:'created',valueField:'value'},connections:{}},{id:'write',name:'Write sample',kind:'action',weave:{type:'form',source:'observations',control:'button',values:{title:'Fictional',date:'2026-12-31',value:{context:'v'},category:'sample-category'}},connections:{v:{stage:'watch',port:'value'}}}]};
 const watched=await applicationPagePlan({...config,fabric:{pages:[{...chainPage,components:[{kind:'chain',id:watch.id,region:'main'}]}]}},async(p,o)=>p===chainPath?stringify([watch]):read(p,o));assert.match(watched.routes[0].unavailable,/Watcher Chains/);app.close();
});
test('Chain placements and Thread connections reuse existing attributes and page lifecycle',async()=>{
 const f=await setup(),ctx=await f.open(),app=await openLocalApplicationFabric(ctx,{locks:f.locks});const root=doc.createElement('main'),stops=[];
 const stop=await mountApplicationPage(root,{application:app,pageId:'chain',mountWeaveScope:async(_r,o)=>{assert.equal(o.knott,app.client);return ()=>stops.push('weaves');},mountChainScope:async(r,o)=>{assert.equal(r.querySelector('[data-knott-chain]').getAttribute('data-knott-chain'),chain.id);assert.equal(o.writer,app.client);return ()=>stops.push('chains');}});stop();stop();assert.deepEqual(stops,['chains','weaves']);assert.equal(root.children.length,0);app.close();
 const editor=await f.open(),raw=await editor.compositionAuthoring.readFile('knott.yaml'),config=parse(raw);const thread={id:'sample-thread',name:'Samples',source:'additional',filters:[{field:'value',operator:'gte',value:10}]};const connected={...history,thread:thread.id,components:[{...history.components[0],thread:true}]};await editor.composition.apply(await editor.composition.review(stringify({...config,fabric:{pages:[connected],threads:[thread]}}),raw));editor.close();
 const newCtx=await f.open(),next=await openLocalApplicationFabric(newCtx,{locks:f.locks});const clear=await mountApplicationPage(root,{application:next,pageId:'history'});assert.equal(root.querySelector('[data-knott-weave]').dataset.knottThread,thread.id);assert.equal(root.querySelector('.knott-weave-count').textContent,'0');clear();next.close();
});
test('offline Fabric shell is exact, static and served under its isolated scope',async()=>{
 assert.deepEqual(assets,await applicationShellAssets());const manifest=JSON.parse(await readFile(new URL('./device-fabric/manifest.webmanifest',import.meta.url),'utf8'));assert.equal(manifest.scope,'./');assert.equal(manifest.display,'standalone');
 const server=await createDevServer();await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));try{
 const origin=`http://127.0.0.1:${server.address().port}`,scope=origin+'/knott/tests/device-fabric/',plan=offlineShellPlan({scope,version,assets});for(const url of plan.urls){const response=await fetch(url,{redirect:'error'});assert.equal(response.status,200,url);await response.arrayBuffer();}
 assert.ok(plan.urls.every(u=>!u.includes('/data/')&&!u.includes('/api/')&&!u.includes('knott/index.html')));assert.equal(shellRequest(plan,{method:'GET',url:origin+'/knott/?context=device-test'}),false);assert.equal(shellRequest(plan,{method:'GET',url:scope+'?page=entry'}),false);assert.equal(shellRequest(plan,{method:'POST',url:scope}),false);
 }finally{await new Promise(resolve=>server.close(resolve));}
});
