// Formation definitions belong to an ordinary Knot. No global registry, values,
// recursive formations or executable expressions are part of this checkpoint.
import {assertSchema,validKey} from './validation.js?v=1.5.0-alpha.2';
import {bindingProperties} from './field-bindings.js?v=1.6.0-alpha.4.4';
export const FORMATION_TYPES=Object.freeze(['text','textarea','markdown','number','boolean','date','select','reference','url','image']);
export const hasFormations=schema=>schema.fields.some(f=>f.type==='formation');
export const formationText=value=>Array.isArray(value)?value.map(g=>g.label).join(' · '):'';
const object=v=>v!==null&&typeof v==='object'&&!Array.isArray(v);
const only=(v,keys)=>object(v)&&Object.keys(v).every(k=>keys.includes(k));
const fail=(label,reason)=>{throw Error(`${label}: ${reason}`);};
const props=['name','label','type','description','required','min','max','integer','options','string','bindings'];
export function assertFormationField(field){
 if(field.type!=='formation')return;
 if(!only(field,['name','label','type','description','required','visibleWhen']))fail(field.name,'Formation defines groups inside a Knot; defaults and other Field settings are not supported.');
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
