import {sameData} from '../core/layout.js';
import {parse,stringify} from '../core/yaml.js';
import {orderedList} from '../core/list-order.js';

/** Commit one existing Workbench inspector buffer through the selected context.
 * Repository replacement retains its existing YAML CAS and editorial semantics.
 * Direct writes use the existing adapter's atomic expected-value update. No
 * per-field writes, staging emulation, sync, or fallback to another project. */
export async function commitKnotEdit({context,string,schema,data,originalId=null,base=null,draftId=null,dataPath}={}) {
  const records=context?.records,mode=context?.capabilities?.recordWrites;
  if(!records||!['staged','direct'].includes(mode)||typeof string!=='string'||!schema?.fields||!data||typeof data!=='object'||Array.isArray(data))throw new Error('An opened record editor and project context are required.');
  const record=structuredClone(data);
  for(const field of schema.fields)if(Array.isArray(record[field.name]))record[field.name]=orderedList(field,record[field.name]);
  const provenance={source:'workbench',origin:mode==='staged'?'mark-ready':'save'};
  if(mode==='direct'&&draftId!==null)throw new Error('Repository drafts cannot be saved into a device context.');
  if(mode==='direct'&&!sameData(schema,await records.schema(string)))throw new Error('The String structure changed. Reopen the knot before saving.');
  if(originalId===null)return records.add(string,draftId&&!record.id?{...record,id:draftId}:record,{provenance});
  if(record.id!==originalId||base?.id!==originalId)throw new Error('A knot id is stable and cannot be changed.');
  if(mode==='staged'){
    const client=context.authoring,definition=(await records.config()).strings[string];
    if(!definition||dataPath&&definition.data!==dataPath)throw new Error('This String or its data path changed. Your form is unchanged.');
    if(draftId)await records.refresh(string);
    const expected=await client.readFile(definition.data),rows=parse(expected),index=rows.findIndex(item=>item.id===originalId);
    if(index<0)throw new Error('This knot no longer exists. Close the inspector and reload the string.');
    if(!sameData(base,rows[index]))throw new Error('The underlying knot changed since this draft was created. Your draft is preserved. Review the current version before copying or merging your edits.');
    rows[index]=record;
    await client.stageFile(definition.data,stringify(rows),{expected,provenance});
    return record;
  }
  // The 1.5 device adapter patches values, not arbitrary property removal.
  // Preserve exact deletion semantics rather than converting absent values to null.
  if(Object.keys(base).some(key=>!Object.hasOwn(record,key)))throw new Error('Removing a stored property is not supported in device authoring yet. Clear the field in Form or retain the original property. Your edit is unchanged.');
  // Check every opened property and every declared field, including absent
  // fields. The patch contains only changed keys, so unrelated new metadata
  // cannot be silently erased by a stale editor.
  const keys=new Set([...Object.keys(base),...Object.keys(record),...schema.fields.map(field=>field.name)]);
  const expected=Object.fromEntries([...keys].map(key=>[key,base[key]]));
  const patch=Object.fromEntries(Object.keys(record).filter(key=>!sameData(record[key],base[key])).map(key=>[key,record[key]]));
  return records.update(string,originalId,patch,{expected,provenance});
}
