import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,writeFile,readFile,rm,stat,mkdir,copyFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {get as httpGet} from 'node:http';
import {spawnSync} from 'node:child_process';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {openAuthoringFixture} from './device-authoring-fixture.js';
import {indexedDBModel} from './fixtures/indexeddb-model.js';
import {exportFabricPublication,inspectFabricPublication,openPublishedFabricProject} from '../core/fabric-publication.js';
import {reviewFabric,publishFabric} from '../fabric-publication.mjs';
import {verifyApplication} from '../applications.mjs';
import {openLocalApplicationFabric} from '../core/local-application-fabric.js';
import {parse,stringify} from '../core/yaml.js';
import {createDevServer} from '../dev.mjs';
import {offlineShellPlan} from '../core/offline-shell.js';
import {deviceShellAssets} from './device-shell-graph.js';
const locks={request:(_name,_options,fn)=>fn()};
const defPath='fabric/weaves/saved.yaml';
const counter={id:'count',name:'Count',type:'counter',source:'observations'};
const page={id:'entry',title:'Entry',path:'entry',type:'composed',source:{},components:[{kind:'weave',id:'count',region:'main'}]};
async function fixture(){const indexedDB=indexedDBModel();let ctx=await openAuthoringFixture({indexedDB,locks});await ctx.definitionAuthoring.saveDefinition(defPath,stringify([counter]),{expected:null});const current=await ctx.compositionAuthoring.readFile('knott.yaml');await ctx.composition.apply(await ctx.composition.review(stringify({...parse(current),fabric:{pages:[page]}}),current));ctx.close();ctx=await openAuthoringFixture({indexedDB,locks});const backup=await ctx.exportBackup();ctx.close();return {backup,definitions:await exportFabricPublication(backup)};}
test('publication exports definitions and no record payload or provenance; unsupported Pages refuse',async()=>{
 const {backup,definitions}=await fixture();const source=JSON.parse(backup),output=await inspectFabricPublication(definitions);assert.equal(source.snapshot.records.observations.length,1);assert.equal(output.snapshot.revision,0);assert.deepEqual(output.snapshot.records,{observations:[],categories:[]});assert.deepEqual(output.snapshot.schemas,source.snapshot.schemas);assert.deepEqual(output.definitions,source.definitions);assert.equal(output.plan.initial,'entry');assert.ok(!definitions.includes('Fictional sample'));await assert.rejects(inspectFabricPublication(backup),/Export application definitions/);
 source.snapshot.config.fabric.pages=[{id:'collection',title:'Collection',path:'collection',type:'collection',source:{string:'observations'}}];await assert.rejects(exportFabricPublication(JSON.stringify(source)),/supported Page/);
});
test('checked independent local package, exact offline assets, identity and atomic seed/reopen',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'knott-fabric-publication-'));try{
 const {definitions}=await fixture(),file=join(dir,'definitions.json'),dest=join(dir,'App');await writeFile(file,definitions);const review=await reviewFabric(file,'Sample Fabric');assert.equal(review.records,0);assert.equal(review.pages[0].id,'entry');await assert.rejects(publishFabric(file,'Sample Fabric',dest,'bad'),/Review token/);await assert.rejects(stat(dest),{code:'ENOENT'});
 const {manifest,projectKey}=await publishFabric(file,'Sample Fabric',dest,review.reviewToken);assert.equal((await verifyApplication(dest)).valid,true);assert.ok(!manifest.files.some(f=>f.path.startsWith('data/')||f.path.startsWith('knott/tests/')||f.path.endsWith('.yaml')));await assert.rejects(publishFabric(file,'Sample Fabric',dest,review.reviewToken),{code:'EEXIST'});
 const base=join(dest,'knott/apps/fabric'),seed=await readFile(join(base,'seed.json'),'utf8');const seedData=await inspectFabricPublication(seed);assert.equal(seedData.snapshot.projectKey,projectKey);const indexedDB=indexedDBModel();let loads=0;const open=()=>openPublishedFabricProject({projectKey,indexedDB,locks,loadSeed:async()=>{loads++;return seed;}});
 // First use failure leaves no partial snapshot or definitions.
 indexedDB.failWrite();await assert.rejects(open(),/Quota exceeded/);let ctx=await open();assert.equal(loads,2);assert.deepEqual(await ctx.records.get('observations'),[]);assert.equal(await ctx.readDefinition(defPath),seedData.definitions[defPath]);await ctx.records.add('categories',{id:'category',name:'Local category'});await ctx.records.add('observations',{title:'Local observation',date:'2026-12-31',value:27,category:'category'});const saved=await ctx.readDefinition(defPath);await ctx.definitionAuthoring.saveDefinition(defPath,stringify([{...counter,name:'Local count'}]),{expected:saved});ctx.close();ctx=await open();assert.equal(loads,2);assert.equal((await ctx.records.get('observations'))[0].value,27);assert.match(await ctx.readDefinition(defPath),/Local count/);const app=await openLocalApplicationFabric(ctx,{locks});assert.equal(app.plan.initial,'entry');app.close();
 const {assets,version}=await import(pathToFileURL(join(base,'shell-assets.js')).href);const scope=pathToFileURL(base+'/');const roots=['./','index.html','manifest.webmanifest','icon-192.png','icon-512.png','app.js?v=1.6.0-alpha.4.3','../../../fabric/style.css','../../../fabric/weaves/style.css?v=1.2.0','../../../fabric/weaves/chain.css?v=04.20.7'];assert.deepEqual(assets,await deviceShellAssets({scope,roots,projectRoot:pathToFileURL(dest+'/')}));
 const server=await createDevServer({root:dest});await new Promise(r=>server.listen(0,'127.0.0.1',r));try{const origin=`http://127.0.0.1:${server.address().port}`,plan=offlineShellPlan({scope:origin+'/knott/apps/fabric/',assets,version});for(const url of plan.urls){const res=await fetch(url,{redirect:'error'});assert.equal(res.status,200,url);await res.arrayBuffer();}assert.ok(plan.urls.every(u=>!u.endsWith('seed.json')&&!u.includes('/knott/index.html')));const wb=await fetch(origin+'/knott/?context=application');assert.match(await wb.text(),/data-knott-application="true"/);assert.equal((await fetch(origin+'/data/strings/observations.yaml')).status,404);assert.equal(await new Promise((resolve,reject)=>{httpGet(origin+'/knott/apps/fabric/seed.json',{headers:{Host:'example.test'}},res=>{res.resume();resolve(res.statusCode);}).on('error',reject);}),403);}finally{await new Promise(r=>server.close(r));}
 // Exercise the actual existing controller in the generated package, not just
 // its HTML. Copy the test harness only after manifest/HTTP checks; it is never published.
 await mkdir(join(dest,'knott/tests/fixtures'),{recursive:true});
 await copyFile(new URL('./workbench.test.js',import.meta.url),join(dest,'knott/tests/workbench.test.js'));
 await copyFile(new URL('./fixtures/indexeddb-model.js',import.meta.url),join(dest,'knott/tests/fixtures/indexeddb-model.js'));
 const ui=spawnSync(process.execPath,[join(dest,'knott/tests/workbench.test.js')],{env:{...process.env,KNOTT_TEST_PUBLISHED_UI:'1'},encoding:'utf8',timeout:15000});assert.equal(ui.status,0,ui.stdout+'\n'+ui.stderr);
 await assert.rejects(publishFabric(file,'Changed name',join(dir,'Other'),review.reviewToken),/Review token/);
 }finally{await rm(dir,{recursive:true,force:true});}
});
