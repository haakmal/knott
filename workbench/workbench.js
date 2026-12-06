import { knott } from '../core/knott.js';
import { parse, stringify } from '../core/yaml.js';
import { GitHubRepository } from '../core/github.js';
import { assertSchema } from '../core/validation.js';
import { el, button, display, download, tarFiles, icon, helpHint } from './dom.js';
import { recordFields, fieldTypes } from './fields.js';

const $ = id => document.getElementById(id);
let manifest, stringName, schema, knots = [], selected = null, view = 'table', context = 'string';
let editor = null, repository = null, repoSettings = {}, request = 0, renderTicket = 0, toastTimer, referenceLabels = {};
let uiBusy = false, bench = 'knots';
const safe = action => (...args) => Promise.resolve().then(() => action(...args)).catch(showError);
const titleOf = record => display(record[schema?.presentation?.primary || schema?.fields?.[0]?.name || 'id'] ?? record.id);
function notify(message) {
  $('toast').textContent = message; $('toast').hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').hidden = true, 5500);
  $('status').textContent = knott.status().storageWarning || message;
}
function draftNotice(action = 'Draft saved') {
  return knott.status().storageAvailable ? `${action} locally.` : `${action} for this visit only. Export drafts before leaving.`;
}
async function operation(action) {
  if (uiBusy) return;
  uiBusy = true;
  $('workspace').inert = true;
  document.querySelector('.top').inert = true;
  document.body.setAttribute('aria-busy','true');
  updateStatus();
  try { return await action(); }
  finally {
    uiBusy = false; $('workspace').inert = false; document.querySelector('.top').inert = false;
    document.body.removeAttribute('aria-busy'); updateStatus();
  }
}
function showError(error) {
  const message = error?.message || String(error);
  if (!$('inspector').hidden) { $('inspector-error').textContent = message; $('inspector-error').hidden = false; }
  notify(message);
}
function clearError() { $('inspector-error').hidden = true; $('inspector-error').textContent = ''; }
function updateStatus() {
  const status = knott.status(), count = status.dirtyCount;
  $('change-count').textContent = count;
  $('commit').disabled = !count || uiBusy; $('commit').hidden = !count;
  $('connection-status').textContent = repository ? `${repoSettings.repo} / ${repoSettings.branch}` : 'Local';
  $('file-status').textContent = count ? `${count} file${count === 1 ? '' : 's'} pending` : '';
  $('status').textContent = status.storageWarning || (count ? 'Drafts saved' : '');
}
function modified() {
  if (!editor) return;
  editor.dirty = true; $('edit-state').textContent = 'Unsaved'; $('structure-state').hidden = !(editor.kind === 'schema' && $('inspector').hidden); clearError();
}
function canLeave() {
  if (uiBusy) return false;
  if (editor?.dirty && !confirm('Discard the unsaved changes in this inspector? Previously saved drafts will remain.')) return false;
  return true;
}
function panel(title, kind, tabs = false) {
  $('inspector').hidden = false; $('structure-state').hidden=true; $('inspector-title').textContent = title; $('record-menu').hidden = true; $('record-menu').open = false; $('record-actions').replaceChildren();
  $('inspector-tabs').hidden = !tabs; $('edit-state').textContent = editor?.dirty ? 'Unsaved' : '';
  $('detail').replaceChildren(); $('inspector-actions').replaceChildren(); clearError();
  if(bench==='knots')renderRecords();
}
function dismiss(force = false) {
  if (!force && !canLeave()) return;
  editor = null; selected = null; $('inspector').hidden = true; $('structure-state').hidden=true; clearError();
  bench = 'knots'; markNav(); renderRecords();
}
function markNav() {
  $('bench').value = bench;
  $('strings').value = stringName || '';
  $('heading').textContent = bench === 'strings' ? 'Fields' : 'Knots';
  $('empty-work').textContent = bench === 'strings' ? 'Select a field' : 'Select a knot';
  $('new').title = $('new').ariaLabel = bench === 'strings' ? 'New field' : 'New knot';
  $('new-label').textContent=$('new').title;
  $('workspace-hint').textContent=bench==='strings'?'Choose a field to edit its definition. Save stages the whole string structure. Presentation sets the columns shown while editing knots.':'Select a string, then open a knot to edit it. Close the editor to see every schema field. Use the view menu to switch between table and list.';
  $('view-menu').hidden = bench === 'strings';
  $('structure-state').hidden = !(bench === 'strings' && editor?.dirty && $('inspector').hidden);
  $('bench').disabled = !schema; $('new').disabled = !schema;
  $('export-string').disabled = !stringName;
}
async function renderNav() {
  manifest = await knott.config();
  const items = Object.entries(manifest.strings).map(([name, definition]) => {
    const item = el('option', definition.label || name); item.value = name; return item;
  });
  const create = el('option', '+ New string'); create.value = '@new-string';
  const blank = el('option', 'Select string'); blank.value = ''; blank.disabled = true; blank.hidden = true;
  $('strings').replaceChildren(blank, ...items, create); markNav();
}
async function referenceMap(structure) {
  const labels = {};
  for (const field of structure?.fields || []) {
    if (field.type !== 'reference' || !field.string) continue;
    const related = await knott.get(field.string), structure = await knott.schema(field.string);
    labels[field.name] = Object.fromEntries(related.map(k => [k.id, display(k[field.display || structure.presentation?.primary || 'title'] ?? k.id)]));
  }
  return labels;
}
function fieldValue(record, name) { return referenceLabels[name]?.[record[name]] ?? display(record[name]); }
async function selectString(name, {initial = false} = {}) {
  if (!initial && !canLeave()) { markNav(); return; }
  const ticket = ++request;
  const [structure, records] = await Promise.all([knott.schema(name), knott.get(name)]);
  if (ticket !== request) return;
  const labels=await referenceMap(structure);
  if(ticket!==request)return;
  editor = null; selected = null; $('inspector').hidden = true;
  stringName = name; schema = structure; knots = records; context = 'string'; referenceLabels=labels;
  $('new').hidden = false; $('toolbar').hidden = false; $('search').value = '';
  markNav(); renderRecords(); updateStatus();
  if (bench === 'strings') await openStructure({skipGuard:true});
}
function renderRecords() {
  if (context !== 'string' || !schema) { $('records').replaceChildren(); return; }
  if (bench === 'strings' && editor?.kind === 'schema') { renderFieldList(editor); return; }
  const query = $('search').value.trim().toLowerCase();
  const records = knots.filter(k => [JSON.stringify(k), ...Object.keys(referenceLabels).map(key => fieldValue(k,key))].join(' ').toLowerCase().includes(query));
  $('list-view').setAttribute('aria-pressed',String(view === 'list')); $('table-view').setAttribute('aria-pressed',String(view === 'table'));
  const root = $('records'); root.replaceChildren();
  if (!records.length) {
    const empty = el('div', null, 'empty'); empty.append(el('h3',query ? 'No matches' : 'No knots'));
    root.append(empty); return;
  }
  // The closed inspector exposes every schema field. The open inspector
  // uses the configured primary and supporting fields, never truncated.
  const primary = schema.presentation?.primary || schema.fields[0]?.name || 'id';
  const configured = schema.presentation?.secondary || [];
  const columns = [...new Set([primary, ...configured, ...($('inspector').hidden ? schema.fields.map(f=>f.name) : [])])];
  const labelOf = name => schema.fields.find(f=>f.name===name)?.label || name;
  if (view === 'table' && columns.length <= 7) {
    const wrap = el('div',null,'table-wrap'), table = el('table',null,'data-table'), thead = el('thead'), header = el('tr');
    table.dataset.columns=String(columns.length); if(columns.length>=4)table.classList.toggle('many-columns',true); table.setAttribute('aria-label','Knots');
    for (const name of columns) { const th = el('th',labelOf(name)); th.scope = 'col'; header.append(th); }
    thead.append(header); table.append(thead); const body = el('tbody');
    for (const knot of records) {
      const row = el('tr'); row.classList.toggle('active',selected === knot.id);
      columns.forEach((name, index) => {
        const cell=el('td'); cell.dataset.label=labelOf(name); cell.dataset.field=name;
        if(index===0){const select=button(fieldValue(knot,name),safe(()=>openRecord(knot))); select.setAttribute('aria-label',`Inspect ${fieldValue(knot,name)}`); if(selected===knot.id)select.setAttribute('aria-current','true');cell.append(select);}
        else cell.textContent=fieldValue(knot,name);
        row.append(cell);
      });
      row.addEventListener('click',event=>{if(!event.target.closest('button')&&!window.getSelection?.()?.toString())safe(()=>openRecord(knot))();});
      body.append(row);
    }
    table.append(body); wrap.append(table); root.append(wrap);
  } else {
    // Very wide schemas use labelled, wrapping columns instead of squeezing
    // many fields into a tiny table. The explicit List mode uses the same layout.
    const list = el('div',null,'record-list');
    records.forEach(knot => {
      const row = button('',safe(() => openRecord(knot)),'record' + (selected === knot.id ? ' active' : ''));
      row.setAttribute('aria-label',`Inspect ${fieldValue(knot,primary)}`);
      if (selected === knot.id) row.setAttribute('aria-current','true');
      const text=el('span',null,'record-content'); text.append(el('strong',fieldValue(knot,primary)));
      const values=el('span',null,'record-fields');
      for(const name of columns.slice(1)) { const cell=el('span',null,'record-field'); cell.dataset.field=name; cell.append(el('span',labelOf(name),'record-field-label'),el('span',fieldValue(knot,name))); values.append(cell); }
      if(columns.length>1)text.append(values);
      row.append(text); list.append(row);
    }); root.append(list);
  }

}
function defaults() {
  return Object.fromEntries(schema.fields.filter(field => field.default !== undefined || ['list','boolean'].includes(field.type)).map(field => [field.name, structuredClone(field.default ?? (field.type === 'list' ? [] : false))]));
}
function newRecord() { return openRecord(defaults(), true); }
async function openRecord(record, isNew = false, skipGuard = false) {
  if (!skipGuard && !canLeave()) return;
  selected = isNew ? null : record.id;
  editor = {kind:'record', data:structuredClone(record), originalId:isNew ? null : record.id, dirty:isNew, tab:'form', source:null};
  renderRecords(); await renderEditor();
  if (isNew) $('detail').querySelector('input,textarea,select')?.focus();
  else if (window.innerWidth<=680) $('inspector-title').focus();
}
function applySource() {
  if (!editor || editor.tab !== 'source') return;
  const parsed = parse(editor.source);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Use a YAML mapping for this record or structure.');
  if (editor.kind === 'record' && editor.originalId && parsed.id !== editor.originalId) throw new Error('Keep the existing id unchanged. It connects this knot to its references.');
  if (editor.kind === 'schema') assertSchema(parsed);
  editor.data = parsed;
  if(editor.kind==='schema'&&editor.openField!==null&&editor.openField!=='presentation'&&!parsed.fields[editor.openField])editor.openField='presentation';
}
async function switchEditorTab(tab) {
  if (uiBusy) return;
  if (!editor || editor.tab === tab) return;
  applySource(); editor.tab = tab; editor.source = tab === 'source' ? stringify(editor.data) : null; await renderEditor();
}
async function renderEditor() {
  const current = editor;
  if (!current || !['record','schema'].includes(current.kind)) return;
  const ticket=++renderTicket;
  const isRecord = current.kind === 'record';
  if(!isRecord)renderFieldList(current);
  panel(isRecord ? current.originalId ? titleOf(current.data) : 'New knot' : current.openField === 'presentation' ? 'Presentation' : current.data.fields[current.openField]?.label || current.data.fields[current.openField]?.name || 'Structure', `${isRecord ? 'Knot' : 'Structure'} / ${manifest.strings[stringName].label}`,true);
  $('form-tab').setAttribute('aria-pressed',String(current.tab === 'form')); $('source-tab').setAttribute('aria-pressed',String(current.tab === 'source'));
  if (current.tab === 'source') {
    const label = el('label','YAML source','field-label'), source = el('textarea',null,'source-editor'); source.id = 'yaml-source'; label.htmlFor = source.id;
    source.value = current.source ?? stringify(current.data); current.source = source.value; source.spellcheck = false;
    source.addEventListener('input',()=>{ current.source = source.value; modified(); });
    const head=el('div',null,'field-head');head.append(label,helpHint('Saving normalises YAML formatting and removes comments.'));$('detail').append(head,source); 
  } else if (isRecord) {
    const form = await recordFields(schema,current.data,knott,modified);
    if (editor !== current || ticket!==renderTicket || current.tab!=='form') return;
    current.form = form; $('detail').append(form);
  } else renderStructure(current);
  const actions = $('inspector-actions');
  if (isRecord && current.originalId) {
    $('record-menu').hidden = false;
    $('record-actions').append(button('Delete',safe(async()=>{
      if (!confirm(`Delete “${titleOf(current.data)}”? This change will be a local draft until committed.`)) return;
      await operation(async()=>{await knott.remove(stringName,current.originalId); editor = null; dismiss(true); await reloadCollection();}); notify(draftNotice('Knot removal saved'));
    }),'quiet','trash'));
    $('record-actions').append(button('Duplicate',safe(async()=>{
      if (!canLeave()) return;
      const copy=structuredClone(current.data); delete copy.id;
      const primary=schema.presentation?.primary;
      if (primary && typeof copy[primary] === 'string') copy[primary] += ' (copy)';
      await openRecord(copy,true,true);
    }),'quiet','copy'));
  }
  const save=button('Save',safe(saveEditor),'primary','floppy-disk');save.title='Save local draft';actions.append(el('span',null,'grow'),save);
}
async function saveEditor() {
  if (uiBusy || !editor || !['record','schema'].includes(editor.kind)) return;
  const wasHidden=$('inspector').hidden;
  const current=editor; clearError();
  if (current.tab === 'form' && current.form && !current.form.reportValidity()) return;
  applySource();
  await operation(async()=>{
    if (current.kind === 'record') {
      let record;
      if (current.originalId) {
        if (current.data.id !== current.originalId) throw new Error('A knot id is stable and cannot be changed.');
        const records = await knott.get(stringName), index = records.findIndex(item=>item.id===current.originalId);
        if (index<0) throw new Error('This knot no longer exists. Close the inspector and reload the string.');
        record = structuredClone(current.data); records[index] = record;
        await knott.stageFile(manifest.strings[stringName].data,stringify(records));
      } else record=await knott.add(stringName,current.data);
      current.data=record; current.originalId=record.id; selected=record.id;
    } else { await knott.setSchema(stringName,current.data); schema=await knott.schema(stringName); current.originalKeys=new Set(schema.fields.map(f=>f.name)); }
    current.dirty=false; $('structure-state').hidden=true; current.source = current.tab === 'source' ? stringify(current.data) : null;
    await reloadCollection(); if(!wasHidden)await renderEditor();
  });
  notify(draftNotice('Saved'));
}
async function reloadCollection() {
  await renderNav();
  if (context === 'string' && stringName && manifest.strings[stringName]) {
    [schema,knots]=await Promise.all([knott.schema(stringName),knott.get(stringName)]); referenceLabels=await referenceMap(schema); renderRecords();
  }
  updateStatus();
}
function formField(label, value, onInput, {type='text',hint,readOnly=false,options} = {}) {
  const wrapper=el('div',null,'field'), id=`control-${crypto.randomUUID()}`, text=el('label',label); text.htmlFor=id;
  let input;
  if (options) { input=el('select'); for (const option of options) { const node=el('option',typeof option==='string'?option:option.label); node.value=typeof option==='string'?option:option.value; input.append(node); } }
  else if (type==='textarea') { input=el('textarea'); input.rows=3; }
  else { input=el('input'); input.type=type; }
  input.id=id; input.value=value ?? ''; input.readOnly=readOnly;
  input.addEventListener(options?'change':'input',()=>onInput(input.value,input));
  const head=el('div',null,'field-head'); head.append(text); if(hint)head.append(helpHint(hint,`Help: ${label}`)); wrapper.append(head,input);
  return {wrapper,input};
}
function toggle(label, checked, change) { const text=el('label',label,'checkbox-label'), input=el('input'); input.type='checkbox'; input.checked=checked; input.onchange=()=>change(input.checked); text.prepend(input); return text; }
function renderFieldList(current) {
  const root=$('records'), query=$('search').value.trim().toLowerCase(); root.replaceChildren();
  const list=el('div',null,'record-list');
  const pick=async index=>{applySource();current.tab='form';current.openField=index;await renderEditor();if(window.innerWidth<=680)$('inspector-title').focus();};
  current.data.fields.forEach((field,index)=>{
    if(!`${field.label || ''} ${field.name} ${field.type}`.toLowerCase().includes(query))return;
    const row=button('',safe(()=>pick(index)),'record field-list-row'+(current.openField===index?' active':''));
    row.append(el('strong',field.label || field.name),el('span',field.type,'field-list-type'),el('span',field.name,'field-list-key'));
    if(current.openField===index)row.setAttribute('aria-current','true');list.append(row);
  });
  if(!list.children.length)list.append(el('div','No fields','empty'));
  root.append(list);
  if(!query)root.append(button('Presentation',safe(()=>pick('presentation')),'record'+(current.openField==='presentation'?' active':'')));
}
async function addField() {
  if(editor?.kind!=='schema')return;
  applySource();editor.tab='form';
  const fields=editor.data.fields;let index=1;while(fields.some(f=>f.name===`field_${index}`))index++;
  fields.push({name:`field_${index}`,label:'New field',type:'text'});editor.openField=fields.length-1;
  $('search').value='';modified();await renderEditor();$('detail').querySelector('input')?.focus();
}
function renderStructure(current) {
  const root=$('detail'), structure=current.data;
  structure.presentation ||= {primary:structure.fields[0]?.name || 'id',secondary:[]};
  if(current.openField !== 'presentation') {
    const index=current.openField, field=structure.fields[index];
    if(!field){root.append(el('p','Select a field','muted'));return;}
    const body=el('div',null,'structure-field-body');
    const label=formField('Label',field.label || '',value=>{field.label=value;$('inspector-title').textContent=value || field.name;modified();renderFieldList(current);});
    const isExisting=current.originalKeys.has(field.name);
    const key=formField('Field key',field.name,value=>{field.name=value.trim();modified();},{readOnly:isExisting,hint:isExisting?'Existing keys stay stable. Labels can change freely.':'Use a key such as title or player_count.'});
    const type=formField('Type',field.type,value=>{field.type=value;delete field.default;modified();renderEditor();},{options:fieldTypes,hint:'Controls the stored value and the editing control. Existing knots must remain valid.'});
    body.append(label.wrapper,key.wrapper,type.wrapper,formField('Help text',field.description || '',value=>{if(value.trim())field.description=value;else delete field.description;modified();},{type:'textarea',hint:'Optional. Appears only when the field help icon is opened.'}).wrapper,toggle('Required',field.required===true,value=>{field.required=value;modified();}));
    if (field.type === 'number') {
      const row=el('div',null,'field-row');
      for(const [key,label] of [['min','Minimum'],['max','Maximum']]) row.append(formField(label,field[key],value=>{if(value==='')delete field[key];else field[key]=Number(value);modified();},{type:'number'}).wrapper);
      body.append(row,toggle('Whole numbers only',field.integer===true,value=>{field.integer=value;modified();}));
    }
    if (field.type==='select') body.append(formField('Options',(field.options||[]).map(v=>typeof v==='object'?v.value:v).join('\n'),value=>{field.options=value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);modified();},{type:'textarea',hint:'One option per line.'}).wrapper);
    if (field.type==='reference') {
      if (!field.string) field.string=Object.keys(manifest.strings)[0];
      body.append(formField('Reference string',field.string,value=>{field.string=value;delete field.display;modified();},{options:Object.entries(manifest.strings).map(([value,def])=>({value,label:def.label || value}))}).wrapper);
    }
    if(field.type==='boolean') body.append(toggle('Default value: on',field.default===true,value=>{field.default=value;modified();}));
    else if(field.type!=='reference') body.append(formField('Default value',field.type==='list'?(field.default||[]).join('\n'):field.default,value=>{
      if(value==='')delete field.default;
      else field.default=field.type==='number'?Number(value):field.type==='list'?value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean):value;
      modified();
    },{type:field.type==='number'?'number':field.type==='date'?'date':field.type==='list'?'textarea':'text',hint:'Optional. Used for new knots.'}).wrapper);
    const controls=el('div',null,'structure-actions');
    const up=button('',()=>{[structure.fields[index-1],structure.fields[index]]=[structure.fields[index],structure.fields[index-1]];current.openField=index-1;modified();renderEditor();},'icon-button','arrow-up'); up.title='Move field up'; up.disabled=index===0; up.setAttribute('aria-label',`Move ${field.label || field.name} up`);
    const down=button('',()=>{[structure.fields[index],structure.fields[index+1]]=[structure.fields[index+1],structure.fields[index]];current.openField=index+1;modified();renderEditor();},'icon-button','arrow-down'); down.title='Move field down'; down.disabled=index===structure.fields.length-1; down.setAttribute('aria-label',`Move ${field.label || field.name} down`);
    controls.append(up,down,button('Remove field',()=>{
      if (isExisting && !confirm('Remove this field from the editing form? Its stored values will remain in the YAML.')) return;
      structure.fields.splice(index,1); structure.presentation.secondary=(structure.presentation.secondary||[]).filter(key=>key!==field.name);
      if(structure.presentation.primary===field.name)structure.presentation.primary=structure.fields[0]?.name || 'id';
      current.openField=structure.fields.length?Math.min(index,structure.fields.length-1):'presentation'; modified(); renderEditor();
    },'','trash'));body.append(controls);root.append(body); return;
  }
  root.append(formField('Primary label',structure.presentation.primary,value=>{structure.presentation.primary=value;modified();},{hint:'The first column and the main label of a knot.',options:[{value:'id',label:'ID'},...structure.fields.map(f=>({value:f.name,label:f.label || f.name}))]}).wrapper);
  const secondary=el('div',null,'field');const secondaryHead=el('div',null,'field-head');secondaryHead.append(el('span','Supporting fields','field-label'),helpHint('Shown alongside the primary label when the inspector is open. Closing the inspector displays all schema fields.','Help: Supporting fields'));secondary.append(secondaryHead);
  for(const field of structure.fields) secondary.append(toggle(field.label || field.name,(structure.presentation.secondary||[]).includes(field.name),checked=>{const values=new Set(structure.presentation.secondary||[]);checked?values.add(field.name):values.delete(field.name);structure.presentation.secondary=[...values];modified();}));
  root.append(secondary);
}
async function openStructure({skipGuard=false}={}) {
  if(!skipGuard && !canLeave())return;
  bench='strings'; markNav(); $('search').value='';
  selected=null;editor={kind:'schema',data:structuredClone(schema),dirty:false,tab:'form',source:null,originalKeys:new Set(schema.fields.map(f=>f.name)),openField:null};$('inspector').hidden=true;renderRecords();
}
function newString() {
  if(!canLeave())return;
  editor={kind:'new-string',dirty:false}; bench='knots';selected=null;markNav();renderRecords();panel('New string','Strings / Create');
  let label='',key='',keyEdited=false;
  const labelField=formField('String name','',value=>{label=value;if(!keyEdited){key=value.toLowerCase().replace(/[^a-z0-9_-]+/g,'-').replace(/^-|-$/g,'');keyField.input.value=key;}modified();});
  const keyField=formField('String key','',value=>{key=value.trim();keyEdited=true;modified();},{hint:'A short key used in files and the JavaScript API.'});
  $('detail').append(labelField.wrapper,keyField.wrapper);
  $('inspector-actions').append(el('span',null,'grow'),button('Create string',safe(async()=>{
    if(!label.trim())throw new Error('Give the string a name.');
    await operation(async()=>{
      await knott.createString({id:key,label:label.trim(),fields:[{name:'title',label:'Title',type:'text',required:true}]});
      editor.dirty=false;await renderNav();await selectString(key,{initial:true});await openStructure({skipGuard:true});
    });notify(draftNotice('String created'));
  }),'primary'));labelField.input.focus();
}
const systemTheme = matchMedia('(prefers-color-scheme: dark)');
let themePreference='auto';
function applyTheme() {
  const dark=themePreference==='dark'||(themePreference==='auto'&&systemTheme.matches);
  document.documentElement.dataset.theme=dark?'dark':'light';
  const button=$('theme-toggle');
  button.replaceChildren(icon(dark?'moon':'sun'));
  button.title=button.ariaLabel=dark?'Switch to light':'Switch to dark';
  const selector=$('appearance-mode');if(selector)selector.value=themePreference;
}
function setTheme(value) { themePreference=value;savePreference('knott-theme',value);applyTheme(); }
function appearance() {
  if(!canLeave())return;
  bench='knots';selected=null;markNav();editor={kind:'appearance',dirty:false};renderRecords();panel('Appearance','');
  const mode=formField('Mode',themePreference,setTheme,{options:[{value:'auto',label:'Automatic'},{value:'light',label:'Light'},{value:'dark',label:'Dark'}]});mode.input.id='appearance-mode';mode.wrapper.querySelector('label').htmlFor=mode.input.id;
  $('detail').append(mode.wrapper,formField('Density',document.documentElement.dataset.density || 'comfortable',value=>{document.documentElement.dataset.density=value;savePreference('knott-density',value);},{options:['comfortable','compact']}).wrapper);
  $('inspector-actions').append(el('span',null,'grow'),button('Done',()=>dismiss(),'primary'));
}
function savePreference(key,value) { try{localStorage.setItem(key,value);}catch{notify('This preference will last for this visit only.');} }
async function openRepository() {
  if(!canLeave())return;
  bench='knots';selected=null;markNav();editor={kind:'repository',dirty:false};renderRecords();panel('Repository','');
  const explanation=el('p',repository?'Connected':'Not connected','info');$('detail').append(explanation);
  const repo=formField('GitHub repository',repoSettings.owner?`${repoSettings.owner}/${repoSettings.repo}`:'',()=>{},{hint:'owner/repository'});
  const branch=formField('Branch',repoSettings.branch || 'main',()=>{});
  const token=formField('Access token','',()=>{},{type:'password',hint:'A fine-grained token for this repository with Contents: read and write. Kept in memory for this session only.'});token.input.autocomplete='off';token.input.spellcheck=false;
  $('detail').append(repo.wrapper,branch.wrapper,token.wrapper);
  const connect=button(repository?'Reconnect':'Connect repository',safe(async()=>{
    const parts=repo.input.value.trim().replace(/^https:\/\/github.com\//,'').replace(/\/$/,'').split('/');
    if(parts.length!==2||!parts.every(Boolean))throw new Error('Enter a repository as owner/repository.');
    if(!token.input.value.trim())throw new Error('Enter an access token for this editing session.');
    const settings={owner:parts[0],repo:parts[1].replace(/\.git$/,''),branch:branch.input.value.trim() || 'main'};
    connect.disabled=true;connect.textContent='Connecting…';
    try {
      await operation(async()=>{
        const next=new GitHubRepository({...settings,token:token.input.value.trim()});await next.connect();
        repository?.disconnect();repository=next;repoSettings=settings;token.input.value='';savePreference('knott-repository',JSON.stringify(settings));
      });await openRepository();notify('Repository connected. Review pending files before committing.');
    }finally{connect.disabled=false;connect.textContent='Connect repository';}
  }),'primary');
  $('inspector-actions').append(connect);
  if(repository)$('inspector-actions').append(button('Disconnect',()=>{repository.disconnect();repository=null;updateStatus();openRepository();notify('Disconnected. Local drafts are retained.');}));
  const changes=knott.changes();
  const heading=el('div',null,'section-heading');heading.append(el('h3','Local drafts'),el('span',String(changes.length),'small muted'));$('detail').append(heading);
  const exportButton=button('Export drafts',()=>exportDrafts());exportButton.disabled=!changes.length;
  const reset=button('Discard saved drafts',safe(async()=>{
    if(!confirm('Discard every saved local draft and return to the published files? Export your drafts first if you want to keep them.'))return;
    await operation(async()=>{await knott.resetDrafts();editor=null;dismiss(true);await renderNav();});
    if(!manifest.strings[stringName])stringName=Object.keys(manifest.strings)[0];
    if(stringName)await selectString(stringName);else newString();
    notify('Local drafts discarded. Published files remain unchanged.');
  }),'quiet');reset.disabled=!changes.length;
  $('detail').append(exportButton,reset);
}
function exportDrafts() {
  const changes=knott.changes();if(!changes.length){notify('There are no saved drafts to export.');return;}
  download('knott-drafts.tar',tarFiles(changes));notify(`${changes.length} changed file${changes.length===1?'':'s'} exported. Drafts remain here until committed or discarded.`);
}
function showCommit() {
  if(!canLeave())return;
  bench='knots';selected=null;markNav();editor={kind:'commit',dirty:false};renderRecords();panel('Commit changes','');
  const changes=knott.changes();
  $('detail').append(el('p',`${changes.length} changed file${changes.length===1?'':'s'}. Review the source below; all files will be saved in one commit.`, 'info'));
  const files=el('div',null,'file-list');
  for(const file of changes){const detail=el('details'),summary=el('summary',file.path);detail.append(summary,el('pre',file.source));files.append(detail);} $('detail').append(files);
  const message=formField('Commit message','Update Knott data',()=>{});$('detail').append(message.wrapper);
  $('detail').append(el('p',repository?`${repoSettings.owner}/${repoSettings.repo} · ${repoSettings.branch}`:'Connect a repository to commit, or export these drafts for local Git.','hint'));
  $('inspector-actions').append(button('Export drafts',exportDrafts),el('span',null,'grow'));
  if(!repository){$('inspector-actions').append(button('Connect repository',safe(openRepository),'primary'));return;}
  const commit=button('Commit to GitHub',safe(async()=>{
    if(!message.input.value.trim())throw new Error('Add a commit message.');
    const pending=knott.changes();if(!pending.length)return;
    await operation(async()=>{
      commit.disabled=true;commit.textContent='Committing…';
      const result=await repository.commit(pending,message.input.value.trim());await knott.acceptChanges(pending);editor=null;dismiss(true);await reloadCollection();
      notify(`Committed ${pending.length} file${pending.length===1?'':'s'} to ${repoSettings.branch}${result?.sha?` · ${result.sha.slice(0,7)}`:''}.`);
    }).finally(()=>{commit.disabled=false;commit.textContent='Commit to GitHub';});
  }),'primary');$('inspector-actions').append(commit);
}

$('save-structure').onclick=safe(saveEditor);
$('new').onclick=safe(()=>bench==='strings'?addField():newRecord());
$('bench').onchange=safe(async()=>{const next=$('bench').value;if(!canLeave()){markNav();return;}if(!schema){markNav();return;}if(next==='strings')await openStructure({skipGuard:true});else{dismiss(true);$('search').value='';renderRecords();}});
$('strings').onchange=safe(async()=>{const next=$('strings').value;if(next==='@new-string'){markNav();newString();}else if(canLeave()){await operation(()=>selectString(next,{initial:true})).catch(error=>{markNav();throw error;});}else markNav();});
$('search').oninput=renderRecords;$('list-view').onclick=()=>{view='list';renderRecords();};$('table-view').onclick=()=>{view='table';renderRecords();};
function closeEditor(){if(uiBusy)return;if(editor?.kind==='schema'){try{applySource();editor.tab='form';editor.openField=null;$('inspector').hidden=true;markNav();renderFieldList(editor);}catch(error){showError(error);}return;}dismiss();}
$('close').onclick=closeEditor;$('form-tab').onclick=safe(()=>switchEditorTab('form'));$('source-tab').onclick=safe(()=>switchEditorTab('source'));
$('appearance').onclick=appearance;$('project-settings').onclick=safe(openRepository);$('commit').onclick=showCommit;
$('export-string').onclick=safe(async()=>{if(stringName)download(`${stringName}.yaml`,await knott.readFile(manifest.strings[stringName].data),'text/yaml');});
$('theme-toggle').onclick=()=>setTheme(document.documentElement.dataset.theme==='dark'?'light':'dark');
systemTheme.addEventListener('change',()=>{if(themePreference==='auto')applyTheme();});
document.addEventListener('click',event=>{document.querySelectorAll('details.menu[open],details.field-help[open]').forEach(menu=>{if(!menu.contains(event.target)||event.target.closest('.menu-popover button,.menu-popover a'))menu.open=false;});});
window.addEventListener('beforeunload',event=>{if(editor?.dirty||(!knott.status().storageAvailable && knott.changes().length)){event.preventDefault();event.returnValue='';}});
document.addEventListener('keydown',event=>{if(event.key==='Escape'){const menus=[...document.querySelectorAll('details[open].menu,details[open].field-help')];if(menus.length){menus.forEach(menu=>menu.open=false);return;}if(!$('inspector').hidden)closeEditor();}if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='s'&&['record','schema'].includes(editor?.kind)){event.preventDefault();safe(saveEditor)();}});
try { const saved=localStorage.getItem('knott-theme');themePreference=['light','dark','auto'].includes(saved)?saved:'auto';document.documentElement.dataset.density=localStorage.getItem('knott-density') || 'comfortable';repoSettings=JSON.parse(localStorage.getItem('knott-repository') || '{}'); }catch{}applyTheme();
knott.subscribe('*',safe(async()=>{await renderNav();if(context==='string'&&manifest.strings[stringName]){knots=await knott.get(stringName);renderRecords();}updateStatus();}));
try{
  await renderNav();const first=Object.keys(manifest.strings)[0];
  if(first)await selectString(first,{initial:true});else{$('new').hidden=true;$('toolbar').hidden=true;newString();}
}catch(error){$('heading').textContent='Unable to load';showError(error);}
