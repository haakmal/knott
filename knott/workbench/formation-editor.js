import {el,button} from './dom.js';
import {formField,toggle} from './forms.js';
import {disclosure} from './disclosure.js?v=04.13.2';
import {bindingControls} from './field-binding-editor.js?v=1.6.0-alpha.4.6';
import {FORMATION_TYPES} from '../core/formation.js';

// Use the existing Structured list card, disclosure, Field and action controls.
// Definitions are part of the ordinary Knot draft; Save remains Workbench's Save.
export async function formationEditor(field,schema,data,knott,changed,{source}={}){
 const config=await knott.config(),strings=config.strings,targets=new Map();
 for(const ref of schema.fields.filter(f=>f.type==='reference'))if(!targets.has(ref.string))targets.set(ref.string,ref.string===source?schema:await knott.schema(ref.string));
 const root=el('fieldset',null,'structured-record'),section=disclosure(field.label||field.name,{open:true}),list=el('div',null,'structured-items');root.append(section.root);
 const groups=()=>Array.isArray(data[field.name])?data[field.name]:[];
 const savedKeys=new WeakSet(groups().flatMap(g=>g.fields));
 const opened=new Set();
 const commit=()=>changed();
 function actions(items,index,render,description){
  const row=el('div',null,'structured-actions');
  for(const [direction,icon] of [[-1,'arrow-up'],[1,'arrow-down']]){const b=button('',()=>{[items[index],items[index+direction]]=[items[index+direction],items[index]];commit();render();},'quiet icon-button',icon);b.disabled=index+direction<0||index+direction>=items.length;b.setAttribute('aria-label',`Move ${description} ${direction<0?'up':'down'}`);b.title=b.getAttribute('aria-label');row.append(b);}
  const remove=button('',()=>{if(!confirm(`Remove ${description} from this formation?`))return;items.splice(index,1);commit();render();},'quiet icon-button','trash');remove.setAttribute('aria-label',`Remove ${description}`);remove.title=remove.getAttribute('aria-label');row.append(remove);return row;
 }
 function render(){
  list.replaceChildren();section.summary.textContent=`${field.label||field.name} (${groups().length})`;
  groups().forEach((g,i)=>{
   const card=el('div',null,'structured-item');const groupSection=disclosure(`${g.label||'New group'} · ${g.repeat?'Repeatable':'Single'}`,{open:opened.has(g.id),onToggle:open=>open?opened.add(g.id):opened.delete(g.id)});
   card.append(groupSection.root);list.append(card);
   const body=groupSection.body;body.append(actions(groups(),i,render,g.label||'group'));
   body.append(formField('Group label',g.label,v=>{g.label=v;groupSection.summary.textContent=`${v||'New group'} · ${g.repeat?'Repeatable':'Single'}`;commit();}).wrapper,
     formField('Instances',g.repeat?'repeat':'single',v=>{g.repeat=v==='repeat';if(!g.repeat){delete g.minItems;delete g.maxItems;delete g.bindings;}opened.add(g.id);commit();render();},{options:[{label:'Single',value:'single'},{label:'Repeatable',value:'repeat'}]}).wrapper);
   if(g.repeat){const def={...g,name:g.id,type:'structured-list'};body.append(bindingControls(def,schema,targets,()=>{for(const p of ['minItems','maxItems','bindings']){if(Object.hasOwn(def,p))g[p]=structuredClone(def[p]);else delete g[p];}commit();},{excludeSelf:false}));}
   const fields=disclosure('Fields',{open:true});body.append(fields.root);
   g.fields.forEach((f,j)=>{
    const fc=el('div',null,'structured-item'),fh=el('div',null,'structured-item-head');fh.append(el('strong',f.label||f.name),actions(g.fields,j,render,f.label||f.name));fc.append(fh);
    const controls=el('div',null,'disclosure-body');controls.append(formField('Label',f.label,v=>{f.label=v;fh.children[0].textContent=v||f.name;commit();}).wrapper,
     formField('Field key',f.name,v=>{f.name=v.trim();commit();},{readOnly:savedKeys.has(f),hint:savedKeys.has(f)?'Saved key — change its label instead.':'Use a stable key such as player or score.'}).wrapper,
     formField('Type',f.type,v=>{f.type=v;for(const k of ['min','max','integer','options','string','bindings'])delete f[k];if(v==='select')f.options=['Option'];if(v==='reference')f.string=Object.keys(strings)[0];opened.add(g.id);commit();render();},{options:FORMATION_TYPES}).wrapper);
    if(f.type==='reference')controls.append(formField('Reference String',f.string,v=>{f.string=v;commit();},{options:Object.entries(strings).map(([value,s])=>({label:s.label||value,value}))}).wrapper);
    const bindings=bindingControls(f,schema,targets,commit,{excludeSelf:false});if(bindings)controls.append(bindings);
    controls.append(toggle('Required',f.required===true,v=>{f.required=v;commit();}));if(f.type==='number')controls.append(toggle('Whole numbers only',f.integer===true,v=>{f.integer=v;commit();}));
    fc.append(controls);fields.body.append(fc);
   });
   const addField=button('Add Field',()=>{if(g.fields.length>=64)return;let n=1;while(g.fields.some(f=>f.name===`field_${n}`))n++;g.fields.push({name:`field_${n}`,label:'New Field',type:'text'});opened.add(g.id);commit();render();},'quiet','plus');addField.disabled=g.fields.length>=64;fields.body.append(addField);
  });
  add.disabled=groups().length>=64;
 }
 const add=button('Add grouping',()=>{if(groups().length>=64)return;const g={id:`group-${crypto.randomUUID()}`,label:'New grouping',repeat:false,fields:[{name:'field_1',label:'New Field',type:'text'}]};data[field.name]=[...groups(),g];opened.add(g.id);commit();render();},'quiet','plus');
 section.body.append(el('p','Define the Fields and repetition of each group. Values will be recorded against these definitions in a later checkpoint.','muted'),list,add);render();return root;
}
