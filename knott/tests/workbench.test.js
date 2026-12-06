// A dependency-free DOM harness for workbench controller regression tests.
// This exercises event handlers and data persistence, not browser layout.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
class Element {
  constructor(tag='div') { this.tagName=tag.toUpperCase();this.children=[];this.dataset={};this.attributes={};this.events={};this.value='';this.hidden=false;this.className='';this._text='';this.style={setProperty(name,value){this[name]=value;},removeProperty(name){delete this[name];}}; }
  get textContent(){return this._text+this.children.map(c=>c.textContent).join('');}
  set textContent(v){this._text=String(v??'');this.children=[];}
  append(...nodes){for(const n of nodes){if(n instanceof Element){n.parent=this;this.children.push(n);}}}
  prepend(n){n.parent=this;this.children.unshift(n);}
  replaceChildren(...nodes){this.children=[];this._text='';this.append(...nodes);}
  replaceWith(n){const i=this.parent.children.indexOf(this);this.parent.children[i]=n;n.parent=this.parent;}
  setAttribute(k,v){this.attributes[k]=String(v);}
  removeAttribute(k){delete this.attributes[k];}
  getAttribute(k){return this.attributes[k]??null;}
  getBoundingClientRect(){return {width:360,height:80};}
  addEventListener(k,fn){(this.events[k]??=[]).push(fn);}
  async fire(k){await this['on'+k]?.({target:this});for(const fn of this.events[k]||[])await fn({target:this,preventDefault(){}});}
  get classList(){return {toggle:(k,on)=>{const parts=new Set(this.className.split(' ').filter(Boolean));on?parts.add(k):parts.delete(k);this.className=[...parts].join(' ');},remove:k=>{this.className=this.className.split(' ').filter(x=>x!==k).join(' ');}};}
  querySelectorAll(query){const selectors=query.split(',').map(s=>s.trim());const matches=n=>selectors.some(s=>s[0]==='.'?n.className.split(' ').includes(s.slice(1)):s[0]==='#'?n.id===s.slice(1):s[0]==='['?Object.hasOwn(n.attributes,s.slice(1,-1)):n.tagName===s.toUpperCase());return this.children.flatMap(n=>[...(matches(n)?[n]:[]),...n.querySelectorAll(query)]);}
  querySelector(query){return this.querySelectorAll(query)[0]||null;}
  focus(){} reportValidity(){return true;}
}
const page=await readFile(new URL('../index.html',import.meta.url),'utf8');
const nodes=new Map([...page.matchAll(/<([a-z][\w-]*)\b[^>]*?\bid="([^"]+)"[^>]*>/g)].map(([,tag,id])=>{const node=new Element(tag);node.id=id;return [id,node];}));
const $=id=>nodes.get(id);
const theme={matches:true,listeners:[],addEventListener(k,fn){this.listeners.push(fn);},change(v){this.matches=v;this.listeners.forEach(fn=>fn());}};
const storage=new Map();let confirmAnswer=true;const confirmations=[];
globalThis.document={getElementById:$,createElement:tag=>new Element(tag),documentElement:new Element('html'),body:new Element('body'),querySelector:s=>s==='.top'?top: null,querySelectorAll:()=>[],addEventListener(){}};
const top=new Element('header');
globalThis.window={innerWidth:1200,addEventListener(){}};
globalThis.matchMedia=()=>theme;
globalThis.confirm=message=>{confirmations.push(message);return confirmAnswer;};
const progress=new Element('rect');progress.setAttribute('data-toast-progress','');
const timer=new Element('svg');timer.className='toast-timer';timer.append(progress);
$('toast').append(timer,$('toast-message'),$('toast-close'));
for(const node of nodes.values())node.ownerDocument=globalThis.document;
Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)}});
const projectBase=new URL('../../',import.meta.url), fixtureBase=new URL('./fixtures/project/',import.meta.url);
globalThis.fetch=async url=>{try{const path=new URL(url).href.slice(projectBase.href.length);const content=await readFile(new URL(path,fixtureBase),'utf8');return {ok:true,status:200,text:async()=>content};}catch{return {ok:false,status:404,text:async()=>''};}};
const nativeTimeout=globalThis.setTimeout;globalThis.setTimeout=(fn,ms,...args)=>{const timer=nativeTimeout(fn,ms,...args);if(ms>=5000)timer.unref();return timer;};
await import('../workbench/workbench.js');
const {knott}=await import('../core/knott.js');
const click=async (root,text)=>{const b=root.querySelectorAll('button').find(b=>b.textContent===text);assert.ok(b,`Missing button: ${text}`);await b.fire('click');};
const record=async label=>{const b=$('records').querySelectorAll('button').find(b=>b.textContent.startsWith(label));assert.ok(b,`Missing row: ${label}`);await b.fire('click');};
const edit=async(name,value)=>{const n=$('detail').querySelectorAll('input,textarea,select').find(n=>n.name===name);assert.ok(n,`Missing field: ${name}`);n.value=value;await n.fire('input');};
const select=async(id,value)=>{$(id).value=value;await $(id).fire('change');};
const entryOnlyControl=()=>$('detail').querySelectorAll('input').find(node=>node.name==='entryOnly');
const setEntryOnly=async value=>{const input=entryOnlyControl();assert.ok(input,'Missing Entry only toggle');input.checked=value;await input.fire('change');};
const mode=async value=>{await $(value==='strings'?'bench-fields':'bench-knots').fire('click');};
const assertView=value=>{const label=value==='table'?'Table':'List';assert.equal($('view-label').textContent,label);assert.equal($('view-icon').dataset.icon,value);assert.equal($('view-options').attributes['aria-label'],`View options: ${label}`);assert.equal($('view-options').title,`View options: ${label}`);assert.equal($(`${value}-view`).attributes['aria-pressed'],'true');};
const assertTheme=value=>{assert.equal(document.documentElement.dataset.theme,value);assert.equal($('theme-toggle').querySelector('span').dataset.icon,value==='dark'?'moon':'sun');assert.equal($('theme-toggle').ariaLabel,value==='dark'?'Switch to light':'Switch to dark');};
await test('workspace starts with a string and no forced editor; automatic mode follows system',()=>{assert.equal($('strings').value,'games');assert.equal($('inspector').hidden,true);assertTheme('dark');assert.equal($('commit').hidden,true);assertView('table');theme.change(false);assertTheme('light');});
await test('strings are labelled collections; Knots, Fields and Presentation act within their context',async()=>{
  assert.equal($('bench'),undefined);
  assert.deepEqual($('strings').children.filter(option=>option.value).map(option=>option.textContent),['Games','Play history']);
  assert.equal($('bench-knots').attributes['aria-pressed'],'true');assert.equal($('connection-label').textContent,'Local');assert.equal($('connection-button').dataset.connected,'false');
  await mode('strings');assert.equal($('strings').value,'games');assert.equal($('bench-fields').attributes['aria-pressed'],'true');
  assert.ok(!$('records').querySelectorAll('button').some(button=>button.textContent==='Presentation'));
  await $('presentation').fire('click');assert.equal($('inspector-title').textContent,'Presentation');assert.equal($('presentation').attributes['aria-pressed'],'true');
  assert.equal($('strings').value,'games');await mode('knots');assert.equal($('strings').value,'games');
});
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
  assertView('list');
  const first=$('records').querySelectorAll('button')[0];
  assert.ok(first.textContent.includes('CategoriesAbstract · Strategy'));
  assert.ok(first.textContent.includes('AvailableYes'));
  await record('Azul');
  assert.ok(!$('records').querySelectorAll('button')[0].textContent.includes('AvailableYes'));
  await $('close').fire('click');
  await $('table-view').fire('click');
  assertView('table');
});
await test('every record field has contextual help, including boolean and text areas',async()=>{
  await record('Azul');
  const hints=$('detail').querySelectorAll('.field-help');
  assert.equal(hints.length,8);
  assert.ok(hints.some(h=>h.textContent.includes('Checked is true')));
  assert.ok(hints.some(h=>h.textContent.includes('Line breaks are preserved')));
  assert.ok(hints.every(h=>h.querySelector('summary').attributes['aria-label'].startsWith('Help:')));
  await $('close').fire('click');
});
await test('manual switch overrides system; Automatic can be restored',async()=>{await $('theme-toggle').fire('click');assertTheme('dark');theme.change(false);assertTheme('dark');await $('appearance').fire('click');const mode=$('detail').querySelectorAll('select')[0];mode.value='auto';await mode.fire('change');assertTheme('light');await $('close').fire('click');});
await test('record edits guard string navigation and Save stages a knot',async()=>{await record('Azul');await edit('notes','Workspace check');confirmAnswer=false;await select('strings','plays');assert.equal($('strings').value,'games');assert.equal($('inspector-title').textContent,'Azul');confirmAnswer=true;await click($('inspector-actions'),'Save');assert.equal((await knott.get('games')).find(g=>g.id==='azul').notes,'Workspace check');assert.equal($('commit').hidden,false);});
await test('field selection retains schema edits and saves whole schema from selection area',async()=>{await mode('strings');assert.equal($('inspector').hidden,true);await record('Title');await $('new').fire('click');const label=$('detail').querySelectorAll('input')[0];label.value='Studio note';await label.fire('input');await record('Minimum players');await $('close').fire('click');assert.equal($('bench-fields').attributes['aria-pressed'],'true');assert.equal($('inspector').hidden,true);assert.equal($('structure-state').hidden,false);await $('save-structure').fire('click');assert.ok((await knott.schema('games')).fields.some(f=>f.label==='Studio note'));assert.equal($('inspector').hidden,true);assert.equal($('structure-state').hidden,true);});
await test('new knot can be saved using generated form and Source remains accessible',async()=>{await mode('knots');await $('new').fire('click');await edit('title','Test game');await click($('inspector-actions'),'Save');assert.ok((await knott.get('games')).some(g=>g.title==='Test game'));await $('source-tab').fire('click');assert.match($('detail').querySelector('textarea').value,/Test game/);await $('form-tab').fire('click');assert.ok($('detail').querySelector('form'));});
await test('selecting a different string retains the selected workbench',async()=>{await mode('strings');await select('strings','plays');assert.equal($('bench-fields').attributes['aria-pressed'],'true');assert.equal($('strings').value,'plays');assert.ok($('records').textContent.includes('Game'));await record('Game');assert.ok($('detail').querySelector('select'));});
await test('create a string from its actions menu and keep it in the shared manifest',async()=>{await $('new-string').fire('click');const inputs=$('detail').querySelectorAll('input');inputs[0].value='Design notes';await inputs[0].fire('input');assert.equal(inputs[1].value,'design-notes');await click($('inspector-actions'),'Create string');assert.equal($('strings').value,'design-notes');assert.equal($('bench-fields').attributes['aria-pressed'],'true');assert.ok((await knott.config()).strings['design-notes']);assert.equal((await knott.schema('design-notes')).fields[0].name,'title');});
await test('project menu preserves repository and publish review access',async()=>{await $('project-settings').fire('click');assert.equal($('inspector-title').textContent,'Repository');assert.ok($('detail').querySelectorAll('button').some(b=>b.textContent==='Export drafts'));await $('commit').fire('click');assert.equal($('inspector-title').textContent,'Publish changes');assert.ok($('inspector-actions').querySelectorAll('button').some(b=>b.textContent==='Connect repository'));});

await test('schema help text is editable and reused in the record form',async()=>{
  await $('close').fire('click');
  await select('strings','games');await mode('strings');await record('Title');
  const help=$('detail').querySelector('textarea');help.value='Use the printed game title.';await help.fire('input');
  await click($('inspector-actions'),'Save');
  assert.equal((await knott.schema('games')).fields.find(f=>f.name==='title').description,'Use the printed game title.');
  await mode('knots');await record('Azul');
  assert.ok($('detail').querySelectorAll('.field-help').some(h=>h.textContent.includes('Use the printed game title.')));
  await $('close').fire('click');
});
await test('schema flags share a checkbox grid and controls describe their hint boxes',async()=>{
  await mode('strings');await record('Minimum players');
  const flags=$('detail').querySelector('.checkbox-grid');assert.equal(flags.attributes.role,'group');
  assert.deepEqual(flags.querySelectorAll('label').map(label=>label.textContent),['Required','Whole numbers only']);
  const described=$('detail').querySelectorAll('input,textarea,select').filter(input=>input.attributes['aria-describedby']);
  assert.ok(described.length>=3);
  for(const input of described){const hint=$('detail').querySelector(`#${input.attributes['aria-describedby']}`);assert.ok(hint);assert.equal(hint.tagName,'P');assert.ok(hint.textContent.length);}
  await record('Available');assert.deepEqual($('detail').querySelector('.checkbox-grid').querySelectorAll('label').map(label=>label.textContent),['Required','Default value: on']);
  await mode('knots');
});
await test('Presentation and Fields preserve the same unsaved structure and mode changes guard record edits',async()=>{
  await mode('strings');await record('Title');
  const help=$('detail').querySelector('textarea');help.value='A label chosen for this string.';await help.fire('input');
  await $('presentation').fire('click');assert.equal($('strings').value,'games');assert.equal($('edit-state').textContent,'Unsaved');
  const groups=$('detail').querySelectorAll('.checkbox-grid');assert.equal(groups.length,2);
  assert.deepEqual(groups.map(group=>{assert.equal(group.attributes.role,'group');return $('detail').querySelector(`#${group.attributes['aria-labelledby']}`).textContent;}),['Supporting fields','Page fields']);
  await mode('strings');assert.equal($('inspector').hidden,true);assert.equal($('structure-state').hidden,false);
  confirmAnswer=false;await mode('knots');assert.equal($('bench-fields').attributes['aria-pressed'],'true');confirmAnswer=true;
  await $('save-structure').fire('click');assert.equal((await knott.schema('games')).fields.find(field=>field.name==='title').description,'A label chosen for this string.');
  await mode('knots');await record('Azul');await edit('notes','Keep this unsaved note');
  confirmAnswer=false;await $('presentation').fire('click');assert.equal($('bench-knots').attributes['aria-pressed'],'true');assert.equal($('inspector-title').textContent,'Azul');
  assert.equal($('detail').querySelectorAll('textarea').find(node=>node.name==='notes').value,'Keep this unsaved note');
  confirmAnswer=true;await click($('inspector-actions'),'Save');await $('close').fire('click');
});
await test('wide schemas remain tables with every field and complete values',async()=>{
  const sc=await knott.schema('games');sc.fields.push({name:'long_value',label:'Long value',type:'text'},{name:'extra_value',label:'Extra value',type:'text'});await knott.setSchema('games',sc);
  const long='a'.repeat(240);await knott.update('games','azul',{long_value:long,extra_value:'another value'});
  await select('strings','games');
  const table=$('records').querySelector('table'),wrap=$('records').querySelector('.table-wrap');
  assert.ok(table);assert.equal($('records').querySelector('.record-list'),null);
  const headers=table.querySelectorAll('th');assert.equal(headers.length,sc.fields.length);assert.ok(headers.length>7);
  assert.ok(headers.every(header=>header.scope==='col'));
  assert.equal(table.style['--table-columns'],String(headers.length));
  assert.equal(wrap.tabIndex,0);assert.equal(wrap.attributes.role,'region');assert.equal(wrap.attributes['aria-label'],'Games table');
  const cells=table.querySelector('tbody').querySelector('tr').querySelectorAll('td');
  assert.equal(cells.find(cell=>cell.dataset.field==='long_value').textContent,long);
  assert.equal(cells.find(cell=>cell.dataset.field==='extra_value').textContent,'another value');
});
await test('mobile width preserves the selected Table or List view and inspector columns',async()=>{
  const originalWidth=window.innerWidth;window.innerWidth=390;
  try {
    await $('table-view').fire('click');
    assertView('table');
    const columns=$('records').querySelectorAll('th').length;assert.ok(columns>7);
    assert.equal($('table-view').attributes['aria-pressed'],'true');
    assert.ok($('records').querySelector('table'));assert.equal($('records').querySelector('.record-list'),null);
    await $('list-view').fire('click');
    assertView('list');
    assert.equal($('list-view').attributes['aria-pressed'],'true');
    assert.equal($('records').querySelector('table'),null);assert.ok($('records').querySelector('.record-list'));
    assert.ok($('records').querySelectorAll('button')[0].textContent.includes('Extra valueanother value'));
    $('search').value='no matching record for view test';await $('search').fire('input');
    assert.equal($('records').querySelectorAll('button').length,0);assertView('list');
    await $('table-view').fire('click');assertView('table');
    assert.equal($('records').querySelector('table'),null); // No matches still keeps the selected mode visible.
    await $('list-view').fire('click');await select('strings','plays');assertView('list');
    assert.ok($('records').querySelector('.record-list'));
    await select('strings','games');assertView('list');
    await $('table-view').fire('click');await record('Azul');
    assert.equal($('inspector').hidden,false);assert.equal($('records').querySelectorAll('th').length,4);
    await $('close').fire('click');
    assert.equal($('inspector').hidden,true);assert.equal($('records').querySelectorAll('th').length,columns);
    assertView('table');
  } finally { window.innerWidth=originalWidth; }
});
await test('publishing settings open without staging and Save deliberately stages configuration',async()=>{
  const before=JSON.stringify(knott.changes());
  await $('publishing-settings').fire('click');
  assert.equal($('inspector-title').textContent,'Publishing');assert.equal(JSON.stringify(knott.changes()),before);
  const enabled=$('detail').querySelectorAll('input').find(n=>n.name==='publishing-enabled');
  enabled.checked=false;await enabled.fire('change');
  assert.equal((await knott.config()).publishing.enabled,true);assert.equal($('edit-state').textContent,'Unsaved');
  await click($('inspector-actions'),'Save');assert.equal((await knott.config()).publishing.enabled,false);assert.equal($('commit-label').textContent,'Commit');assert.equal($('commit-icon').dataset.icon,'code-branch');
  await $('commit').fire('click');assert.equal($('inspector-title').textContent,'Commit changes');
  await $('publishing-settings').fire('click');const restored=$('detail').querySelectorAll('input').find(n=>n.name==='publishing-enabled');
  restored.checked=true;await restored.fire('change');await click($('inspector-actions'),'Save');
  assert.equal($('commit-label').textContent,'Publish');assert.equal($('commit-icon').dataset.icon,'cloud-arrow-up');
});
await test('a knot retains its stable page slug when its title changes and duplicates get a fresh slug',async()=>{
  await select('strings','games');await record('Test game');
  const before=(await knott.get('games')).find(knot=>knot.title==='Test game');assert.ok(before.slug);
  await edit('title','Renamed test');await click($('inspector-actions'),'Save');
  assert.equal((await knott.get('games',before.id)).slug,before.slug);
  await click($('record-actions'),'Duplicate');await click($('inspector-actions'),'Save');
  const duplicate=(await knott.get('games')).find(knot=>knot.title==='Renamed test (copy)');
  assert.ok(duplicate);assert.notEqual(duplicate.slug,before.slug);assert.notEqual(duplicate.id,before.id);
  await $('close').fire('click');
});
await test('Entry only keeps the slug and unsaved form values through Source and back',async()=>{
  await select('strings','games');await record('Azul');
  await edit('slug','azul-entry');await edit('notes','A retained entry-only note.');await setEntryOnly(true);
  assert.equal($('detail').querySelectorAll('input').find(node=>node.name==='slug').disabled,true);
  const input=entryOnlyControl();assert.ok($('detail').querySelectorAll('p').some(node=>node.id===input.attributes['aria-describedby']));
  await $('source-tab').fire('click');assert.match($('detail').querySelector('textarea').value,/entryOnly: true/);
  await $('form-tab').fire('click');assert.equal(entryOnlyControl().checked,true);
  await click($('inspector-actions'),'Save');
  const saved=await knott.get('games','azul');assert.deepEqual([saved.slug,saved.notes,saved.entryOnly],['azul-entry','A retained entry-only note.',true]);
  await $('close').fire('click');await record('Azul'); // Data remains editable in the CMS.
  assert.equal(entryOnlyControl().checked,true);await setEntryOnly(false);
  assert.equal($('detail').querySelectorAll('input').find(node=>node.name==='slug').disabled,false);
  await click($('inspector-actions'),'Save');assert.equal((await knott.get('games','azul')).slug,'azul-entry');assert.equal((await knott.get('games','azul')).entryOnly,false);
  await $('close').fire('click');
});
await test('new and duplicated entry-only knots keep their mode without generating a slug',async()=>{
  await $('new').fire('click');await edit('title','Data point');await setEntryOnly(true);await click($('inspector-actions'),'Save');
  const original=(await knott.get('games')).find(knot=>knot.title==='Data point');assert.equal(original.entryOnly,true);assert.equal(original.slug,undefined);
  await click($('record-actions'),'Duplicate');assert.equal(entryOnlyControl().checked,true);await click($('inspector-actions'),'Save');
  const duplicate=(await knott.get('games')).find(knot=>knot.title==='Data point (copy)');assert.equal(duplicate.entryOnly,true);assert.equal(duplicate.slug,undefined);assert.notEqual(duplicate.id,original.id);
  await $('close').fire('click');
});
await test('Entry only remains available for strings without pages and respects schema-owned slug fields',async()=>{
  await select('strings','plays');const first=(await knott.get('plays'))[0];await record('Azul');
  await setEntryOnly(true);assert.ok(!$('detail').querySelectorAll('input').some(node=>node.name==='slug'));await click($('inspector-actions'),'Save');
  assert.equal((await knott.get('plays',first.id)).entryOnly,true);await $('close').fire('click');
  const original=await knott.schema('games');await knott.setSchema('games',{...original,fields:[...original.fields,{name:'slug',label:'Custom slug',type:'text'}]});
  await select('strings','games');await record('Azul');await setEntryOnly(true);
  const controls=$('detail').querySelectorAll('input').filter(node=>node.name==='slug');assert.equal(controls.length,1);assert.ok(!controls[0].disabled);
  await edit('slug','azul-entry');await click($('inspector-actions'),'Save');await setEntryOnly(false);await click($('inspector-actions'),'Save');
  await $('close').fire('click');await knott.setSchema('games',original);await select('strings','games');
});
await test('invalid Entry only source leaves saved data and corrective input intact',async()=>{
  await record('Azul');const before=JSON.stringify(knott.changes());await $('source-tab').fire('click');
  const source=$('detail').querySelector('textarea');source.value=source.value.replace('entryOnly: false','entryOnly: yes');await source.fire('input');
  await click($('inspector-actions'),'Save');assert.match($('toast-message').textContent,/entryOnly must be true or false/);
  assert.equal(JSON.stringify(knott.changes()),before);assert.match(source.value,/entryOnly: yes/);assert.equal($('inspector').hidden,false);
  source.value=source.value.replace('entryOnly: yes','entryOnly: false');await source.fire('input');await click($('inspector-actions'),'Save');await $('close').fire('click');
});
await test('page detail field selection is saved through the existing Presentation view',async()=>{
  await mode('strings');await $('presentation').fire('click');
  const all=$('detail').querySelectorAll('label').find(label=>label.textContent==='Show all fields').querySelector('input');
  all.checked=false;await all.fire('change');
  const detailGroups=$('detail').querySelectorAll('.field'), group=detailGroups.at(-1);
  const notes=group.querySelectorAll('label').find(label=>label.textContent==='Notes').querySelector('input');
  notes.checked=false;await notes.fire('change');await click($('inspector-actions'),'Save');
  const structure=await knott.schema('games');assert.ok(Array.isArray(structure.presentation.detail));assert.ok(!structure.presentation.detail.includes('notes'));
  await mode('knots');
});
await test('invalid page settings retain the input and disclose any earlier draft saves',async()=>{
  const notes=(await knott.get('games','azul')).notes;
  await $('publishing-settings').fire('click');
  const theme=$('detail').querySelectorAll('select')[0];theme.value='table';await theme.fire('change');
  await edit('publish-path-games','../outside');
  await click($('inspector-actions'),'Save');
  assert.equal($('inspector').hidden,false);assert.equal($('edit-state').textContent,'Unsaved');
  assert.match($('toast-message').textContent,/Earlier changes.*local drafts/);
  assert.equal($('toast').dataset.kind,'error');assert.equal($('inspector-error'),undefined);assert.equal($('status').textContent,'');
  assert.equal((await knott.config()).fabric.theme,'table');assert.equal((await knott.config()).strings.games.publish.path,'games');
  assert.equal((await knott.get('games','azul')).notes,notes);
  const message=$('toast-message').textContent;await edit('publish-path-games','games');assert.equal($('toast').hidden,false);assert.equal($('toast-message').textContent,message);
  await click($('inspector-actions'),'Save');assert.equal($('inspector').hidden,true);assert.equal($('toast').dataset.kind,'success');
});
await test('publishing refuses a different connected branch before any Git mutation',async()=>{
  const originalFetch=globalThis.fetch, calls=[];
  globalThis.fetch=async(url,options)=>{
    if(!String(url).startsWith('https://api.github.com/'))return originalFetch(url,options);
    calls.push({url,options});return {ok:true,status:200,json:async()=>({object:{sha:'a'.repeat(40)}})};
  };
  await $('project-settings').fire('click');
  const inputs=$('detail').querySelectorAll('input');inputs[0].value='owner/knott';inputs[1].value='other';inputs[2].value='private-session-token';
  await click($('inspector-actions'),'Connect repository');
  await $('commit').fire('click');
  assert.equal($('inspector-actions').querySelectorAll('button').find(node=>node.textContent==='Publish to GitHub').querySelector('span').dataset.icon,'cloud-arrow-up');
  await click($('inspector-actions'),'Publish to GitHub');
  assert.match($('toast-message').textContent,/Connect to that branch/);
  assert.ok(calls.every(call=>call.options.method==='GET'));assert.equal(calls.length,1);assert.ok(knott.changes().length);
  assert.ok(![...storage.values()].some(value=>value.includes('private-session-token')));
  await $('project-settings').fire('click');
  const reconnect=$('detail').querySelectorAll('input');reconnect[0].value='owner/knott';reconnect[1].value='main';reconnect[2].value='private-session-token';
  await click($('inspector-actions'),'Reconnect');await $('commit').fire('click');
  await knott.update('games','azul',{notes:'A draft changed after review.'});
  await click($('inspector-actions'),'Publish to GitHub');
  assert.match($('toast-message').textContent,/Drafts changed after this review/);
  assert.ok(calls.every(call=>call.options.method==='GET'));assert.equal(calls.length,2);
  await $('publishing-settings').fire('click');let enabled=$('detail').querySelectorAll('input').find(n=>n.name==='publishing-enabled');
  enabled.checked=false;await enabled.fire('change');await click($('inspector-actions'),'Save');await $('commit').fire('click');
  assert.equal($('inspector-actions').querySelectorAll('button').find(node=>node.textContent==='Commit to GitHub').querySelector('span').dataset.icon,'code-branch');
  await $('publishing-settings').fire('click');enabled=$('detail').querySelectorAll('input').find(n=>n.name==='publishing-enabled');
  enabled.checked=true;await enabled.fire('change');await click($('inspector-actions'),'Save');
  globalThis.fetch=originalFetch;
});
await test('connection indicator tracks successful connection, invalid credentials and disconnection',async()=>{
  await $('connection-button').fire('click');await click($('inspector-actions'),'Disconnect');
  assert.equal($('connection-label').textContent,'Local');assert.equal($('connection-button').dataset.connected,'false');
  const originalFetch=globalThis.fetch,calls=[];let denied=false;
  globalThis.fetch=async(url,options)=>{
    if(!String(url).startsWith('https://api.github.com/'))return originalFetch(url,options);
    calls.push({url,options});assert.equal(options.method,'GET');
    return {ok:!denied,status:denied?401:200,json:async()=>denied?{message:'Bad credentials'}:{object:{sha:'c'.repeat(40)}}};
  };
  const connect=async()=>{
    await $('connection-button').fire('click');const inputs=$('detail').querySelectorAll('input');
    inputs[0].value='owner/knott';inputs[1].value='main';inputs[2].value='fresh-session-token';await click($('inspector-actions'),'Connect repository');
  };
  try {
    await connect();assert.equal($('connection-button').dataset.connected,'true');assert.equal($('connection-label').textContent,'Connected');assert.equal($('toast').dataset.kind,'success');
    assert.match($('connection-status').textContent,/owner\/knott/);assert.equal($('status').textContent,'');
    denied=true;await $('commit').fire('click');await click($('inspector-actions'),'Publish to GitHub');
    assert.equal($('connection-button').dataset.connected,'false');assert.equal($('connection-label').textContent,'Local');
    assert.equal($('toast').dataset.kind,'error');assert.match($('toast-message').textContent,/did not accept this token/);assert.equal($('status').textContent,'');
    assert.ok($('inspector-actions').querySelectorAll('button').some(button=>button.textContent==='Connect repository'));
    denied=false;await connect();await click($('inspector-actions'),'Disconnect');
    assert.equal($('connection-label').textContent,'Local');assert.equal($('connection-button').dataset.connected,'false');
    assert.ok(![...storage.values()].some(value=>value.includes('fresh-session-token')));assert.ok(knott.changes().length);
  } finally {globalThis.fetch=originalFetch;}
});
await test('string removal reports inbound references in one toast and keeps the selected string',async()=>{
  await select('strings','games');const before=JSON.stringify(knott.changes());
  await $('remove-string').fire('click');
  assert.equal($('strings').value,'games');assert.ok((await knott.config()).strings.games);assert.equal(JSON.stringify(knott.changes()),before);
  assert.equal($('toast').dataset.kind,'error');assert.match($('toast-message').textContent,/reference/i);assert.equal($('status').textContent,'');
  assert.match(confirmations.at(-1),/workbench and site configuration/);assert.match(confirmations.at(-1),/YAML files will remain in Git/);
  const message=$('toast-message').textContent;await $('toast-close').fire('click');assert.equal($('toast').hidden,true);assert.equal($('inspector-error'),undefined);
  assert.ok(message.length);
});
await test('removing an unreferenced string retains saved YAML drafts and selects a remaining collection',async()=>{
  await select('strings','design-notes');const definition=(await knott.config()).strings['design-notes'];
  const source=await knott.readFile(definition.data),schemaSource=await knott.readFile(definition.schema);
  confirmAnswer=false;await $('remove-string').fire('click');assert.ok((await knott.config()).strings['design-notes']);confirmAnswer=true;
  await $('remove-string').fire('click');assert.equal((await knott.config()).strings['design-notes'],undefined);
  assert.equal(await knott.readFile(definition.data),source);assert.equal(await knott.readFile(definition.schema),schemaSource);
  assert.equal($('strings').value,'games');assert.equal($('toast').dataset.kind,'success');assert.ok(!$('strings').children.some(option=>option.value==='design-notes'));
});
await test('removing the final string leaves a usable New string action',async()=>{
  await select('strings','plays');await $('remove-string').fire('click');assert.equal((await knott.config()).strings.plays,undefined);
  await knott.stageFile((await knott.config()).weaves,'[]\n');
  await $('remove-string').fire('click');assert.deepEqual(Object.keys((await knott.config()).strings),[]);
  assert.equal($('strings').disabled,true);assert.equal($('bench-knots').disabled,true);assert.equal($('bench-fields').disabled,true);assert.equal($('presentation').disabled,true);assert.equal($('remove-string').disabled,true);
  assert.ok($('records').textContent.includes('No strings'));assert.ok($('records').querySelectorAll('button').some(button=>button.textContent==='New string'));
});
await test('publishing settings save in an empty project without writing an invalid homepage',async()=>{
  assert.deepEqual(Object.keys((await knott.config()).strings),[]);await $('publishing-settings').fire('click');
  const choices=$('detail').querySelectorAll('select');assert.equal(choices[1].disabled,true);
  choices[0].value='editorial';await choices[0].fire('change');await edit('publishing-branch','release');
  await click($('inspector-actions'),'Save');assert.equal($('inspector').hidden,true);assert.equal($('toast').dataset.kind,'success');
  const config=await knott.config();assert.equal(config.fabric.theme,'editorial');assert.equal(config.publishing.branch,'release');assert.equal(config.fabric.string,undefined);
});
await test('an empty project can create a fresh string after saving settings',async()=>{
  await click($('records'),'New string');
  const inputs=$('detail').querySelectorAll('input');inputs[0].value='Recipes';await inputs[0].fire('input');await click($('inspector-actions'),'Create string');
  assert.equal($('strings').value,'recipes');assert.equal($('strings').disabled,false);assert.equal($('bench-fields').attributes['aria-pressed'],'true');assert.ok((await knott.config()).strings.recipes);
});
