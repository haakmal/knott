import {uniqueLatest} from '../../knott/core/contextual-operations.js';
/** Contextual create-form controls. The parent Input owns validation, writes and lifecycle. */
import {sequenceGroups,nextSequence} from '../../knott/core/incrementing.js';
import {resolveFormation,formationSource} from '../../knott/core/formation.js';
import {resolveBoundField} from '../../knott/core/field-bindings.js';
import {referenceChoices} from '../../knott/core/references.js?v=04.14.1';
import {fieldInputValue,fieldInputText,fieldLabel} from '../../knott/core/field-values.js?v=04.14.1';
import {sameData} from '../../knott/core/layout.js';
export const contextualInput = schema => schema.fields.some(f=>['formation','incrementing'].includes(f.type)||Object.keys(f.bindings||{}).length);
export const complexInputField = f => ['formation','incrementing','structured-list'].includes(f.type);
export const inputFields = schema => schema.fields.filter(f=>f.type!=='relation'&&(f.type!=='structured-list'||contextualInput(schema)));
let serial=0;
export function contextualControl({field,schema,client,source,previousOrder,make,data,rows,changed,active}){
 const root=make('fieldset',undefined,'knott-weave-field knott-weave-context'),status=make('p','','knott-weave-note');status.setAttribute('role','status');root.setAttribute('aria-label',field.label||field.name);root.append(status);
 let value=structuredClone(data[field.name]),selection='',renderTicket=0,renderedTicket=0,loading=false,effective=field;
 const action=(text,fn)=>{const b=make('button',text,'knott-weave-action knott-weave-action-secondary');b.type='button';b.addEventListener('click',()=>{if(active()&&!root.disabled&&!b.disabled)return fn();});return b;};
 const groupBody=make('div',undefined,'knott-weave-fields');
 const fill=(select,options,selected,empty='Choose…',missingLabel)=>{const nodes=[make('option',empty)];nodes[0].value='';for(const o of options){const n=make('option',o.label);n.value=o.value;nodes.push(n);}if(selected&&!options.some(o=>o.value===selected)){const n=make('option',missingLabel||`${selected} — unavailable`);n.value=selected;nodes.push(n);}select.replaceChildren(...nodes);select.value=selected||'';};
 const change=()=>changed();
 const id=()=>`item-${globalThis.crypto.randomUUID()}`;
 function rowFor(fields){return {id:id(),...Object.fromEntries(fields.filter(f=>f.type==='boolean').map(f=>[f.name,false]))};}
 async function renderGroups(groups,get,set){
  const ticket=++renderTicket, sections=[];
  for(const group of groups){
   const section=make('fieldset',undefined,'knott-weave-field knott-weave-context-group'),legend=make('legend',group.label||field.label||field.name);section.append(legend);
   const values=get(group);const repeated=group.repeat;
   const options=new Map(await Promise.all(group.fields.filter(f=>f.type==='reference').map(async f=>[f.name,await referenceChoices(client,f,{source})])));
   if(ticket!==renderTicket||!active())return;
   const rerender=()=>renderGroups(groups,get,set).catch(e=>{status.textContent=e.message;});
   for(const [i,record] of values.entries()){
    const item=make('div',undefined,'knott-weave-field knott-weave-context-item');
    if(repeated){const head=make('div',undefined,'knott-weave-actions');const move=offset=>{if(ticket!==renderTicket)return;const next=[...values];[next[i],next[i+offset]]=[next[i+offset],next[i]];set(group,next);change();return rerender();};const up=action('Move up',()=>move(-1)),down=action('Move down',()=>move(1));up.disabled=i===0;down.disabled=i===values.length-1;head.append(make('span',`Instance ${i+1}`),up,down,action('Remove',()=>{if(ticket!==renderTicket)return;set(group,values.filter((_,j)=>j!==i));change();return rerender();}));item.append(head);}
    for(const f of group.fields){const label=make('label',`${f.label||f.name}${f.required?' *':''}`);let node;
     if(['select','reference'].includes(f.type)){node=make('select');fill(node,f.type==='select'?(f.options||[]).map(v=>({value:v,label:v})):options.get(f.name),record[f.name]);}
     else if(['textarea','markdown','list'].includes(f.type)){node=make('textarea');node.rows=3;node.value=fieldInputText(f,record[f.name]);}
     else{node=make('input');node.type=f.type==='number'?'number':f.type==='boolean'?'checkbox':f.type==='date'?'date':'text';if(f.type==='boolean')node.checked=record[f.name]===true;else node.value=fieldInputText(f,record[f.name]);if(f.type==='number'){node.step=f.integer?'1':'any';if(f.min!==undefined)node.min=f.min;if(f.max!==undefined)node.max=f.max;}}
     node.id=`knott-context-${++serial}`;node.name=`${field.name}.${group.id}.${i}.${f.name}`;label.htmlFor=node.id;
     const onChange=()=>{if(active()&&!root.disabled&&ticket===renderTicket){record[f.name]=fieldInputValue(f,node);change();}};node.addEventListener('input',onChange);node.addEventListener('change',onChange);if(f.type==='boolean'){label.className='knott-weave-checkbox';const text=label.textContent;label.textContent='';label.append(node,make('span',text));item.append(label);}else item.append(label,node);
    }section.append(item);
   }
   if(repeated){const add=action('Add instance',()=>{if(ticket!==renderTicket)return;set(group,[...values,rowFor(group.fields)]);change();return rerender();});add.disabled=values.length>=(group.maxItems??Infinity);section.append(add,make('p',`${values.length} instances${group.maxItems!==undefined?` · maximum ${group.maxItems}`:''}`,'knott-weave-note'));}
   sections.push(section);
  }
  if(ticket===renderTicket&&active()){groupBody.replaceChildren(...sections);renderedTicket=ticket;}
 }
 const getValue=()=>value;
 if(field.type==='incrementing'){
  const select=make('select');select.name=field.name;select.setAttribute('aria-label',field.label||field.name);root.append(select);
  let last;const refresh=draft=>{try{const groups=sequenceGroups(field,rows,draft),key=value?.allocate==='reuse'?`reuse:${value.group}`:value?.allocate==='new'?'new':'';const choices=[{value:'new',label:`New value (${nextSequence(field,groups)})`},...(field.sequence.reuse?groups.map(g=>({value:`reuse:${g.group}`,label:`Use existing value (${g.number})`})) :[])];const fp=JSON.stringify([choices,key]);if(fp!==last){fill(select,choices,key,'Choose…','Previously selected grouping — unavailable');last=fp;}status.textContent='New values are allocated on save.';}catch(e){last=undefined;fill(select,[],'');status.textContent=e.message;}};
  select.addEventListener('change',()=>{if(!active()||root.disabled)return;value=select.value==='new'?{allocate:'new'}:select.value.startsWith('reuse:')?{allocate:'reuse',group:select.value.slice(6)}:undefined;change();});
  return {node:root,read:getValue,refresh};
 }
 if(field.type==='formation'){
  const path=formationSource(field,schema),seq=schema.fields.find(f=>f.type==='incrementing'&&f.sequence.scope===path.ref),key=draft=>JSON.stringify([draft[path.ref],seq?draft[seq.name]:null]);
  let draft=data,initialised='';
  const eligibleEntries=(candidateRows)=>seq&&draft[seq.name]?.allocate==='reuse'&&value&&selection===key(draft)?candidateRows.filter(r=>r[path.ref]===draft[path.ref]&&r[seq.name]?.group===draft[seq.name].group&&r[field.name]?.groups&&sameData(r[field.name].groups,value.groups)&&sameData(r[field.name].source,value.source)):[];
  const entryLabel=r=>fieldLabel(r[schema.presentation?.primary||'title'],r.id);
  const entryChoices=eligible=>{const order=schema.fields.find(f=>f.name===previousOrder),items=eligible.map(r=>({value:r.id,label:entryLabel(r)+(order?` / ${fieldLabel(r[order.name],'No ordering value')}`:'')})),counts=new Map();for(const item of items)counts.set(item.label,(counts.get(item.label)||0)+1);return items.map(item=>({...item,label:counts.get(item.label)>1?`${item.label} (${item.value})`:item.label}));};
  const load=action('Load formation',async()=>{if(loading)return;if(value?.groups&&(!globalThis.confirm||!globalThis.confirm('Replace this formation and its entered values?')))return;loading=true;load.disabled=true;const requested=key(draft);try{const peers=await client.get(source);const template=await resolveFormation(field,schema,draft,n=>client.get(n),n=>client.schema(n),peers);if(!active()||requested!==key(draft))return;value={...template,values:Object.fromEntries(template.groups.map(g=>[g.id,g.repeat?[]:[rowFor(g.fields)]]))};selection=requested;initialised='';rows.splice(0,rows.length,...peers);previous.value='';if(previousOrder&&seq&&draft[seq.name]?.allocate==='reuse'){const eligible=eligibleEntries(peers),order=schema.fields.find(f=>f.name===previousOrder),latest=uniqueLatest(eligible,order);if(latest){value.values=structuredClone(latest[field.name].values);initialised=`Initialised from ${entryLabel(latest)} by ${order.label||order.name}.`;fill(previous,entryChoices(eligible),latest.id);}else if(eligible.length)initialised='No unique latest entry with an ordering value. Choose a previous entry explicitly.';}await render();change();}catch(e){status.textContent=e.message;}finally{loading=false;load.disabled=!draft[path.ref];}});
  const previous=make('select');previous.name=`${field.name}-previous`;previous.setAttribute('aria-label','Previous entry');
  const copy=action('Copy previous values',async()=>{const record=rows.find(r=>r.id===previous.value),old=record?.[field.name];if(!value||!old||selection!==key(draft)||!seq||draft[seq.name]?.allocate!=='reuse'||record[seq.name]?.group!==draft[seq.name].group||record[path.ref]!==draft[path.ref]||!sameData(old.groups,value.groups)||!sameData(old.source,value.source))return;if(!globalThis.confirm||!globalThis.confirm('Replace entered values with the selected entry?'))return;value.values=structuredClone(old.values);initialised=`Copied from ${entryLabel(record)}.`;await render();change();});
  const copyArea=make('div',undefined,'knott-weave-field');const previousLabel=make('label','Previous entry');previous.id=`knott-context-${++serial}`;previousLabel.htmlFor=previous.id;const initialisation=make('p','','knott-weave-note');copyArea.append(previousLabel,previous,copy,initialisation);root.append(load,copyArea,groupBody);
  const render=()=>renderGroups(value.groups,g=>value.values[g.id],(g,rs)=>{value.values[g.id]=rs;});
  return {node:root,read:getValue,reloadChoices:()=>value?.groups?render():undefined,check(){if(renderedTicket!==renderTicket)throw Error('Group choices are not ready. Refresh choices before saving.');if(loading)throw Error('Wait for formation resolution to finish.');if(value?.groups&&selection!==key(draft))throw Error('Context changed. Explicitly load the formation again before saving.');},refresh(next){draft=next;load.disabled=loading||!draft[path.ref];const eligible=eligibleEntries(rows);copyArea.hidden=!eligible.length;fill(previous,entryChoices(eligible),previous.value);initialisation.textContent=selection===key(draft)?initialised:'';initialisation.hidden=!initialisation.textContent;status.textContent=value?.groups?(selection===key(draft)?'Resolved formation. Checked on save.':'Context changed. Load the formation again; entered values are retained until confirmed.'):'Choose the source and load its formation.';}};
 }
 value=Array.isArray(value)?value:[];root.append(groupBody);
 let fingerprint;
 return {node:root,read:getValue,check(){if(renderedTicket!==renderTicket)throw Error('Group choices are not ready. Refresh choices before saving.');},reloadChoices(){if(fingerprint)return renderGroups([{...effective,id:field.name,repeat:true}],()=>value,(_,rs)=>{value=rs;});},refresh(draft,getRows){try{effective=resolveBoundField(field,schema,draft,getRows);const next=JSON.stringify(effective);if(next===fingerprint)return;fingerprint=next;status.textContent='';return renderGroups([{...effective,id:field.name,repeat:true}],()=>value,(_,rs)=>{value=rs;}).catch(e=>{status.textContent=e.message;});}catch(e){status.textContent=e.message;}}};
}
