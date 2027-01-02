// Contextual sequence values are derived from live records. The group identity
// distinguishes independent allocations from intentional reuse, including offline.
export const sequenceFields=schema=>schema.fields.filter(f=>f.type==='incrementing');
const fail=(f,m)=>{throw Error(`${f.label||f.name}: ${m}`);};
const validId=v=>typeof v==='string'&&/^[a-zA-Z0-9_-]{1,128}$/.test(v);
export function assertSequenceSchema(schema,{nested=false}={}){
 for(const f of schema.fields){
  if(f.type!=='incrementing'){if(f.sequence!==undefined)fail(f,'sequence settings require an Incrementing Field.');continue;}
  const s=f.sequence;
  if(nested||!s||typeof s!=='object'||Array.isArray(s)||Object.keys(s).some(k=>!['scope','start','step','reuse'].includes(k))||!Number.isSafeInteger(s.start)||s.start<0||!Number.isSafeInteger(s.step)||s.step<1||typeof s.reuse!=='boolean')fail(f,'choose a valid sequence scope, non-negative starting value and positive step.');
  if(s.scope!==null&&!schema.fields.some(x=>x.name===s.scope&&x.type==='reference'))fail(f,'scope must be the current String or a Reference Field.');
  if(Object.hasOwn(f,'default')||f.visibleWhen!==undefined||f.lessThanOrEqualTo!==undefined||f.min!==undefined||f.max!==undefined||f.integer!==undefined)fail(f,'defaults, visibility and numerical constraints are not supported for sequences.');
 }
}
export function assertSequenceValue(f,v){
 if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).length!==2||!validId(v.group)||!Number.isSafeInteger(v.number)||v.number<f.sequence.start||(v.number-f.sequence.start)%f.sequence.step!==0)fail(f,'invalid stored sequence value.');
}
function scope(f,row){const k=f.sequence.scope;if(k===null)return '';const v=row[k];if(typeof v!=='string'||!v.trim())fail(f,'choose the scope Reference first.');return v;}
export function sequenceGroups(f,rows,row){const key=scope(f,row),groups=new Map();for(const r of rows){if(r[f.name]==null||r[f.name]==='')continue;assertSequenceValue(f,r[f.name]);if(scope(f,r)!==key)continue;groups.set(r[f.name].group,r[f.name]);}return [...groups.values()].sort((a,b)=>a.number-b.number||a.group.localeCompare(b.group));}
export function nextSequence(f,groups){const n=groups.length?groups.reduce((max,g)=>Math.max(max,g.number),f.sequence.start)+f.sequence.step:f.sequence.start;if(!Number.isSafeInteger(n))fail(f,'sequence limit reached.');return n;}
export function allocateSequences(schema,rows,record){
 for(const f of sequenceFields(schema)){
  const request=record[f.name];if(request==null||request==='')continue;
  const groups=sequenceGroups(f,rows,record);
  if(request.allocate==='new'&&Object.keys(request).length===1){record[f.name]={number:nextSequence(f,groups),group:globalThis.crypto.randomUUID()};}
  else if(request.allocate==='reuse'&&Object.keys(request).length===2&&f.sequence.reuse){const value=groups.find(g=>g.group===request.group);if(!value)fail(f,'the selected grouping no longer exists. Reopen the entry.');record[f.name]={...value};}
  else fail(f,'choose a new or existing sequence through the record editor.');
 }
 return record;
}
export function assertSequenceCollections(schema,rows){
 for(const f of sequenceFields(schema)){
  const identities=new Map(),numbers=new Map();
  for(const row of rows){const v=row[f.name];if(v==null||v==='')continue;assertSequenceValue(f,v);const k=scope(f,row),identity=JSON.stringify([k,v.number]), prior=identities.get(v.group),other=numbers.get(identity);
   if(prior!==undefined&&prior!==identity||other!==undefined&&(other!==v.group||!f.sequence.reuse))fail(f,'sequence conflict: independent or inconsistent groupings share a sequence. Review the records; no values were merged.');
   identities.set(v.group,identity);numbers.set(identity,v.group);
  }
 }
}
export function assertSequenceEdits(schema,before,after){const old=new Map(before.map(r=>[r.id,r]));for(const r of after){const p=old.get(r.id);if(!p)continue;for(const f of sequenceFields(schema)){const a=p[f.name],b=r[f.name];if(((a==null||a==='')?(b!=null&&b!==''):(a.number!==b?.number||a.group!==b?.group))||(a!=null&&a!==''&&f.sequence.scope!==null&&p[f.sequence.scope]!==r[f.sequence.scope]))fail(f,'saved sequence and its scope are read-only. Create a new Knot instead.');}}}

export function assertSequenceSchemaEdits(before,after,rows){for(const f of sequenceFields(before)){if(!rows.some(r=>r[f.name]!=null&&r[f.name]!==''))continue;const next=after.fields.find(x=>x.name===f.name);if(!next)continue;if(next.type!==f.type||['scope','start','step','reuse'].some(k=>next.sequence?.[k]!==f.sequence[k])||(f.sequence.scope!==null&&before.fields.find(x=>x.name===f.sequence.scope)?.string!==after.fields.find(x=>x.name===f.sequence.scope)?.string))fail(f,'saved sequence configuration cannot change while assigned Knots exist.');}}
