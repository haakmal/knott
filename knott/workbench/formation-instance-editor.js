import {el,button} from './dom.js';
import {disclosure} from './disclosure.js?v=04.13.2';
import {structuredRecordEditor} from './structured-editor.js';
import {formationSource,resolveFormation} from '../core/formation.js';

// The parent Knot editor owns the draft and the Save operation. Resolution is
// explicit; changing context never discards entered values behind the scenes.
export async function formationInstanceEditor(field,schema,data,knott,changed,{source,newRecord=false}={}){
 const root=el('fieldset',null,'structured-record'),section=disclosure(field.label||field.name,{open:true}),status=el('p',null,'muted'),content=el('div',null,'structured-items');status.setAttribute('role','status');root.append(section.root);
 const path=formationSource(field,schema),value=()=>data[field.name],existing=!newRecord&&value()?.groups;
 const sequence=schema.fields.find(f=>f.type==='incrementing'&&f.sequence.scope===path.ref);
 const selection=()=>JSON.stringify([data[path.ref],sequence?data[sequence.name]:null]);
 let resolvedSelection=selection(),ticket=0,busy=false;
 const getRows=n=>knott.get(n),getSchema=n=>knott.schema(n);
 const load=button('Load formation',async()=>{
   if(busy)return;
   if(value()?.groups&&!confirm('Replace this draft formation and its entered values?'))return;
   const mine=++ticket,selected=selection();busy=true;load.disabled=true;status.textContent='Resolving formation…';
   try{
     const template=await resolveFormation(field,schema,data,getRows,getSchema,source?await getRows(source):[]);
     if(mine!==ticket||selected!==selection())return;
     data[field.name]={...template,values:Object.fromEntries(template.groups.map(g=>[g.id,g.repeat?[]:[{id:`item-${crypto.randomUUID()}`,...Object.fromEntries(g.fields.filter(f=>f.type==='boolean').map(f=>[f.name,false]))}]]))};
     resolvedSelection=selected;await render();changed();
   }catch(e){if(mine===ticket)status.textContent=e.message;}
   finally{if(mine===ticket){busy=false;load.disabled=!data[path.ref];}}
 },'quiet');
 async function render(){
   const current=value();content.replaceChildren();
   if(!current?.groups)return;
   for(const group of current.groups){
     const holder={id:data.id,[group.id]:current.values[group.id]};
     // The Structured list editor already renders typed controls, stable IDs,
     // bounds, Reference options, and accessible add/remove/order actions.
     const def={name:group.id,label:group.label,type:'structured-list',fields:group.fields.map(f=>({...f})),minItems:group.repeat?group.minItems:1,maxItems:group.repeat?group.maxItems:1};
     const node=await structuredRecordEditor(def,holder,knott,()=>{current.values[group.id]=holder[group.id];changed();},{source,formationGroup:true,singleInstance:!group.repeat});
     if(value()!==current)return;
     content.append(node);
   }
 }
 root.refreshFormation=()=>{
   if(existing){status.textContent='Recorded formation — original structure and constraints retained.';load.hidden=true;return;}
   load.disabled=busy||!data[path.ref];
   if(!data[path.ref])status.textContent='Choose the source Reference first.';
   else if(value()?.groups&&resolvedSelection!==selection())status.textContent='Context changed. Load the formation again to review the new structure. Entered values are retained until you confirm.';
   else if(value()?.groups)status.textContent='Resolved formation. Structure and constraints will be checked on save.';
   else status.textContent='Load the formation from the selected Reference.';
 };
 section.body.append(status,load,content);if(value()?.groups)await render();root.refreshFormation();return root;
}
