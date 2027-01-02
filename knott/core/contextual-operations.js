/** Read-only operands from recorded Formation snapshots and sequence assignments. */
import {formationSource,assertFormationInstance} from './formation.js';
import {assertSequenceValue} from './incrementing.js';
import {fieldLabel} from './field-values.js?v=04.14.1';
const types=new Set(['number','text','select','boolean','date']);
const present=v=>v!==undefined&&v!==null&&v!=='';
const identityKeys=['field','sourceId','group','child','type'];
export const operandKey=operand=>JSON.stringify(identityKeys.map(k=>operand[k]));
export function validateFormationOperand(operand,schema){
 if(!operand||typeof operand!=='object'||Array.isArray(operand)||Object.keys(operand).length!==identityKeys.length||!identityKeys.every(k=>typeof operand[k]==='string'&&operand[k].trim())||!types.has(operand.type))throw Error('Choose a typed Formation operand.');
 if(!schema)return;
 const field=schema.fields.find(f=>f.name===operand.field&&f.type==='formation');
 if(!field||!field.formationSource)throw Error('Choose a resolved Formation Field.');
 return {field,path:formationSource(field,schema)};
}
function matchingSnapshot(row,operand,{field,path}){
 const value=row[field.name];if(!present(value)||row[path.ref]!==operand.sourceId)return null;
 assertFormationInstance(value,field);
 if(value.source.string!==path.string||value.source.key!==path.key||value.source.id!==operand.sourceId)throw Error('Formation source does not match the recorded Reference.');
 const group=value.groups.find(g=>g.id===operand.group),child=group?.fields.find(f=>f.name===operand.child&&f.type===operand.type);
 return child?{group,child,value}:null;
}
export function formationValues(row,operand,schema){
 const snapshot=matchingSnapshot(row,operand,validateFormationOperand(operand,schema));
 if(!snapshot)return [];
 return snapshot.value.values[snapshot.group.id].map(r=>r[snapshot.child.name]).filter(present);
}
export function formationOperands(schema,rows,referenceLabels=new Map()){
 const result=new Map();
 for(const field of schema.fields.filter(f=>f.type==='formation'&&f.formationSource)){
  const path=formationSource(field,schema);
  for(const row of rows){const v=row[field.name];if(!present(v))continue;assertFormationInstance(v,field);if(v.source.id!==row[path.ref]||v.source.string!==path.string||v.source.key!==path.key)throw Error('Formation source does not match the recorded Reference.');
   for(const group of v.groups)for(const child of group.fields.filter(f=>types.has(f.type))){const operand={field:field.name,sourceId:v.source.id,group:group.id,child:child.name,type:child.type};const key=operandKey(operand);if(!result.has(key))result.set(key,{key,operand,label:`${field.label||field.name} / ${referenceLabels.get(path.ref)?.get(v.source.id)||v.source.id} / ${group.label} / ${child.label} (${child.type}; ${group.id}.${child.name})`});}
  }
 }
 const choices=[...result.values()],counts=new Map();for(const c of choices)counts.set(c.label,(counts.get(c.label)||0)+1);for(const c of choices)if(counts.get(c.label)>1)c.label+=` (${c.operand.sourceId})`;return choices;
}
export function validateFormationFilter(rule,schema){
 if(!rule||typeof rule!=='object'||Array.isArray(rule)||Object.keys(rule).some(k=>!['operand','operator','value'].includes(k)))throw Error('Choose a Formation condition.');
 validateFormationOperand(rule.operand,schema);
 const type=rule.operand.type,ops=type==='number'||type==='date'?['eq','gt','gte','lt','lte']:['eq'];
 if(!ops.includes(rule.operator))throw Error('Choose a compatible Formation comparison.');
 if(type==='number'?typeof rule.value!=='number'||!Number.isFinite(rule.value):type==='boolean'?typeof rule.value!=='boolean':typeof rule.value!=='string'||!rule.value.trim())throw Error('Enter a typed Formation comparison value.');
 if(type==='date'&&(!/^\d{4}-\d{2}-\d{2}$/.test(rule.value)||Number.isNaN(Date.parse(rule.value+'T00:00:00Z'))||new Date(rule.value+'T00:00:00Z').toISOString().slice(0,10)!==rule.value))throw Error('Enter a valid Formation date.');
}
export function filterFormation(rows,rule,schema){
 if(!rule)return rows;
 validateFormationFilter(rule,schema);
 const target=rule.value;
 return rows.filter(row=>formationValues(row,rule.operand,schema).some(v=>rule.operator==='eq'?v===target:rule.operator==='gt'?v>target:rule.operator==='gte'?v>=target:rule.operator==='lt'?v<target:v<=target));
}
export function sequenceField(schema,key){const f=schema?.fields.find(f=>f.name===key&&f.type==='incrementing');if(!f)throw Error('Choose an Incrementing Field for grouping.');return f;}
export function sequenceGroupsForDisplay(rows,field,labels=new Map()){
 const groups=new Map();
 for(const row of rows){const value=row[field.name];if(!present(value))continue;assertSequenceValue(field,value);const scope=field.sequence.scope===null?null:row[field.sequence.scope];if(field.sequence.scope!==null&&(typeof scope!=='string'||!scope))throw Error('Sequence scope is unavailable.');
  const prior=groups.get(value.group);if(prior&&(prior.number!==value.number||prior.scope!==scope))throw Error('Sequence identity is inconsistent.');
  const group=prior??{key:value.group,number:value.number,scope,label:`${scope===null?'':`${labels.get(scope)??scope} / `}${field.label||field.name} ${value.number}`,records:[]};group.records.push(row);groups.set(value.group,group);
 }
 const result=[...groups.values()].sort((a,b)=>String(a.scope??'').localeCompare(String(b.scope??''))||a.number-b.number||a.key.localeCompare(b.key));
 const counts=new Map();for(const g of result)counts.set(g.label,(counts.get(g.label)||0)+1);for(const g of result)if(counts.get(g.label)>1)g.label+=` (${g.key})`;
 return result;
}
export async function sequenceReferenceLabels(client,field,schema,source,rows){
 const ref=schema.fields.find(f=>f.name===field.sequence.scope&&f.type==='reference');if(!ref)return new Map();
 const [target,records]=ref.string===source?[schema,rows]:await Promise.all([client.schema(ref.string),client.get(ref.string)]);
 const display=ref.display||target.presentation?.primary||target.fields.find(f=>f.type!=='relation')?.name||'id';
 return new Map(records.map(r=>[r.id,fieldLabel(r[display],r.id)]));
}

/** Latest is an authored ordering, never array order or a generated ID. */
export function continuationOrderFields(schema){
 if(!schema?.fields.some(f=>f.type==='formation'&&f.formationSource&&schema.fields.some(s=>s.type==='incrementing'&&s.sequence.reuse&&s.sequence.scope===f.formationSource.split('.')[0])))return [];
 return schema.fields.filter(f=>['number','date'].includes(f.type));
}
export function uniqueLatest(rows,field){
 if(!field||!['number','date'].includes(field.type))throw Error('Choose a Number or Date ordering Field.');
 const candidates=rows.filter(r=>{const v=r[field.name];return field.type==='number'?typeof v==='number'&&Number.isFinite(v):typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&!Number.isNaN(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;});
 let latest=null,tie=false;for(const r of candidates){if(!latest||r[field.name]>latest[field.name]){latest=r;tie=false;}else if(r[field.name]===latest[field.name])tie=true;}
 return tie?null:latest;
}
