import {parse, stringify} from '../core/yaml.js';
import {operators, select, runWeave, generateSnippet} from '../../fabric/weaves/runtime.js';

const make = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
};
const clone = value => structuredClone(value);
const stringifyValue = value => Array.isArray(value) ? value.join(', ') : value == null ? '' : String(value);
const STYLE = `
.loom{--loom-line:var(--border,#dedede);--loom-surface:var(--surface,#f6f6f6);--loom-muted:var(--muted,#666);display:flex;flex-direction:column;gap:22px}
.loom button{white-space:normal}.loom-bar{display:flex;align-items:flex-end;gap:8px;flex-wrap:wrap}.loom-bar>label{max-width:340px;flex:1;min-width:190px}.loom label{font-size:12px;display:block;font-weight:600}.loom label>input,.loom label>select,.loom label>textarea{margin-top:6px}.loom input,.loom select,.loom textarea{font-weight:400}.loom select{min-width:0}.loom button{font-size:12px}.loom-split{display:grid;grid-template-columns:minmax(250px,.9fr) minmax(280px,1.25fr);gap:28px}.loom-config{display:flex;flex-direction:column;gap:20px}.loom-section{border-top:1px solid var(--loom-line);padding-top:16px;display:flex;flex-direction:column;gap:12px}.loom-section h3{font-size:12px;margin:0}.loom-type{display:flex;gap:5px}.loom-type button{flex:1}.loom-type button[aria-pressed=true]{background:var(--text,#171717);color:var(--bg,#fff);border-color:var(--text,#171717)}.loom-hint{color:var(--loom-muted);font-size:12px;line-height:1.55;margin:0}.loom-rule{border:1px solid var(--loom-line);padding:10px;display:grid;grid-template-columns:1fr 1fr;gap:8px}.loom-rule label{font-size:11px}.loom-rule select,.loom-rule input{padding:8px}.loom-rule-footer{grid-column:1/-1;display:flex;justify-content:flex-end}.loom-rule-footer button{padding:4px 8px}.loom .loom-empty-rules{font-size:12px;color:var(--loom-muted);margin:0}.loom-choice{display:flex!important;gap:8px;align-items:center;font-weight:400!important;margin:8px 0}.loom-choice input{width:auto!important;margin:0!important}.loom details{font-size:12px}.loom summary{cursor:pointer;font-weight:600}.loom-specific{max-height:160px;overflow:auto;padding:6px 0}.loom-tabs{display:flex;border-bottom:1px solid var(--loom-line);gap:0;margin-bottom:18px}.loom-tabs button{border:0;border-bottom:2px solid transparent;border-radius:0;background:transparent;padding:9px 15px}.loom-tabs button[aria-pressed=true]{border-bottom-color:var(--text,#171717);font-weight:600}.loom-test-header{display:flex;justify-content:space-between;gap:10px;align-items:center;margin-bottom:14px}.loom-badge{border:1px solid var(--loom-line);padding:3px 7px;font-size:10px;letter-spacing:.03em;text-transform:uppercase}.loom-preview{border:1px solid var(--loom-line);padding:28px;min-height:280px;display:flex;flex-direction:column;justify-content:center;gap:18px}.loom-preview h3{font-size:14px;font-weight:500;color:var(--loom-muted);margin:0}.loom-preview-result{font-size:clamp(26px,3vw,42px);letter-spacing:-.04em;line-height:1.15;overflow-wrap:anywhere}.loom-preview ul{padding-left:20px;margin:0;font-size:15px;line-height:2}.loom-preview button{align-self:flex-start}.loom-preview .loom-count{font-size:64px;letter-spacing:-.07em;line-height:1}.loom-code{display:flex;flex-direction:column;gap:12px}.loom-code pre,.loom-data pre{font-size:11px;line-height:1.6;max-height:470px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere}.loom-copy-row{display:flex;gap:8px;align-items:center;justify-content:space-between}.loom-error{border:1px solid var(--text,#171717);padding:12px;font-size:12px;line-height:1.5}.loom-footer{display:flex;gap:8px;justify-content:space-between;align-items:center;border-top:1px solid var(--loom-line);padding-top:14px}.loom-counts{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-bottom:18px}.loom-counts strong{font-size:23px;font-weight:500;display:block}.loom-counts span{font-size:11px;color:var(--loom-muted)}.loom-note{font-size:11px;color:var(--loom-muted);line-height:1.5;margin-top:14px}.loom-error:empty{display:none}@media(max-width:1100px){.loom-split{grid-template-columns:1fr;gap:24px}.loom-config{display:grid;grid-template-columns:1fr 1fr;align-items:start}.loom-config>.loom-section{grid-column:1/-1}.loom-test{min-width:0}}@media(max-width:540px){.loom-config{display:flex}.loom-bar>label{flex-basis:100%;max-width:none}.loom-preview{padding:20px}.loom-rule{grid-template-columns:1fr}.loom-rule-footer{grid-column:auto}}
`;

/** The Loom is a workbench view. It saves plain configuration; previews never write. */
export async function mountLoom({host, knott, notify = () => {}, onDirty = () => {}}) {
  let alive = true, loading = 0, schema = {fields: []}, knots = [], saved = [], selected = '', tab = 'preview';
  let current, clean = '', result = null, basePath = './', errorText = '', sourceError = '';
  let busy = false, sourceLoading = false, refreshPending = false;
  const manifest = await knott.config();
  const strings = Object.entries(manifest.strings ?? {});
  const first = strings[0]?.[0] ?? '';
  try {saved = parse(await knott.readFile('fabric/weaves/saved.yaml')) ?? [];} catch (error) {
    if (!/404|not found|ENOENT/i.test(error.message)) notify(`Saved weaves could not be read: ${error.message}`);
  }
  if (!Array.isArray(saved)) saved = [];
  const defaultConfig = () => ({id:'', name:'Untitled weave', type:'randomiser', source:first, display:'title', filters:[], selectedIds:[], buttonLabel:'Pick a knot'});
  current = saved[0] ? clone(saved[0]) : defaultConfig();
  selected = current.id;
  clean = JSON.stringify(current);
  const root = make('div', undefined, 'loom'), style = make('style');
  style.textContent = STYLE;
  const bar = make('div', undefined, 'loom-bar');
  const savedLabel = make('label', 'Saved weaves'), savedSelect = make('select');
  savedSelect.setAttribute('aria-label', 'Saved weaves');
  savedLabel.append(savedSelect);
  const newButton = make('button','New weave'), saveButton = make('button','Save weave','primary'), deleteButton = make('button','Delete');
  const split = make('div', undefined, 'loom-split'), configPane = make('div', undefined, 'loom-config'), testPane = make('div', undefined, 'loom-test');
  const error = make('p','', 'loom-error');error.setAttribute('role','alert');
  const foot = make('div',undefined,'loom-footer'), dirtyNote = make('span','', 'loom-hint');
  const storageNote=make('p','','loom-note');storageNote.setAttribute('role','status');
  foot.append(dirtyNote,make('span','Read-only preview','loom-badge'));
  bar.append(savedLabel,newButton,saveButton,deleteButton);split.append(configPane,testPane);root.append(bar,error,split,foot,storageNote);host.replaceChildren(style,root);

  function changed() {result = null;onDirty();refreshTest();updateButtons();}
  function updateButtons() {
    const dirty = JSON.stringify(current) !== clean;
    const storage=knott.status?.();
    saveButton.disabled = busy || sourceLoading || !current.source || !current.name.trim() || !!errorText;
    deleteButton.disabled = busy || sourceLoading || !selected;
    dirtyNote.textContent = dirty ? 'Unsaved configuration' : selected ? 'Configuration ready · commit saved project changes from the workbench' : 'Choose a string and configure your weave.';
    storageNote.hidden=!storage || (storage.storageAvailable && !storage.storageWarning);
    storageNote.textContent=storage?.storageWarning || 'Browser storage is unavailable. Drafts last for this visit only. Export drafts or commit them before closing the page.';
  }
  function setBusy(value) {
    busy = value;
    root.setAttribute('aria-busy',String(value));
    for (const control of root.querySelectorAll('button,input,select,textarea')) {
      if(value){control.dataset.busyDisabled=String(control.disabled);control.disabled=true;}
      else{control.disabled=control.dataset.busyDisabled==='true';delete control.dataset.busyDisabled;}
    }
    updateButtons();
    if(value) dirtyNote.textContent='Saving configuration…';
    onDirty();
  }
  function savedOptions() {
    savedSelect.replaceChildren();
    const unsaved = make('option','New / unsaved weave');unsaved.value='';savedSelect.append(unsaved);
    for (const config of saved) {const option=make('option',config.name);option.value=config.id;savedSelect.append(option);}
    savedSelect.value=selected;
  }
  function confirmLeave() {return JSON.stringify(current) === clean || globalThis.confirm('Discard changes to this weave configuration?');}
  function fieldOptions(selectNode, value, includeId=false) {
    selectNode.replaceChildren();
    const fields = includeId ? [{name:'id',label:'ID',type:'text'},...schema.fields.filter(f=>f.name!=='id')] : schema.fields;
    for (const field of fields) {const option=make('option',field.label||field.name);option.value=field.name;selectNode.append(option);}
    selectNode.value = value;
  }
  function inputField(label, value, handler, type='text') {
    const field=make('label',label), input=make('input');input.type=type;input.value=value??'';
    input.addEventListener('input',()=>handler(input.value));field.append(input);return field;
  }
  function configError() {
    if (!current.source) return 'Create a string before making a weave.';
    if (!manifest.strings[current.source]) return 'The source string is missing. Choose an existing string.';
    if (![...schema.fields.map(f=>f.name),'id'].includes(current.display)) return 'Choose a display field that exists in this string.';
    for (const rule of current.filters) {
      const field=schema.fields.find(f=>f.name===rule.field);
      if (!field) return 'A condition refers to a field that is no longer present.';
      if (field.type==='number'&&!['empty','filled'].includes(rule.operator)&&(rule.value===null||!Number.isFinite(rule.value))) return `Enter a number for ${field.label||field.name}.`;
      if (field.type==='date'&&!['empty','filled'].includes(rule.operator)&&!/^\d{4}-\d{2}-\d{2}$/.test(rule.value||'')) return `Choose a date for ${field.label||field.name}.`;
    }
    return '';
  }
  function renderConfig() {
    configPane.replaceChildren();
    configPane.append(inputField('Weave name',current.name,value=>{current.name=value;changed();}));
    const typeBlock=make('div'),typeLabel=make('label','Starting point'),typeButtons=make('div',undefined,'loom-type');typeButtons.style.marginTop='6px';
    for(const [type,label] of [['filter','Filter'],['randomiser','Randomiser'],['counter','Counter']]) {
      const button=make('button',label);button.type='button';button.setAttribute('aria-pressed',String(current.type===type));
      button.onclick=()=>{current.type=type;renderConfig();changed();};typeButtons.append(button);
    }
    typeBlock.append(typeLabel,typeButtons);configPane.append(typeBlock);
    const sourceLabel=make('label','Source string'),sourceSelect=make('select');sourceSelect.setAttribute('aria-label','Source string');
    for(const [id,def] of strings){const option=make('option',def.label||id);option.value=id;sourceSelect.append(option);}sourceSelect.value=current.source;
    sourceSelect.onchange=async()=>{current.source=sourceSelect.value;current.filters=[];current.selectedIds=[];await loadSource(true);changed();};sourceLabel.append(sourceSelect);configPane.append(sourceLabel);
    const displayLabel=make('label','Display field'),displaySelect=make('select');displaySelect.setAttribute('aria-label','Display field');fieldOptions(displaySelect,current.display,true);
    displaySelect.onchange=()=>{current.display=displaySelect.value;changed();};displayLabel.append(displaySelect);configPane.append(displayLabel);
    if(current.type==='randomiser') configPane.append(inputField('Button label',current.buttonLabel,value=>{current.buttonLabel=value;changed();}));
    const conditions=make('section',undefined,'loom-section');conditions.append(make('h3','Conditions'),make('p','A knot must match every condition.','loom-hint'));
    if(!current.filters.length)conditions.append(make('p','No conditions. Every knot is included.','loom-empty-rules'));
    current.filters.forEach((rule,index)=>{
      const row=make('div',undefined,'loom-rule'),fieldLabel=make('label','Field'),fieldSelect=make('select');fieldOptions(fieldSelect,rule.field);
      const field=schema.fields.find(f=>f.name===rule.field);
      fieldSelect.onchange=()=>{
        const next=schema.fields.find(f=>f.name===fieldSelect.value);rule.field=next.name;rule.operator=next.type==='list'?'contains':'eq';rule.value=next.type==='number'?0:next.type==='boolean'?true:'';renderConfig();changed();
      };fieldLabel.append(fieldSelect);
      const opLabel=make('label','Condition'),op=make('select');
      const allowed = field?.type==='boolean'||field?.type==='reference'||field?.type==='select' ? ['eq','neq','empty','filled'] : field?.type==='list' ? ['contains','empty','filled'] : field?.type==='number'||field?.type==='date' ? ['eq','neq','gt','gte','lt','lte','empty','filled'] : ['eq','neq','contains','empty','filled'];
      for(const key of allowed){const o=make('option',operators[key]);o.value=key;op.append(o);}op.value=rule.operator;
      op.onchange=()=>{rule.operator=op.value;renderConfig();changed();};opLabel.append(op);row.append(fieldLabel,opLabel);
      if(!['empty','filled'].includes(rule.operator)){
        const valueLabel=make('label','Value');
        if(field?.type==='boolean'){
          const control=make('select');for(const value of [true,false]){const option=make('option',value?'Yes / true':'No / false');option.value=String(value);control.append(option);}control.value=String(rule.value);control.onchange=()=>{rule.value=control.value==='true';changed();};valueLabel.append(control);
        }else{
          const control=make('input');control.type=field?.type==='number'?'number':field?.type==='date'?'date':'text';control.value=rule.value??'';if(field?.type==='number')control.step='any';
          control.oninput=()=>{rule.value=field?.type==='number'?(control.value===''?null:Number(control.value)):control.value;changed();};valueLabel.append(control);
        }
        row.append(valueLabel);
      }
      const footer=make('div',undefined,'loom-rule-footer'),remove=make('button','Remove condition');remove.onclick=()=>{current.filters.splice(index,1);renderConfig();changed();};footer.append(remove);row.append(footer);conditions.append(row);
    });
    const add=make('button','+ Add condition');add.disabled=!schema.fields.length;add.onclick=()=>{const f=schema.fields[0];current.filters.push({field:f.name,operator:f.type==='list'?'contains':'eq',value:f.type==='boolean'?true:f.type==='number'?0:''});renderConfig();changed();};conditions.append(add);configPane.append(conditions);
    const selection=make('section',undefined,'loom-section'),details=make('details'),summary=make('summary',`Specific knots${current.selectedIds?.length?` · ${current.selectedIds.length} selected`:''}`);
    details.append(summary,make('p','Leave all unchecked to use the whole string.','loom-hint'));
    const options=make('div',undefined,'loom-specific');
    for(const knot of knots){const label=make('label',undefined,'loom-choice'),checkbox=make('input');checkbox.type='checkbox';checkbox.checked=(current.selectedIds??[]).includes(knot.id);checkbox.onchange=()=>{const ids=new Set(current.selectedIds??[]);checkbox.checked?ids.add(knot.id):ids.delete(knot.id);current.selectedIds=[...ids];summary.textContent=`Specific knots${ids.size?` · ${ids.size} selected`:''}`;changed();};label.append(checkbox,document.createTextNode(stringifyValue(knot[current.display]??knot.id)));options.append(label);}details.append(options);selection.append(details);configPane.append(selection);
  }
  function refreshTest() {
    if(!alive)return;
    errorText=sourceError||configError();error.textContent=errorText;
    const tabs=make('div',undefined,'loom-tabs');tabs.setAttribute('role','group');tabs.setAttribute('aria-label','Weave test views');
    for(const id of ['preview','code','data']){const button=make('button',id[0].toUpperCase()+id.slice(1));button.setAttribute('aria-pressed',String(tab===id));button.dataset.view=id;button.onclick=()=>{tab=id;refreshTest();testPane.querySelector(`[data-view="${id}"]`)?.focus();};tabs.append(button);}
    testPane.replaceChildren(tabs);
    let matches=[];
    if(!errorText)try{matches=select(knots,current);}catch(error){errorText=error.message;}
    if(tab==='preview'){
      const header=make('div',undefined,'loom-test-header');header.append(make('span','Test space','loom-hint'),make('span',`${matches.length} matching knots`,'loom-badge'));testPane.append(header);
      const preview=make('div',undefined,'loom-preview');preview.append(make('h3',current.name||'Untitled weave'));
      if(errorText) preview.append(make('p',errorText,'loom-hint'));
      else if(current.type==='randomiser'){
        preview.append(make('div',result?stringifyValue(result[current.display]??result.id):matches.length?'Ready when you are.':'No matching knots.','loom-preview-result'));
        const pick=make('button',current.buttonLabel||'Pick a knot','primary');pick.disabled=!matches.length;pick.onclick=()=>{result=runWeave(current,knots).result;refreshTest();};preview.append(pick);
      }else if(current.type==='counter') preview.append(make('div',String(runWeave(current,knots).result),'loom-count'),make('p','Matching knots','loom-hint'));
      else{const list=make('ul');for(const knot of runWeave(current,knots).result)list.append(make('li',stringifyValue(knot[current.display]??knot.id)));preview.append(list);if(!matches.length)preview.append(make('p','No matching knots.','loom-hint'));}
      testPane.append(preview,make('p','This example reads your current data. Nothing is written or committed by testing a weave.','loom-note'));
    }else if(tab==='code'){
      const box=make('div',undefined,'loom-code'),pathLabel=make('label','Path from your HTML page to Knott'),pathInput=make('input');pathInput.value=basePath;pathInput.placeholder='./';
      const source=make('pre'),row=make('div',undefined,'loom-copy-row'),copy=make('button','Copy HTML','primary'),copyStatus=make('span','','loom-hint');copyStatus.setAttribute('role','status');row.append(copy,copyStatus);
      const update=()=>{try{source.textContent=generateSnippet(current,{basePath});copy.disabled=!!errorText;copyStatus.textContent='';}catch(error){source.textContent=error.message;copy.disabled=true;}};
      pathInput.oninput=()=>{basePath=pathInput.value;update();};pathLabel.append(pathInput);update();
      copy.onclick=async()=>{try{await navigator.clipboard.writeText(source.textContent);copyStatus.textContent='Copied';}catch{const range=document.createRange();range.selectNodeContents(source);const selection=window.getSelection();selection.removeAllRanges();selection.addRange(range);copyStatus.textContent='Select and copy the code shown below.';}};
      box.append(pathLabel,make('p','Use ./ at the project root, or ../ for a page one folder below it.','loom-hint'),row,source,make('p','The snippet uses your local core and weave runtime. Edit the HTML, JavaScript and CSS freely; copied code does not update this saved configuration.','loom-note'));testPane.append(box);
    }else{
      const data=make('div',undefined,'loom-data'),counts=make('div',undefined,'loom-counts');
      const returned=current.type==='randomiser'?(result?1:0):current.type==='counter'?1:matches.length;
      for(const [label,count] of [['Input knots',knots.length],['Matching knots',matches.length],['Output values',returned]]){const item=make('div');item.append(make('strong',String(count)),make('span',label));counts.append(item);}
      const output=current.type==='randomiser'?result:current.type==='counter'?matches.length:matches;
      data.append(counts,make('pre',JSON.stringify({source:current.source,matching:matches,output},null,2)));testPane.append(data);
    }
    error.textContent=errorText;updateButtons();
  }
  async function loadSource(resetDisplay=false) {
    const ticket=++loading;
    sourceLoading=true;sourceError='';updateButtons();
    try{
      if(!current.source){schema={fields:[]};knots=[];renderConfig();refreshTest();return;}
      const [newSchema,newKnots]=await Promise.all([knott.schema(current.source),knott.get(current.source)]);
      if(!alive||ticket!==loading)return;schema=newSchema;knots=newKnots;
      if(resetDisplay)current.display=schema.presentation?.primary??schema.fields[0]?.name??'id';
      result=null;renderConfig();refreshTest();
    }catch(error){if(alive&&ticket===loading){sourceError=error.message;schema={fields:[]};knots=[];renderConfig();refreshTest();}}
    finally{if(alive&&ticket===loading){sourceLoading=false;updateButtons();}}
  }
  newButton.onclick=async()=>{if(!confirmLeave())return;current=defaultConfig();selected='';clean=JSON.stringify(current);savedOptions();await loadSource(true);clean=JSON.stringify(current);updateButtons();};
  savedSelect.onchange=async()=>{if(!confirmLeave()){savedSelect.value=selected;return;}selected=savedSelect.value;current=clone(saved.find(item=>item.id===selected)??defaultConfig());clean=JSON.stringify(current);await loadSource(!selected);clean=JSON.stringify(current);updateButtons();};
  saveButton.onclick=async()=>{
    if(busy||sourceLoading||sourceError||configError())return;
    const snapshot=clone(current);
    if(!snapshot.id)snapshot.id=globalThis.crypto?.randomUUID?.()??`weave-${Date.now()}`;
    const next=saved.filter(item=>item.id!==snapshot.id);next.push(snapshot);
    setBusy(true);
    try{
      await knott.stageFile('fabric/weaves/saved.yaml',stringify(next));
      if(!alive)return;
      saved=next;current=clone(snapshot);selected=current.id;clean=JSON.stringify(current);savedOptions();
      notify(knott.status?.().storageAvailable ? 'Weave saved as a local draft. Commit project changes to save it to Git.' : 'Weave kept for this visit only. Export drafts or commit them before closing the page.');
    }catch(error){notify(error.message);}
    finally{if(alive){setBusy(false);if(refreshPending){refreshPending=false;await loadSource(false);}}}
  };
  deleteButton.onclick=async()=>{
    if(busy||sourceLoading||!selected||!globalThis.confirm(`Delete “${current.name}” from the saved weave list? Copied snippets will keep working.`))return;
    const next=saved.filter(item=>item.id!==selected);setBusy(true);
    try{
      await knott.stageFile('fabric/weaves/saved.yaml',stringify(next));
      if(!alive)return;
      saved=next;current=defaultConfig();selected='';clean=JSON.stringify(current);savedOptions();
      notify(knott.status?.().storageAvailable ? 'Weave removal saved as a local draft.' : 'Weave removal kept for this visit only. Export drafts or commit them before closing the page.');
    }catch(error){notify(error.message);}
    finally{if(alive){setBusy(false);refreshPending=false;await loadSource(!selected);if(!selected)clean=JSON.stringify(current);updateButtons();}}
  };
  const unsubscribe=knott.subscribe?.('*',()=>{if(busy){refreshPending=true;return;}loadSource(false);});
  savedOptions();await loadSource(false);
  return {destroy(){alive=false;loading++;unsubscribe?.();host.replaceChildren();},hasUnsaved(){return busy||JSON.stringify(current)!==clean;}};
}
