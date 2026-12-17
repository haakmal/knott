import {sameData} from '../core/layout.js';
import {parse,validateData} from '../core/yaml.js';
import {fieldDefaults,orderedList} from '../core/field-values.js';
import {isEntryOnly,knotSlug,slugify} from '../core/routes.js';
export const editableFields=schema=>schema.fields.filter(f=>!['id','slug','entryOnly','relationVisibility'].includes(f.name)&&f.type!=='relation');
export function draftData(draft){
  let value;try{value=draft.tab==='source'?parse(draft.source):draft.data;}catch(error){throw new Error(`A selected draft has invalid YAML. Repair it individually before bulk editing: ${error.message}`);}
  if(!value||typeof value!=='object'||Array.isArray(value))throw new Error('A selected draft has invalid YAML. Repair it individually before bulk editing.');
  if(draft.originalId&&value.id!==draft.originalId)throw new Error('A selected draft changes its stable id. Repair it individually.');
  return value;
}
export function sharedValue(values,field){
  const value=values[0]?.[field];return {mixed:values.some(row=>!sameData(row[field],value)),value:structuredClone(value)};
}
export function applyBulk(data,schema,changes){
  const result=structuredClone(data), fields=new Map(editableFields(schema).map(f=>[f.name,f]));
  for(const [name,change] of Object.entries(changes)){
    const field=fields.get(name);if(!field)throw new Error(`Field ${name} cannot be bulk edited.`);
    if(change.mode==='clear'){delete result[name];continue;}
    if(change.mode!=='set'||change.value===undefined)throw new Error(`Enter a value for ${field.label||name}, or choose Clear.`);
    result[name]=structuredClone(Array.isArray(change.value)?orderedList(field,change.value):change.value);
  }
  return result;
}
// Validate snapshots before deriving any writes. One logical knot, one edit target.
export function planBulk(items,records,drafts,schema,changes,{string,scope,ready=false,pages=false,idFactory=()=>crypto.randomUUID()}={}){
  if(!items.length||!Object.keys(changes).length)throw new Error('Enable at least one field and enter a value.');
  const entries=[], affected=[], used=new Set(), next=structuredClone(records), occupied=new Set(pages?next.filter(r=>!isEntryOnly(r)).map(knotSlug):[]);
  for(const item of items){
    let data,base,originalId,id,revision=null;
    if(item.kind==='draft'){
      const d=item.draft, live=drafts.find(x=>x.scope===d.scope&&x.id===d.id);
      if(!live||!sameData(live,d)||d.scope!==scope||d.string!==string)throw new Error('A selected draft or its storage scope changed. Review again.');
      ({base,originalId,id,revision}=d);data=draftData(d);
      if(ready&&originalId&&!sameData(base,records.find(r=>r.id===originalId)))throw new Error(`Underlying knot ${originalId} changed. Resume its draft individually.`);
    }else{
      data=item.record; originalId=data.id;base=data;id=idFactory();
      if(!sameData(data,records.find(r=>r.id===originalId)))throw new Error(`Knot ${originalId} changed. Review again.`);
      if(drafts.some(d=>d.string===string&&d.originalId===originalId))throw new Error(`Knot ${originalId} has an unfinished revision. Select its draft instead.`);
    }
    const key=originalId?`record:${originalId}`:`draft:${id}`;if(used.has(key))throw new Error('Select only one revision of each knot.');used.add(key);
    const value=applyBulk(data,schema,changes);validateData(value);
    if(ready){
      const targetId=originalId||value.id||id;
      for(const field of editableFields(schema).filter(f=>Object.hasOwn(changes,f.name))){
        if(field.type==='reference'&&field.excludeSelf&&field.string===string&&value[field.name]===targetId)throw new Error(`${field.label||field.name}: a knot cannot reference itself.`);
        if(field.type==='structured-list'&&Array.isArray(value[field.name]))for(const child of field.fields||[])if(child.type==='reference'&&child.excludeSelf&&child.string===string&&value[field.name].some(row=>row[child.name]===targetId))throw new Error(`${field.label||field.name}: a knot cannot reference itself.`);
      }
      if(originalId){next[next.findIndex(r=>r.id===originalId)]=value;affected.push(value);}
      else{
        const record={...fieldDefaults(schema),...value,id:value.id||id};
        for(const [name,change] of Object.entries(changes))if(change.mode==='clear')delete record[name];
        if(pages&&!isEntryOnly(record)&&!record.slug){const root=slugify(record[schema.presentation?.primary||schema.fields.find(f=>f.type!=='relation')?.name]||record.id)||slugify(record.id);let slug=root,n=2;while(occupied.has(slug))slug=`${root}-${n++}`;record.slug=slug;occupied.add(slug);}
        next.push(record);affected.push(record);
      }
    }
    entries.push({entry:{id,string,originalId,base,data:value,tab:'form',source:null},expected:revision});
  }
  return {entries,records:next,affected};
}
