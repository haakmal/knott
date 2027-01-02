import {referenceSpecs} from '../core/structured-list.js';
import {sequenceFields} from '../core/incrementing.js';
// Read-only dependency review. The persistence boundary independently checks
// relationships on commit; a warning is not permission to bypass validation.
export async function reviewKnotRemoval(client,string,ids){
 const selected=new Set(ids),config=await client.config(),schemas=new Map(await Promise.all(Object.keys(config.strings).map(async n=>[n,await client.schema(n)])));
 const references=[],groups=[];
 for(const [n,schema] of schemas){
  const specs=referenceSpecs(schema).filter(s=>s.field.string===string),formations=schema.fields.filter(f=>f.type==='formation'&&f.formationSource!==undefined);
  if(n!==string&&!specs.length&&!formations.length)continue;
  const rows=await client.get(n),remaining=n===string?rows.filter(r=>!selected.has(r.id)):rows;
  for(const row of remaining){
   for(const spec of specs)for(const target of new Set(spec.values(row).filter(v=>selected.has(v))))references.push({string:n,id:row.id,field:spec.key,target});
   for(const f of formations){const v=row[f.name];for(const g of v?.groups||[])for(const child of g.fields.filter(x=>x.type==='reference'&&x.string===string))for(const target of new Set((v.values?.[g.id]||[]).map(item=>item[child.name]).filter(id=>selected.has(id))))references.push({string:n,id:row.id,field:`${f.name}.${g.id}.${child.name}`,target});}
  }
  if(n===string)for(const f of sequenceFields(schema)){
   const retained=new Set(remaining.map(r=>r[f.name]?.group)),seen=new Set();
   for(const r of rows.filter(r=>selected.has(r.id))){const v=r[f.name];if(!v?.group||retained.has(v.group)||seen.has(v.group))continue;seen.add(v.group);groups.push({field:f.label||f.name,number:v.number,scope:f.sequence.scope===null?null:r[f.sequence.scope]});}
  }
 }
 return {references,groups};
}
export function removalWarnings(review){
 const lines=[];
 if(review.references.length){lines.push(`${review.references.length} stored Reference relationship(s) will be affected. Current validation requires these to be resolved before deletion.`);for(const r of review.references.slice(0,8))lines.push(`${r.string} / ${r.id} / ${r.field}`);if(review.references.length>8)lines.push(`… and ${review.references.length-8} more.`);}
 for(const g of review.groups.slice(0,8))lines.push(`${g.field} ${g.number}${g.scope===null?'':` (${g.scope})`} will no longer exist in this grouping.`);
 if(review.groups.length>8)lines.push(`… and ${review.groups.length-8} more grouping(s).`);
 return lines;
}
