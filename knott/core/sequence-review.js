// Review independent allocations in three valid snapshots. No store or transport
// access. Ordinary three-way record conflicts still refuse; never infer ancestry.
import {validateCompleteDeviceSnapshot} from './device-record-adapter.js?v=1.5.0-alpha.4';
import {reconcileSnapshots} from './device-sync.js?v=1.5.0-alpha.4';
import {sequenceFields,nextSequence} from './incrementing.js';
import {sameData} from './layout.js';
const key=(scope,number)=>JSON.stringify([scope,number]);
const groups=(f,rows)=>{const byId=new Map();for(const row of rows){const v=row[f.name];if(!v)continue;const scope=f.sequence.scope===null?null:row[f.sequence.scope];if(!byId.has(v.group))byId.set(v.group,{group:v.group,number:v.number,scope,ids:[]});byId.get(v.group).ids.push(row.id);}return byId;};
async function inspect(base,local,incoming){
 for(const s of [base,local,incoming])await validateCompleteDeviceSnapshot(s);
 if([local,incoming].some(s=>s.projectKey!==base.projectKey||!sameData(s.config,base.config)||!sameData(s.schemas,base.schemas)||s.revision<base.revision))throw Error('Use compatible snapshots and their actual common ancestor.');
 const conflicts=[];
 for(const [string,schema] of Object.entries(base.schemas))for(const f of sequenceFields(schema)){
  const b=groups(f,base.records[string]),l=groups(f,local.records[string]),r=groups(f,incoming.records[string]);
  const byNumber=new Map([...l.values()].map(g=>[key(g.scope,g.number),g]));
  for(const right of r.values()){
   const left=byNumber.get(key(right.scope,right.number));if(!left||left.group===right.group)continue;
   // A group present in the ancestor or on both sides is not an independent
   // allocation. Do not rewrite shared/history assignments in this workflow.
   if(b.has(left.group)||b.has(right.group)||r.has(left.group)||l.has(right.group))throw Error('Conflict includes an established or shared grouping; manual recovery required.');
   if(left.ids.some(id=>base.records[string].some(x=>x.id===id)||incoming.records[string].some(x=>x.id===id))||right.ids.some(id=>base.records[string].some(x=>x.id===id)||local.records[string].some(x=>x.id===id)))throw Error('Conflict includes an existing Knot identity; manual recovery required.');
   conflicts.push({id:JSON.stringify([string,f.name,left.group,right.group]),string,field:f.name,scope:left.scope,number:left.number,local:left,incoming:right,canCombine:f.sequence.reuse});
  }
 }
 if(!conflicts.length)throw Error('No independently allocated sequence conflicts found.');
 return conflicts;
}
async function apply(base,local,incoming,conflicts,decisions){
 if(!Array.isArray(decisions)||decisions.length!==conflicts.length)throw Error('Choose exactly one decision for every conflict.');
 const choices=new Map();for(const d of decisions){if(!d||Object.keys(d).length!==2||typeof d.id!=='string'||!['combine','separate'].includes(d.action)||choices.has(d.id))throw Error('Invalid or duplicate conflict decision.');choices.set(d.id,d.action);}
 const adjusted=structuredClone(incoming),changes=[];
 for(const c of conflicts){
  const action=choices.get(c.id);if(!action)throw Error('Missing conflict decision.');
  const f=base.schemas[c.string].fields.find(x=>x.name===c.field);let value;
  if(action==='combine'){
   if(!c.canCombine)throw Error('This sequence does not permit reuse. Keep the groups separate.');
   value={number:c.number,group:c.local.group};
  }else{
   const all=[...groups(f,local.records[c.string]).values(),...groups(f,adjusted.records[c.string]).values()].filter(g=>g.scope===c.scope);
   value={number:nextSequence(f,all),group:c.incoming.group};
  }
  for(const row of adjusted.records[c.string])if(c.incoming.ids.includes(row.id))row[c.field]={...value};
  changes.push({id:c.id,action,number:value.number,affected:c.incoming.ids.length});
 }
 // Revalidate every constraint, including historical Formation consistency.
 // The normal merger rejects all unrelated record and relationship conflicts.
 await validateCompleteDeviceSnapshot(adjusted);
 const snapshot=await reconcileSnapshots(base,local,adjusted);
 return {snapshot,changes};
}
export async function reviewSequenceConflicts(base,local,incoming){
 const conflicts=await inspect(base,local,incoming);
 const {changes}=await apply(base,local,incoming,conflicts,conflicts.map(c=>({id:c.id,action:'separate'})));
 const reviewed=[];
 for(let i=0;i<conflicts.length;i++){
  const c=conflicts[i],entry={...c,separateNumber:changes[i].number};
  if(!c.canCombine)entry.combineReason='This Field does not permit reuse.';
  else try{await apply(base,local,incoming,conflicts,conflicts.map(x=>({id:x.id,action:x.id===c.id?'combine':'separate'})));}
  catch(e){entry.canCombine=false;entry.combineReason=e.message;}
  reviewed.push(entry);
 }
 return reviewed;
}
export async function resolveSequenceConflicts(base,local,incoming,decisions){
 const conflicts=await inspect(base,local,incoming);
 return apply(base,local,incoming,conflicts,decisions);
}
