// Explicit typed paths: current Field, or one declared Reference followed by a Field.
// Resolution reads stored values only; never evaluates expressions or writes sources.
const own=(o,k)=>o!=null&&Object.hasOwn(o,k)?o[k]:undefined;
const key=k=>typeof k==='string'&&/^[a-z][a-z0-9_-]*$/.test(k)&&!['id','constructor','prototype','__proto__'].includes(k);
export const bindingProperties=Object.freeze({number:['min','max'],select:['options'],'structured-list':['minItems','maxItems']});
export const hasBindings=schema=>schema.fields.some(f=>Object.keys(f.bindings||{}).length);
const expected=property=>property==='options'?'list':'number';
function fail(field,property,message){throw Error(`${field.label||field.name} / ${property}: ${message}`);}
function sourceField(schema,field,property,path,target){
 const parts=path.split('.'),first=schema.fields.find(f=>f.name===parts[0]);
 if(!first||first.name===field.name)fail(field,property,'choose another existing source Field.');
 if(parts.length===2&&first.type!=='reference')fail(field,property,'source path must start with a Reference.');
 const def=parts.length===1?first:target?.fields.find(f=>f.name===parts[1]);
 if((parts.length===1||target)&&def?.type!==expected(property))fail(field,property,`source must be a ${expected(property)} Field.`);
 return first;
}
export function assertBindings(schema,{nested=false}={}){
 const edges=new Map();
 for(const f of schema.fields){
  if(f.bindings===undefined)continue;
  if(nested||!f.bindings||typeof f.bindings!=='object'||Array.isArray(f.bindings)||Object.keys(f.bindings).some(p=>!bindingProperties[f.type]?.includes(p)))fail(f,'bindings','unsupported binding configuration.');
  for(const [p,path] of Object.entries(f.bindings)){
   if(typeof path!=='string'||path.split('.').length>2||!path.split('.').every(key))fail(f,p,'use a Field key or Reference.field path.');
   if(Object.hasOwn(f,p))fail(f,p,'choose either a fixed value or a binding.');
   const first=sourceField(schema,f,p,path);if(!edges.has(f.name))edges.set(f.name,[]);edges.get(f.name).push(first.name);
  }
 }
 const visiting=new Set(),done=new Set();function walk(k){if(visiting.has(k))throw Error('Circular Field binding.');if(done.has(k))return;visiting.add(k);for(const n of edges.get(k)||[])walk(n);visiting.delete(k);done.add(k);}for(const k of edges.keys())walk(k);
}
export async function assertBindingSchemas(names,getSchema){
 const schemas=new Map();for(const n of names)schemas.set(n,await getSchema(n));
 for(const schema of schemas.values()){assertBindings(schema);for(const f of schema.fields)for(const [p,path] of Object.entries(f.bindings||{})){
  const [ref,child]=path.split('.');if(!child)continue;const target=schemas.get(schema.fields.find(x=>x.name===ref)?.string);if(!target)fail(f,p,'unknown Reference target String.');sourceField(schema,f,p,path,target);
 }}
}
export function resolveBoundField(field,schema,record,getRows){
 if(!Object.keys(field.bindings||{}).length)return field;
 const result={...field};delete result.bindings;
 for(const [property,path] of Object.entries(field.bindings)){
  const [first,child]=path.split('.');let value=own(record,first);
  if(child){const ref=schema.fields.find(f=>f.name===first);value=own(getRows(ref.string)?.find(r=>r.id===value),child);}
  if(property==='options'){
   if(!Array.isArray(value)||!value.length||value.some(v=>typeof v!=='string'||!v.trim())||new Set(value).size!==value.length)fail(field,property,'source must contain distinct, non-empty text options.');
   result[property]=[...value];
  }else{
   if(typeof value!=='number'||!Number.isFinite(value)||(property.endsWith('Items')&&(!Number.isSafeInteger(value)||value<0)))fail(field,property,'source must contain a valid numerical limit.');result[property]=value;
  }
 }
 if(result.min!==undefined&&result.max!==undefined&&result.min>result.max)fail(field,'limits','minimum exceeds maximum.');
 if(result.minItems!==undefined&&result.maxItems!==undefined&&result.minItems>result.maxItems)fail(field,'limits','minimum instances exceeds maximum instances.');
 return result;
}
export async function bindingRows(schema,get){
 const names=new Set();for(const f of schema.fields)for(const path of Object.values(f.bindings||{})){const [ref,child]=path.split('.');if(child)names.add(schema.fields.find(x=>x.name===ref).string);}
 const rows=new Map(await Promise.all([...names].map(async n=>[n,await get(n)])));return n=>rows.get(n);
}
