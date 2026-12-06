// A dependency-free DOM harness for workbench controller regression tests.
// This exercises event handlers and data persistence, not browser layout.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
class Element {
  constructor(tag='div') { this.tagName=tag.toUpperCase();this.children=[];this.dataset={};this.attributes={};this.events={};this.value='';this.hidden=false;this.className='';this._text=''; }
  get textContent(){return this._text+this.children.map(c=>c.textContent).join('');}
  set textContent(v){this._text=String(v??'');this.children=[];}
  append(...nodes){for(const n of nodes){if(n instanceof Element){n.parent=this;this.children.push(n);}}}
  prepend(n){n.parent=this;this.children.unshift(n);}
  replaceChildren(...nodes){this.children=[];this._text='';this.append(...nodes);}
  replaceWith(n){const i=this.parent.children.indexOf(this);this.parent.children[i]=n;n.parent=this.parent;}
  setAttribute(k,v){this.attributes[k]=String(v);}
  removeAttribute(k){delete this.attributes[k];}
  addEventListener(k,fn){(this.events[k]??=[]).push(fn);}
  async fire(k){await this['on'+k]?.({target:this});for(const fn of this.events[k]||[])await fn({target:this,preventDefault(){}});}
  get classList(){return {toggle:(k,on)=>{const parts=new Set(this.className.split(' ').filter(Boolean));on?parts.add(k):parts.delete(k);this.className=[...parts].join(' ');},remove:k=>{this.className=this.className.split(' ').filter(x=>x!==k).join(' ');}};}
  querySelectorAll(query){const selectors=query.split(',').map(s=>s.trim());const matches=n=>selectors.some(s=>s[0]==='.'?n.className.split(' ').includes(s.slice(1)):s[0]==='#'?n.id===s.slice(1):n.tagName===s.toUpperCase());return this.children.flatMap(n=>[...(matches(n)?[n]:[]),...n.querySelectorAll(query)]);}
  querySelector(query){return this.querySelectorAll(query)[0]||null;}
  focus(){} reportValidity(){return true;}
}
const page=await readFile(new URL('../workbench/index.html',import.meta.url),'utf8');
const nodes=new Map([...page.matchAll(/<([a-z][\w-]*)\b[^>]*?\bid="([^"]+)"[^>]*>/g)].map(([,tag,id])=>{const node=new Element(tag);node.id=id;return [id,node];}));
const $=id=>nodes.get(id);
const theme={matches:true,listeners:[],addEventListener(k,fn){this.listeners.push(fn);},change(v){this.matches=v;this.listeners.forEach(fn=>fn());}};
const storage=new Map();let confirmAnswer=true;
globalThis.document={getElementById:$,createElement:tag=>new Element(tag),documentElement:new Element('html'),body:new Element('body'),querySelector:s=>s==='.top'?top: null,querySelectorAll:()=>[],addEventListener(){}};
const top=new Element('header');
globalThis.window={innerWidth:1200,addEventListener(){}};
globalThis.matchMedia=()=>theme;
globalThis.confirm=()=>confirmAnswer;
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)}});
globalThis.fetch=async url=>{try{const content=await readFile(url,'utf8');return {ok:true,status:200,text:async()=>content};}catch{return {ok:false,status:404,text:async()=>''};}};
const nativeTimeout=globalThis.setTimeout;globalThis.setTimeout=(fn,ms,...args)=>{const timer=nativeTimeout(fn,ms,...args);if(ms>=5000)timer.unref();return timer;};
await import('../workbench/workbench.js');
const {knott}=await import('../core/knott.js');
const click=async (root,text)=>{const b=root.querySelectorAll('button').find(b=>b.textContent===text);assert.ok(b,`Missing button: ${text}`);await b.fire('click');};
const record=async label=>{const b=$('records').querySelectorAll('button').find(b=>b.textContent.startsWith(label));assert.ok(b,`Missing row: ${label}`);await b.fire('click');};
const edit=async(name,value)=>{const n=$('detail').querySelectorAll('input,textarea,select').find(n=>n.name===name);assert.ok(n,`Missing field: ${name}`);n.value=value;await n.fire('input');};
const select=async(id,value)=>{$(id).value=value;await $(id).fire('change');};
await test('workspace starts with a string and no forced editor; automatic mode follows system',()=>{assert.equal($('strings').value,'games');assert.equal($('inspector').hidden,true);assert.equal(document.documentElement.dataset.theme,'dark');assert.equal($('commit').hidden,true);theme.change(false);assert.equal(document.documentElement.dataset.theme,'light');});
await test('closed inspector displays all schema columns; open inspector uses configured fields',async()=>{
  const headers=()=>$('records').querySelectorAll('th').map(x=>x.textContent);
  assert.deepEqual(headers(),['Title','Categories','Minimum players','Maximum players','Available','Notes']);
  await record('Azul');
  assert.deepEqual(headers(),['Title','Categories','Minimum players','Maximum players']);
  assert.equal($('inspector').hidden,false);
  await $('close').fire('click');
  assert.equal($('inspector').hidden,true);
  assert.equal(headers().length,6);
});
await test('list presentation preserves labels and complete supporting values',async()=>{
  await $('list-view').fire('click');
  const first=$('records').querySelectorAll('button')[0];
  assert.ok(first.textContent.includes('CategoriesAbstract · Strategy'));
  assert.ok(first.textContent.includes('AvailableYes'));
  await record('Azul');
  assert.ok(!$('records').querySelectorAll('button')[0].textContent.includes('AvailableYes'));
  await $('close').fire('click');
  await $('table-view').fire('click');
});
await test('every record field has contextual help, including boolean and text areas',async()=>{
  await record('Azul');
  const hints=$('detail').querySelectorAll('.field-help');
  assert.equal(hints.length,6);
  assert.ok(hints.some(h=>h.textContent.includes('Checked is true')));
  assert.ok(hints.some(h=>h.textContent.includes('Line breaks are preserved')));
  assert.ok(hints.every(h=>h.querySelector('summary').attributes['aria-label'].startsWith('Help:')));
  await $('close').fire('click');
});
await test('manual switch overrides system; Automatic can be restored',async()=>{await $('theme-toggle').fire('click');assert.equal(document.documentElement.dataset.theme,'dark');theme.change(false);assert.equal(document.documentElement.dataset.theme,'dark');await $('appearance').fire('click');const mode=$('detail').querySelectorAll('select')[0];mode.value='auto';await mode.fire('change');assert.equal(document.documentElement.dataset.theme,'light');await $('close').fire('click');});
await test('record edits guard string navigation and Save stages a knot',async()=>{await record('Azul');await edit('notes','Workspace check');confirmAnswer=false;await select('strings','plays');assert.equal($('strings').value,'games');assert.equal($('inspector-title').textContent,'Azul');confirmAnswer=true;await click($('inspector-actions'),'Save');assert.equal((await knott.get('games')).find(g=>g.id==='azul').notes,'Workspace check');assert.equal($('commit').hidden,false);});
await test('field selection retains schema edits and saves whole schema from selection area',async()=>{await select('bench','strings');assert.equal($('inspector').hidden,true);await record('Title');await $('new').fire('click');const label=$('detail').querySelectorAll('input')[0];label.value='Studio note';await label.fire('input');await record('Minimum players');await $('close').fire('click');assert.equal($('bench').value,'strings');assert.equal($('inspector').hidden,true);assert.equal($('structure-state').hidden,false);await $('save-structure').fire('click');assert.ok((await knott.schema('games')).fields.some(f=>f.label==='Studio note'));assert.equal($('inspector').hidden,true);assert.equal($('structure-state').hidden,true);});
await test('new knot can be saved using generated form and Source remains accessible',async()=>{await select('bench','knots');await $('new').fire('click');await edit('title','Test game');await click($('inspector-actions'),'Save');assert.ok((await knott.get('games')).some(g=>g.title==='Test game'));await $('source-tab').fire('click');assert.match($('detail').querySelector('textarea').value,/Test game/);await $('form-tab').fire('click');assert.ok($('detail').querySelector('form'));});
await test('selecting a different string retains the selected workbench',async()=>{await select('bench','strings');await select('strings','plays');assert.equal($('bench').value,'strings');assert.equal($('strings').value,'plays');assert.ok($('records').textContent.includes('Game'));await record('Game');assert.ok($('detail').querySelector('select'));});
await test('create a string from the dropdown and keep it in the shared manifest',async()=>{await select('strings','@new-string');const inputs=$('detail').querySelectorAll('input');inputs[0].value='Design notes';await inputs[0].fire('input');assert.equal(inputs[1].value,'design-notes');await click($('inspector-actions'),'Create string');assert.equal($('strings').value,'design-notes');assert.equal($('bench').value,'strings');assert.ok((await knott.config()).strings['design-notes']);assert.equal((await knott.schema('design-notes')).fields[0].name,'title');});
await test('project menu preserves repository and commit review access',async()=>{await $('project-settings').fire('click');assert.equal($('inspector-title').textContent,'Repository');assert.ok($('detail').querySelectorAll('button').some(b=>b.textContent==='Export drafts'));await $('commit').fire('click');assert.equal($('inspector-title').textContent,'Commit changes');assert.ok($('inspector-actions').querySelectorAll('button').some(b=>b.textContent==='Connect repository'));});

await test('schema help text is editable and reused in the record form',async()=>{
  await $('close').fire('click');
  await select('strings','games');await select('bench','strings');await record('Title');
  const help=$('detail').querySelector('textarea');help.value='Use the printed game title.';await help.fire('input');
  await click($('inspector-actions'),'Save');
  assert.equal((await knott.schema('games')).fields.find(f=>f.name==='title').description,'Use the printed game title.');
  await select('bench','knots');await record('Azul');
  assert.ok($('detail').querySelectorAll('.field-help').some(h=>h.textContent.includes('Use the printed game title.')));
  await $('close').fire('click');
});
await test('wide schemas use labelled rows without dropping any fields',async()=>{
  const sc=await knott.schema('games');sc.fields.push({name:'long_value',label:'Long value',type:'text'},{name:'extra_value',label:'Extra value',type:'text'});await knott.setSchema('games',sc);
  const long='a'.repeat(240);await knott.update('games','azul',{long_value:long,extra_value:'another value'});
  await select('strings','games');
  assert.equal($('records').querySelectorAll('table').length,0);
  const first=$('records').querySelectorAll('button')[0];assert.ok(first.textContent.includes(long));assert.ok(first.textContent.includes('Extra valueanother value'));
});
