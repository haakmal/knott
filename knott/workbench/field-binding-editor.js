import {el} from './dom.js';
import {formField} from './forms.js';
import {disclosure} from './disclosure.js?v=04.13.2';
import {bindingProperties} from '../core/field-bindings.js?v=1.6.0-alpha.4.4';
const labels={min:'Minimum',max:'Maximum',options:'Options',minItems:'Minimum instances',maxItems:'Maximum instances'};
export async function fieldBindingEditor(field,schema,getSchema,changed){
 if(!bindingProperties[field.type])return null;
 const targets=new Map();for(const ref of schema.fields.filter(f=>f.type==='reference'&&f.name!==field.name))if(!targets.has(ref.string))targets.set(ref.string,await getSchema(ref.string));
 return bindingControls(field,schema,targets,changed);
}
export function bindingControls(field,schema,targets,changed,{excludeSelf=true}={}){
 const properties=bindingProperties[field.type];if(!properties)return null;
 const root=el('div'),fixedControls=el('div',null,properties.length>1?'field-row':''),section=disclosure('Field bindings',{open:Object.keys(field.bindings||{}).length>0});
 section.body.append(el('p','Use a fixed value or resolve it from another Field. Changes must keep existing Knots valid.','muted'));
 for(const property of properties){
  const type=property==='options'?'list':'number',choices=[{label:'Fixed value',value:''}];
  for(const f of schema.fields){if(excludeSelf&&f.name===field.name)continue;if(f.type===type)choices.push({label:f.label||f.name,value:f.name});if(f.type==='reference')for(const child of targets.get(f.string)?.fields||[])if(child.type===type)choices.push({label:`${f.label||f.name} → ${child.label||child.name}`,value:`${f.name}.${child.name}`});}
  const selected=field.bindings?.[property]||'';if(selected&&!choices.some(c=>c.value===selected))choices.push({label:`${selected} — unavailable`,value:selected});
  let fixed=field[property];const slot=el('div');
  const mode=formField(`${labels[property]} source`,selected,value=>{
   if(value){if(Object.hasOwn(field,property))fixed=structuredClone(field[property]);delete field[property];(field.bindings??={})[property]=value;}
   else{if(field.bindings){delete field.bindings[property];if(!Object.keys(field.bindings).length)delete field.bindings;}if(fixed!==undefined)field[property]=structuredClone(fixed);else if(property==='options')field.options=[];}
   render();changed();
  },{options:choices});
  function render(){slot.replaceChildren();if(field.bindings?.[property]){const control=formField(labels[property],choices.find(c=>c.value===field.bindings[property])?.label||field.bindings[property],()=>{},{readOnly:true,hint:'Resolved from the selected Field when recording a Knot.'});slot.append(control.wrapper);return;}
   slot.append(formField(labels[property],property==='options'?(field.options||[]).join('\n'):field[property],v=>{if(property==='options')field.options=v.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);else if(v==='')delete field[property];else field[property]=Number(v);fixed=field[property];changed();},{type:property==='options'?'textarea':'number',hint:property==='options'?'One option per line.':undefined}).wrapper);
  }
  fixedControls.append(slot);section.body.append(mode.wrapper);render();
 }
 root.append(fixedControls,section.root);return root;
}
