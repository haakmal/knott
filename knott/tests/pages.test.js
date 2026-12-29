import test from 'node:test';
import assert from 'node:assert/strict';
import {assertAuthoredPages,authoredPages,pageHref} from '../core/pages.js';
const config=()=>({strings:{games:{publish:{enabled:true,path:'games'}},notes:{}},fabric:{pages:[{id:'about',title:'About',path:'about',type:'content',source:{string:'notes',knot:'about'}}]}});
const records=name=>name==='games'?[{id:'azul'}]:[{id:'about',entryOnly:true}];
test('independent Page sources can be unpublished or entry-only',async()=>{const c=config();assert.equal((await assertAuthoredPages(c,records)).length,1);assert.equal(pageHref(c.fabric.pages[0],'/project/'),'/project/about/');});
test('Page routes reject unsafe paths, existing routes, and missing sources',async()=>{for(const path of ['','/about','../about','docs/about','a%2Fb','a//b']){const c=config();c.fabric.pages[0].path=path;assert.throws(()=>authoredPages(c),/Invalid or reserved/);}for(const path of ['games','games/azul']){const c=config();c.fabric.pages[0].path=path;await assert.rejects(assertAuthoredPages(c,records),/Duplicate/);}const c=config();c.fabric.pages[0].source.knot='missing';await assert.rejects(assertAuthoredPages(c,records),/missing Knot/);});
