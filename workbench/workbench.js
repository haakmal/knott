import { knott } from '../core/knott.js';
import { parse, stringify } from '../core/yaml.js';
import { GitHubRepository } from '../core/github.js';
import { assertSchema } from '../core/validation.js';
import { el, button, display, download, tarFiles } from './dom.js';
import { recordFields, fieldTypes } from './fields.js';
import { mountLoom } from './loom.js';

const $ = id => document.getElementById(id);
let manifest, stringName, schema, knots = [], selected = null, view = 'list', context = 'string';
let editor = null, loom = null, repository = null, repoSettings = {}, request = 0, renderTicket = 0, toastTimer, referenceLabels = {};
let uiBusy = false;
const safe = action => (...args) => Promise.resolve().then(() => action(...args)).catch(showError);
const titleOf = record => display(record[schema?.presentation?.primary || 'title'] ?? record.id);
function notify(message) {
  $('toast').textContent = message; $('toast').hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').hidden = true, 5500);
  $('status').textContent = knott.status().storageWarning || message;
}
function draftNotice(action = 'Draft saved') {
  return knott.status().storageAvailable ? `${action} on this device. Commit changes to save it to Git.` : `${action} for this visit only. Export drafts before leaving.`;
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
  $('commit').disabled = !count || uiBusy;
  $('connection-status').textContent = repository ? `${repoSettings.repo} / ${repoSettings.branch}` : 'On this device';
  $('file-status').textContent = count ? `${count} file${count === 1 ? '' : 's'} pending` : 'Drafts stay on this device';
  $('status').textContent = status.storageWarning || (count ? 'Local drafts saved · ready to commit' : 'Workspace ready');
}
function modified() {
  if (!editor) return;
  editor.dirty = true; $('edit-state').textContent = 'Unsaved'; clearError();
}
function canLeave(includeLoom = false) {
  if (uiBusy) return false;
  if (editor?.dirty && !confirm('Discard the unsaved changes in this inspector? Previously saved drafts will remain.')) return false;
  if (includeLoom && loom?.hasUnsaved() && !confirm('Discard the unsaved weave configuration?')) return false;
  return true;
}
function panel(title, kind, tabs = false) {
  $('inspector').hidden = false; $('inspector-title').textContent = title; $('inspector-type').textContent = kind;
  $('inspector-tabs').hidden = !tabs; $('edit-state').textContent = editor?.dirty ? 'Unsaved' : '';
  $('detail').replaceChildren(); $('inspector-actions').replaceChildren(); clearError();
}
function dismiss(force = false) {
  if (!force && !canLeave()) return;
  editor = null; selected = null; $('inspector').hidden = true; clearError();
  renderRecords();
}
function leaveLoom() { if (loom) { loom.destroy(); loom = null; } }
function markNav() {
  document.querySelectorAll('.navigator .nav-item').forEach(item => item.classList.remove('active'));
  if (context === 'loom') $('loom').classList.add('active');
  else document.querySelector(`[data-string="${CSS.escape(stringName || '')}"]`)?.classList.add('active');
}
async function renderNav() {
  manifest = await knott.config(); $('project').textContent = manifest.project?.name || 'Workbench';
  const items = await Promise.all(Object.entries(manifest.strings).map(async ([name, definition]) => {
    const item = button('', safe(() => selectString(name)), 'nav-item'); item.dataset.string = name;
    item.append(el('span', '≡', 'nav-icon'), el('span', definition.label || name), el('span', String((await knott.get(name)).length), 'nav-count'));
    return item;
  }));
  $('strings').replaceChildren(...items); markNav();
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
  if (!initial && !canLeave(true)) return;
  leaveLoom(); editor = null; selected = null; $('inspector').hidden = true;
  const ticket = ++request;
  const [structure, records] = await Promise.all([knott.schema(name), knott.get(name)]);
  if (ticket !== request) return;
  const labels=await referenceMap(structure);
  if(ticket!==request)return;
  stringName = name; schema = structure; knots = records; context = 'string'; referenceLabels=labels;
  $('crumb').textContent = 'Strings / Collection'; $('heading').textContent = manifest.strings[name].label || name;
  $('new').hidden = false; $('toolbar').hidden = false; $('search').value = '';
  $('browser').classList.remove('loom-browser'); markNav(); renderRecords(); updateStatus();
  if (initial && knots.length && window.innerWidth > 850) await openRecord(knots[0], false, true);
}
function renderRecords() {
  if (context !== 'string' || !schema) return;
  const query = $('search').value.trim().toLowerCase();
  const records = knots.filter(k => [JSON.stringify(k), ...Object.keys(referenceLabels).map(key => fieldValue(k,key))].join(' ').toLowerCase().includes(query));
  $('summary').textContent = query ? `${records.length} matching · ${knots.length} knots in this string` : `${knots.length} knots · ${schema.fields.length} fields`;
  $('list-view').setAttribute('aria-pressed',String(view === 'list')); $('table-view').setAttribute('aria-pressed',String(view === 'table'));
  const root = $('records'); root.replaceChildren();
  if (!records.length) {
    const empty = el('div', null, 'empty'); empty.append(el('h3',query ? 'No matching knots' : 'An empty string'), el('p',query ? 'Try another search, or clear the search field.' : 'Add your first knot to give this string something to hold.'));
    if (!query) empty.append(button('+ New knot', safe(() => newRecord()), 'primary'));
    root.append(empty); return;
  }
  if (view === 'table') {
    const wrap = el('div',null,'table-wrap'), table = el('table'), thead = el('thead'), header = el('tr');
    const columns = [...new Set([schema.presentation?.primary || schema.fields[0]?.name || 'id', ...(schema.presentation?.secondary || [])])];
    for (const name of columns) { const th = el('th',schema.fields.find(f => f.name === name)?.label || name); th.scope = 'col'; header.append(th); }
    thead.append(header); table.append(thead); const body = el('tbody');
    for (const knot of records) {
      const row = el('tr'); row.classList.toggle('active',selected === knot.id);
      columns.forEach((name, index) => { const cell = el('td'); if (index === 0) cell.append(button(fieldValue(knot,name),safe(() => openRecord(knot)))); else cell.textContent = fieldValue(knot,name); row.append(cell); }); body.append(row);
    }
    table.append(body); wrap.append(table); root.append(wrap);
  } else {
    const heading = el('div',null,'list-heading'); heading.append(el('span',schema.fields.find(f => f.name === schema.presentation?.primary)?.label || 'Knot'),el('span','Inspect'));
    const list = el('div',null,'record-list');
    records.forEach((knot,index) => {
      const row = button('',safe(() => openRecord(knot)),'record' + (selected === knot.id ? ' active' : ''));
      row.setAttribute('aria-label',`Inspect ${fieldValue(knot,schema.presentation?.primary || 'title')}`);
      if (selected === knot.id) row.setAttribute('aria-current','true');
      const text = el('span'); text.append(el('strong',fieldValue(knot,schema.presentation?.primary || 'title')));
      const secondary = (schema.presentation?.secondary || []).map(name => {
        const field = schema.fields.find(f => f.name === name); const value = fieldValue(knot,name);
        return field?.type === 'number' ? `${field.label || name}: ${value}` : value;
      }).filter(value => value !== '—').join(' · ');
      if (secondary) text.append(el('span',secondary,'meta'));
      row.append(el('span',String(index+1).padStart(2,'0'),'record-number'),text,el('span','↗','arrow')); list.append(row);
    }); root.append(heading,list);
  }
  const note = el('div',null,'collection-note'); note.append(el('span','Select a knot to inspect and edit it.'),button('Export YAML',safe(async () => download(`${stringName}.yaml`, await knott.readFile(manifest.strings[stringName].data),'text/yaml')),'quiet'));
  root.append(note);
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
}
function applySource() {
  if (!editor || editor.tab !== 'source') return;
  const parsed = parse(editor.source);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Use a YAML mapping for this record or structure.');
  if (editor.kind === 'record' && editor.originalId && parsed.id !== editor.originalId) throw new Error('Keep the existing id unchanged. It connects this knot to its references.');
  if (editor.kind === 'schema') assertSchema(parsed);
  editor.data = parsed;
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
  panel(isRecord ? current.originalId ? titleOf(current.data) : 'New knot' : 'String structure', `${isRecord ? 'Knot' : 'Structure'} / ${manifest.strings[stringName].label}`,true);
  $('form-tab').setAttribute('aria-pressed',String(current.tab === 'form')); $('source-tab').setAttribute('aria-pressed',String(current.tab === 'source'));
  if (current.tab === 'source') {
    const label = el('label','YAML source','field-label'), source = el('textarea',null,'source-editor'); source.id = 'yaml-source'; label.htmlFor = source.id;
    source.value = current.source ?? stringify(current.data); current.source = source.value; source.spellcheck = false;
    source.addEventListener('input',()=>{ current.source = source.value; modified(); });
    $('detail').append(label,source,el('p','The form and source edit the same draft. Comments and formatting are normalised when saving.','hint'));
  } else if (isRecord) {
    const form = await recordFields(schema,current.data,knott,modified);
    if (editor !== current || ticket!==renderTicket || current.tab!=='form') return;
    current.form = form; $('detail').append(form);
    if (current.originalId) $('detail').append(el('div',`id / ${current.originalId}`,'id-note'));
  } else renderStructure(current);
  const actions = $('inspector-actions');
  actions.append(el('p','Save a draft here. Commit pending files when you are ready.','hint'));
  if (isRecord && current.originalId) {
    actions.append(button('Delete',safe(async()=>{
      if (!confirm(`Delete “${titleOf(current.data)}”? This change will be a local draft until committed.`)) return;
      await operation(async()=>{await knott.remove(stringName,current.originalId); editor = null; dismiss(true); await reloadCollection();}); notify(draftNotice('Knot removal saved'));
    }),'quiet'));
    actions.append(button('Duplicate',safe(async()=>{
      if (!canLeave()) return;
      const copy=structuredClone(current.data); delete copy.id;
      const primary=schema.presentation?.primary;
      if (primary && typeof copy[primary] === 'string') copy[primary] += ' (copy)';
      await openRecord(copy,true,true);
    }),'quiet'));
  }
  actions.append(el('span',null,'grow'),button('Save draft',safe(saveEditor),'primary'));
}
async function saveEditor() {
  if (uiBusy || !editor || !['record','schema'].includes(editor.kind)) return;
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
    current.dirty=false; current.source = current.tab === 'source' ? stringify(current.data) : null;
    await reloadCollection(); await renderEditor();
  });
  notify(draftNotice());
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
  wrapper.append(text,input); if (hint) wrapper.append(el('p',hint,'hint'));
  return {wrapper,input};
}
function toggle(label, checked, change) { const text=el('label',label,'checkbox-label'), input=el('input'); input.type='checkbox'; input.checked=checked; input.onchange=()=>change(input.checked); text.prepend(input); return text; }
function renderStructure(current) {
  const root=$('detail'), structure=current.data;
  structure.presentation ||= {primary:structure.fields[0]?.name || 'id',secondary:[]};
  const intro=el('p','Define the fields each knot can hold. Changes are checked against the knots already in this string.','hint'); root.append(intro);
  const fieldsHeading=el('div',null,'section-heading'); fieldsHeading.append(el('h3','Fields'),el('span',String(structure.fields.length),'small muted')); root.append(fieldsHeading);
  structure.fields.forEach((field,index)=>{
    const item=el('details',null,'structure-field'); item.open=current.openField===index;
    item.ontoggle=()=>{if(item.open)current.openField=index;};
    const summary=el('summary'), fieldName=el('span',field.label || field.name || 'New field'); summary.append(fieldName,el('span',field.type,'field-type')); item.append(summary);
    const body=el('div',null,'structure-field-body');
    const label=formField('Label',field.label || '',value=>{field.label=value;fieldName.textContent=value || field.name;modified();});
    const isExisting=current.originalKeys.has(field.name);
    const key=formField('Field key',field.name,value=>{field.name=value.trim();modified();},{readOnly:isExisting,hint:isExisting?'Existing keys stay stable. Labels can change freely.':'Use a key such as title or player_count.'});
    const type=formField('Type',field.type,value=>{field.type=value;delete field.default;modified();renderEditor();},{options:fieldTypes});
    body.append(label.wrapper,key.wrapper,type.wrapper,toggle('Required',field.required===true,value=>{field.required=value;modified();}));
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
    const up=button('↑',()=>{[structure.fields[index-1],structure.fields[index]]=[structure.fields[index],structure.fields[index-1]];current.openField=index-1;modified();renderEditor();}); up.disabled=index===0; up.setAttribute('aria-label',`Move ${field.label || field.name} up`);
    const down=button('↓',()=>{[structure.fields[index],structure.fields[index+1]]=[structure.fields[index+1],structure.fields[index]];current.openField=index+1;modified();renderEditor();}); down.disabled=index===structure.fields.length-1; down.setAttribute('aria-label',`Move ${field.label || field.name} down`);
    controls.append(up,down,button('Remove field',()=>{
      if (isExisting && !confirm('Remove this field from the editing form? Its stored values will remain in the YAML.')) return;
      structure.fields.splice(index,1); structure.presentation.secondary=(structure.presentation.secondary||[]).filter(key=>key!==field.name);
      if(structure.presentation.primary===field.name)structure.presentation.primary=structure.fields[0]?.name || 'id';
      modified(); renderEditor();
    }));body.append(controls);item.append(body);root.append(item);
  });
  root.append(button('+ Add field',()=>{
    let index=1;while(structure.fields.some(f=>f.name===`field_${index}`))index++;
    structure.fields.push({name:`field_${index}`,label:'New field',type:'text'});current.openField=structure.fields.length-1;modified();renderEditor();
  },'block-button'));
  const presentation=el('div',null,'section-heading');presentation.append(el('h3','Presentation'));root.append(presentation);
  root.append(formField('Primary label',structure.presentation.primary,value=>{structure.presentation.primary=value;modified();},{options:[{value:'id',label:'ID'},...structure.fields.map(f=>({value:f.name,label:f.label || f.name}))]}).wrapper);
  const secondary=el('div',null,'field');secondary.append(el('span','Supporting fields','field-label'));
  for(const field of structure.fields) secondary.append(toggle(field.label || field.name,(structure.presentation.secondary||[]).includes(field.name),checked=>{const values=new Set(structure.presentation.secondary||[]);checked?values.add(field.name):values.delete(field.name);structure.presentation.secondary=[...values];modified();}));
  root.append(secondary);
}
async function openStructure({skipGuard=false}={}) {
  if(!skipGuard && !canLeave())return;
  selected=null;editor={kind:'schema',data:structuredClone(schema),dirty:false,tab:'form',source:null,originalKeys:new Set(schema.fields.map(f=>f.name)),openField:-1};renderRecords();await renderEditor();
}
function newString() {
  if(!canLeave())return;
  editor={kind:'new-string',dirty:false};panel('New string','Strings / Create');
  let label='',key='',keyEdited=false;
  const labelField=formField('String name','',value=>{label=value;if(!keyEdited){key=value.toLowerCase().replace(/[^a-z0-9_-]+/g,'-').replace(/^-|-$/g,'');keyField.input.value=key;}modified();});
  const keyField=formField('String key','',value=>{key=value.trim();keyEdited=true;modified();},{hint:'A short key used in files and the JavaScript API.'});
  $('detail').append(labelField.wrapper,keyField.wrapper,el('p','Start with a required Title field. Add your other fields in Structure.','info'));
  $('inspector-actions').append(el('span',null,'grow'),button('Create string',safe(async()=>{
    if(!label.trim())throw new Error('Give the string a name.');
    if(loom?.hasUnsaved() && !confirm('Creating this string will leave the Loom. Discard its unsaved configuration?'))return;
    await operation(async()=>{
      await knott.createString({id:key,label:label.trim(),fields:[{name:'title',label:'Title',type:'text',required:true}]});
      editor.dirty=false;await renderNav();await selectString(key,{initial:true});await openStructure({skipGuard:true});
    });notify(draftNotice('String created'));
  }),'primary'));labelField.input.focus();
}
async function openLoom() {
  if(!canLeave(true))return;
  ++request;leaveLoom();dismiss(true);context='loom';markNav();
  $('crumb').textContent='Workbench / Loom';$('heading').textContent='Make a weave';$('summary').textContent='Connect your data. Test an idea. Take the code.';
  $('new').hidden=true;$('toolbar').hidden=true;$('records').replaceChildren();$('browser').classList.add('loom-browser');
  loom=await mountLoom({host:$('records'),knott,notify,onDirty:updateStatus});
}
function appearance() {
  if(!canLeave())return;
  editor={kind:'appearance',dirty:false};panel('Appearance','Workbench / Preferences');
  const swatches=el('div',null,'theme-swatches');
  for(const theme of ['light','dark']) {
    const choice=button('',()=>{document.documentElement.dataset.theme=theme;savePreference('knott-theme',theme);appearance();},'theme-choice');choice.setAttribute('aria-pressed',String(document.documentElement.dataset.theme===theme));
    choice.append(el('span',null,`theme-swatch ${theme}`),el('span',theme==='light'?'Light':'Dark'));swatches.append(choice);
  }
  $('detail').append(swatches,formField('Density',document.documentElement.dataset.density || 'comfortable',value=>{document.documentElement.dataset.density=value;savePreference('knott-density',value);},{options:['comfortable','compact']}).wrapper,
    el('p','These preferences stay in this browser. Change the theme stylesheet to make Knott your own.','info'),el('p','workbench/themes/default.css','id-note'));
  $('inspector-actions').append(el('span','Appearance applies immediately.','hint'));
}
function savePreference(key,value) { try{localStorage.setItem(key,value);}catch{notify('This preference will last for this visit only.');} }
async function openRepository() {
  if(!canLeave())return;
  editor={kind:'repository',dirty:false};panel('Repository','Project / Git connection');
  const explanation=el('p',repository?'Connected for this editing session.':'Connect to commit drafts. You can also export the changed files and use Git locally.','info');$('detail').append(explanation);
  const repo=formField('GitHub repository',repoSettings.owner?`${repoSettings.owner}/${repoSettings.repo}`:'',()=>{},{hint:'owner/repository'});
  const branch=formField('Branch',repoSettings.branch || 'main',()=>{});
  const token=formField('Access token','',()=>{},{type:'password',hint:'A fine-grained token for this repository with Contents: read and write. Kept in memory for this session only.'});token.input.autocomplete='off';token.input.spellcheck=false;
  $('detail').append(el('div',null,'section-heading'),repo.wrapper,branch.wrapper,token.wrapper);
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
    if(context==='loom')await openLoom();else if(stringName)await selectString(stringName);
    notify('Local drafts discarded. Published files remain unchanged.');
  }),'quiet');reset.disabled=!changes.length;
  $('detail').append(el('p','Export creates a TAR of changed YAML files. Extract it into your local repository to save through your usual Git workflow.','hint'),exportButton,reset);
}
function exportDrafts() {
  const changes=knott.changes();if(!changes.length){notify('There are no saved drafts to export.');return;}
  download('knott-drafts.tar',tarFiles(changes));notify(`${changes.length} changed file${changes.length===1?'':'s'} exported. Drafts remain here until committed or discarded.`);
}
function showCommit() {
  if(!canLeave())return;
  editor={kind:'commit',dirty:false};panel('Commit changes','Git / Review');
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

$('new').onclick=safe(newRecord);$('new-string').onclick=safe(newString);$('structure').onclick=safe(openStructure);
$('search').oninput=renderRecords;$('list-view').onclick=()=>{view='list';renderRecords();};$('table-view').onclick=()=>{view='table';renderRecords();};
$('close').onclick=()=>dismiss();$('form-tab').onclick=safe(()=>switchEditorTab('form'));$('source-tab').onclick=safe(()=>switchEditorTab('source'));
$('loom').onclick=safe(openLoom);$('appearance').onclick=appearance;$('project-settings').onclick=safe(openRepository);$('commit').onclick=showCommit;
window.addEventListener('beforeunload',event=>{if(editor?.dirty||loom?.hasUnsaved()||(!knott.status().storageAvailable && knott.changes().length)){event.preventDefault();event.returnValue='';}});
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!$('inspector').hidden)dismiss();if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==='s'&&['record','schema'].includes(editor?.kind)){event.preventDefault();safe(saveEditor)();}});
try { document.documentElement.dataset.theme=localStorage.getItem('knott-theme') || 'light';document.documentElement.dataset.density=localStorage.getItem('knott-density') || 'comfortable';repoSettings=JSON.parse(localStorage.getItem('knott-repository') || '{}'); }catch{document.documentElement.dataset.theme='light';}
knott.subscribe('*',safe(async()=>{await renderNav();if(context==='string'&&manifest.strings[stringName]){knots=await knott.get(stringName);renderRecords();}updateStatus();}));
try{
  await renderNav();const first=Object.keys(manifest.strings)[0];
  if(first)await selectString(first,{initial:true});else{$('heading').textContent='Your workbench';$('summary').textContent='Create a string to begin.';$('new').hidden=true;$('toolbar').hidden=true;newString();}
}catch(error){$('heading').textContent='Unable to load';$('summary').textContent='Serve the project over HTTP from its root folder.';showError(error);}
