// Formation definitions and resolved instances belong to ordinary Knots.
// No global registry, recursive formations or executable expressions.
import {assertSchema,assertField,validKey} from './validation.js?v=1.5.0-alpha.2';
import {bindingProperties,resolveBoundField} from './field-bindings.js?v=1.6.0-alpha.4.4';
export const FORMATION_TYPES=Object.freeze(['text','textarea','markdown','number','boolean','date','select','reference','url','image']);
export const hasFormations=schema=>schema.fields.some(f=>f.type==='formation');
export const formationText=value=>Array.isArray(value)?value.map(g=>g.label).join(' · '):value?.groups?.map(g=>`${g.label} (${value.values?.[g.id]?.length??0})`).join(' · ')||'';
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const only=(v,keys)=>object(v)&&Object.keys(v).every(k=>keys.includes(k));
const fail=(label,reason)=>{throw Error(`${label}: ${reason}`);};
const props=['name','label','type','description','required','min','max','integer','options','string','bindings'];
export function assertFormationField(field){
 if(field.type!=='formation')return;
 if(!only(field,['name','label','type','description','required','visibleWhen','formationSource']))fail(field.name,'Formation defines groups inside a Knot; defaults and other Field settings are not supported.');
}
function bindingPaths(def,kind,owner,label){
 if(def.bindings===undefined)return [];
 if(!object(def.bindings)||Object.keys(def.bindings).some(p=>!bindingProperties[kind]?.includes(p)))fail(label,'unsupported binding property.');
 return Object.entries(def.bindings).map(([p,path])=>{
  if(Object.hasOwn(def,p)||typeof path!=='string'||path.split('.').length>2||!path.split('.').every(validKey))fail(label,'choose a fixed value or a valid Field binding.');
  const [first,child]=path.split('.'),expected=p==='options'?'list':'number',source=owner?.fields.find(f=>f.name===first);
  if(owner&&(!source||(child?source.type!=='reference':source.type!==expected)))fail(label,`binding ${path} needs a compatible ${expected} source.`);
  return {source,child,expected,path,label};
 });
}
export function assertFormation(value,field,owner){
 const label=field.label||field.name,paths=[],targets=[];
 if(!Array.isArray(value)||value.length>64)fail(label,'use a list of at most 64 group definitions.');
 const groups=new Set();
 for(const g of value){
  if(!only(g,['id','label','repeat','minItems','maxItems','bindings','fields'])||!validKey(g.id)||groups.has(g.id)||typeof g.label!=='string'||!g.label.trim()||typeof g.repeat!=='boolean'||!Array.isArray(g.fields)||!g.fields.length||g.fields.length>64)fail(label,'each group needs a unique ID, label, repetition mode and 1–64 Fields.');
  groups.add(g.id);const gl=`${label} / ${g.label}`;
  if(!g.repeat&&(g.minItems!==undefined||g.maxItems!==undefined||g.bindings!==undefined))fail(gl,'single groups cannot specify repetition limits.');
  for(const p of ['minItems','maxItems'])if(g[p]!==undefined&&(!Number.isSafeInteger(g[p])||g[p]<0))fail(gl,'instance limits must be non-negative whole numbers.');
  if(g.minItems!==undefined&&g.maxItems!==undefined&&g.minItems>g.maxItems)fail(gl,'minimum instances exceeds maximum.');
  paths.push(...bindingPaths(g,'structured-list',owner,gl));
  const keys=new Set();
  for(const f of g.fields){
   if(!only(f,props)||!validKey(f.name)||keys.has(f.name)||!FORMATION_TYPES.includes(f.type)||typeof f.label!=='string'||!f.label.trim())fail(gl,'each Field needs a unique key, label and supported type.');
   keys.add(f.name);const fl=`${gl} / ${f.label}`;
   for(const p of ['min','max','integer'])if(f[p]!==undefined&&f.type!=='number')fail(fl,'numerical settings require Number.');
   if(f.integer!==undefined&&typeof f.integer!=='boolean')fail(fl,'whole numbers must be true or false.');
   if(f.options!==undefined&&(f.type!=='select'||!Array.isArray(f.options)||f.options.some(v=>typeof v!=='string'||!v.trim())||new Set(f.options).size!==f.options.length))fail(fl,'Select options must be distinct non-empty text.');
   if(f.string!==undefined&&f.type!=='reference')fail(fl,'Reference target requires a Reference Field.');
   paths.push(...bindingPaths(f,f.type,owner,fl));
   const fixed={...f};delete fixed.bindings;if(f.bindings?.options)fixed.options=['bound'];
   assertSchema({fields:[fixed]},{nested:true});
   if(f.type==='reference')targets.push({string:f.string,label:fl});
  }
 }
 return {paths,targets};
}
export async function assertFormationContext(value,field,owner,getSchema){
 const {paths,targets}=assertFormation(value,field,owner);
 if(!getSchema)return;
 for(const t of targets)if(!await getSchema(t.string))fail(t.label,'unknown Reference target String.');
 for(const p of paths)if(p.child){const target=await getSchema(p.source.string);if(target?.fields.find(f=>f.name===p.child)?.type!==p.expected)fail(p.label,`binding ${p.path} needs a compatible ${p.expected} source.`);}
}

// A resolved value contains a frozen, literal definition and independent rows.
// New commits must match the current source (or a retained sequence template).
import {sameData} from './layout.js';
import {itemId} from './structured-list.js';
export function formationSource(field,schema){
 if(field.formationSource===undefined)return null;
 const path=field.formationSource;
 if(typeof path!=='string'||path.split('.').length!==2||!path.split('.').every(validKey))fail(field.name,'choose Reference.formation Field.');
 const [ref,key]=path.split('.'),source=schema.fields.find(f=>f.name===ref);
 if(source?.type!=='reference')fail(field.name,'formation source must start with a Reference.');
 if(schema.fields.filter(f=>f.type==='incrementing'&&f.sequence?.scope===ref).length>1)fail(field.name,'use at most one sequence scoped to the Formation Reference.');
 return {ref,key,string:source.string};
}
export async function assertFormationSources(schema,getSchema){
 for(const f of schema.fields){if(f.type!=='formation'){if(f.formationSource!==undefined)fail(f.name,'formation source requires Formation.');continue;}
 const source=formationSource(f,schema);if(source&&getSchema){const target=(await getSchema(source.string))?.fields.find(x=>x.name===source.key);if(target?.type!=='formation'||target.formationSource!==undefined)fail(f.name,'choose a defining Formation Field.');}}
}
export function assertFormationInstance(value,field){
 const label=field.label||field.name;
 if(!only(value,['source','groups','values'])||!only(value.source,['string','id','key'])||!validKey(value.source.string)||!validKey(value.source.key)||typeof value.source.id!=='string'||!value.source.id||!object(value.values))fail(label,'invalid resolved Formation.');
 assertFormation(value.groups,field);
 if(!value.groups.length||Object.keys(value.values).length!==value.groups.length)fail(label,'each resolved group needs its own values.');
 for(const g of value.groups){
  if(g.bindings!==undefined||g.fields.some(f=>f.bindings!==undefined))fail(label,'recorded formations must contain literal constraints.');
  const rows=value.values[g.id];if(!Array.isArray(rows)||rows.length<(g.repeat?(g.minItems??0):1)||rows.length>(g.repeat?(g.maxItems??Number.MAX_SAFE_INTEGER):1))fail(`${label} / ${g.label}`,'incorrect number of instances.');
  const ids=new Set(),keys=['id',...g.fields.map(f=>f.name)];for(const row of rows){if(!only(row,keys)||!itemId(row.id)||ids.has(row.id))fail(g.label,'invalid instance identity or unknown Field.');ids.add(row.id);for(const f of g.fields)assertField(f,row[f.name]);}
 }
}
export async function resolveFormation(field,schema,record,getRows,getSchema,peers=[]){
 const source=formationSource(field,schema);if(!source)fail(field.name,'not a resolved Formation.');
 const id=record[source.ref];if(typeof id!=='string'||!id)fail(field.name,'choose the source Reference first.');
 // A continued sequence uses the first retained snapshot for that identity.
 const seq=schema.fields.find(f=>f.type==='incrementing'&&f.sequence.scope===source.ref);
 const assignment=seq&&record[seq.name];const group=assignment?.allocate==='reuse'||assignment?.number!==undefined?assignment.group:null;
 if(group){const old=peers.filter(r=>r.id!==record.id&&r[seq.name]?.group===group&&r[source.ref]===id).map(r=>r[field.name]).filter(v=>v?.groups);if(old.length){const first=old[0];if(old.some(v=>!sameData(v.groups,first.groups)||!sameData(v.source,first.source)))fail(field.name,'session formations differ. Review before continuing.');return {source:structuredClone(first.source),groups:structuredClone(first.groups)};}}
 const owner=await getSchema(source.string),definition=owner?.fields.find(f=>f.name===source.key);
 if(definition?.type!=='formation'||definition.formationSource!==undefined)fail(field.name,'source must be a defining Formation.');
 const knot=(await getRows(source.string)).find(r=>r.id===id),groups=knot?.[source.key];
 if(!Array.isArray(groups)||!groups.length)fail(field.name,'the selected Knot has no formation.');
 await assertFormationContext(groups,definition,owner,getSchema);
 const rows=new Map();for(const g of groups)for(const def of [g,...g.fields])for(const path of Object.values(def.bindings||{})){const [ref,child]=path.split('.');if(child){const target=owner.fields.find(f=>f.name===ref).string;if(!rows.has(target))rows.set(target,await getRows(target));}}
 const resolved=groups.map(g=>{const r=resolveBoundField({...g,name:g.id,type:'structured-list'},owner,knot,n=>rows.get(n));delete r.name;delete r.type;delete r.bindings;r.fields=g.fields.map(f=>{const child=structuredClone(resolveBoundField(f,owner,knot,n=>rows.get(n)));delete child.bindings;return child;});return r;});
 assertFormation(resolved,field);return {source:{string:source.string,id,key:source.key},groups:resolved};
}
export async function assertFormationWrites(schema,before,after,getRows,getSchema){
 const previous=new Map(before.map(r=>[r.id,r]));
 for(const row of after)for(const field of schema.fields.filter(f=>f.type==='formation'&&f.formationSource!==undefined)){
  const value=row[field.name],old=previous.get(row.id)?.[field.name];
  if(old?.groups){if(!value?.groups||!sameData(value.groups,old.groups)||!sameData(value.source,old.source))fail(field.name,'saved formation and source are read-only. Create a new Knot.');continue;}
  if(value==null||value==='')continue;
  const template=await resolveFormation(field,schema,row,getRows,getSchema,before);
  if(!sameData(template.source,value.source)||!sameData(template.groups,value.groups))fail(field.name,'source formation changed. Reopen or explicitly reload the formation before saving.');
 }
}

export function assertFormationSessions(schema,rows){
 for(const f of schema.fields.filter(f=>f.type==='formation'&&f.formationSource!==undefined)){
  const src=formationSource(f,schema),seq=schema.fields.find(x=>x.type==='incrementing'&&x.sequence.scope===src.ref);if(!seq)continue;
  const groups=new Map();for(const row of rows){const group=row[seq.name]?.group,value=row[f.name];if(!group||!value?.groups)continue;const old=groups.get(group);if(old&&(!sameData(old.groups,value.groups)||!sameData(old.source,value.source)))fail(f.name,'sequence formations conflict. Review the records; no values were merged.');groups.set(group,value);}
 }
}
