import test from 'node:test';
import assert from 'node:assert/strict';
import {aggregateKnots,runAggregate,validateAggregate} from '../core/aggregate.js';
import {formationOperands,operandKey,formationValues,filterFormation,sequenceGroupsForDisplay} from '../core/contextual-operations.js';
import {runWeave,validateWeave} from '../../fabric/weaves/runtime.js';
import {stringify,parse} from '../core/yaml.js';
const schema={fields:[{name:'title',type:'text'},{name:'profile',type:'reference',string:'profiles'},{name:'session',label:'Session',type:'incrementing',sequence:{scope:'profile',start:1,step:1,reuse:true}},{name:'state',type:'formation',formationSource:'profile.definition'}]};
const groups=[{id:'players',label:'Players',repeat:true,fields:[{name:'score',label:'Score',type:'number'},{name:'active',label:'Active',type:'boolean'},{name:'role',label:'Role',type:'select',options:['A','B']}]}];
const row=(id,profile,number,group,values,definition=groups)=>({id,title:id,profile,session:{number,group},state:{source:{string:'profiles',id:profile,key:'definition'},groups:structuredClone(definition),values:{players:values.map((v,i)=>({id:`item-${i+1}`,...v}))}}});
const rows=[row('a1','a',1,'a-one',[{score:0,active:false,role:'A'},{score:4,active:true,role:'B'}]),row('a2','a',1,'a-one',[{score:2,active:false,role:'A'},{}]),row('a3','a',2,'a-two',[{}]),row('b1','b',1,'b-one',[{score:100,active:false,role:'A'}]),{id:'empty',profile:'b'}];
const operand={field:'state',sourceId:'a',group:'players',child:'score',type:'number'};
const config={type:'aggregate',source:'entries',aggregate:{operation:'sum',formationMeasure:operand}};
const options={schema};
test('contextual operand discovery keeps equal labels, group keys and field keys from different owners distinct',()=>{
 const before=structuredClone(rows),choices=formationOperands(schema,rows);assert.equal(choices.length,6);assert.equal(choices.filter(c=>c.operand.child==='score').length,2);assert.notEqual(operandKey(choices[0].operand),operandKey(choices[3].operand));assert.deepEqual(formationValues(rows[0],operand,schema),[0,4]);assert.deepEqual(formationValues(rows[3],operand,schema),[]);assert.deepEqual(formationValues(rows[2],operand,schema),[]);assert.deepEqual(rows,before);
 const revised=row('new','a',3,'a-three',[{score:'high'}],[{id:'players',label:'Players',repeat:true,fields:[{name:'score',label:'Score',type:'text'}]}]);assert.deepEqual(formationValues(revised,operand,schema),[]);assert.equal(formationOperands(schema,[...rows,revised]).filter(c=>c.operand.child==='score').length,3);
});
test('typed formation filtering is existential per record; missing never matches false or zero',()=>{
 const rule={operand,operator:'eq',value:0};assert.deepEqual(filterFormation(rows,rule,schema).map(r=>r.id),['a1']);
 assert.deepEqual(filterFormation(rows,{operand:{...operand,child:'active',type:'boolean'},operator:'eq',value:false},schema).map(r=>r.id),['a1','a2']);
 assert.deepEqual(filterFormation(rows,{...rule,operator:'gte',value:2},schema).map(r=>r.id),['a1','a2']);
 assert.throws(()=>filterFormation(rows,{...rule,value:'0'},schema),/typed/);assert.throws(()=>validateWeave({type:'form',source:'entries',formationFilter:rule},schema),/Formation conditions/);
 assert.deepEqual(runWeave({type:'filter',source:'entries',formationFilter:rule,filters:[{field:'title',operator:'eq',value:'a2'}]},rows,options).result,[]);
 assert.equal(runWeave({type:'counter',source:'entries',formationFilter:{...rule,operator:'gte',value:2},distinctBy:'session'},rows,options).result,1);
});
test('numeric Formation aggregate uses each present instance, keeps zero, counts missing records and respects selection',()=>{
 for(const [operation,value] of Object.entries({sum:6,mean:2,median:2,min:0,max:4})){const r=runWeave({...config,aggregate:{operation,formationMeasure:operand}},rows,options).result;assert.equal(r.rows[0].value,value);assert.equal(r.rows[0].validCount,3);assert.equal(r.rows[0].missingCount,3);assert.equal(r.rows[0].recordCount,5);assert.equal(r.formationMeasure.sourceId,'a');}
 const filtered={...config,formationFilter:{operand,operator:'gt',value:3}};const r=runWeave(filtered,rows,options);assert.deepEqual(r.matches.map(x=>x.id),['a1']);assert.equal(r.result.rows[0].validCount,2);assert.equal(r.result.rows[0].value,4); // whole record selected, not just matching instance
 assert.equal(runWeave({...config,selectedIds:['b1']},rows,options).result.rows[0].value,0);assert.equal(runWeave({...config,selectedIds:['b1'],aggregate:{operation:'mean',formationMeasure:operand}},rows,options).result.rows[0].value,null);
 assert.throws(()=>validateAggregate({operation:'sum',field:'title',formationMeasure:operand},schema),/numerical Formation/);assert.throws(()=>validateAggregate({operation:'sum',formationMeasure:{...operand,type:'boolean'}},schema));assert.throws(()=>validateAggregate({operation:'count',relation:'foo',formationFilter:{operand,operator:'eq',value:0}},schema),/inverse Relation/);
 assert.deepEqual(parse(stringify(config)),config);
});
test('sequence grouping and distinct Aggregate preserve identities, ordered number and scoped labels; missing unassigned stays outside measure',async()=>{
 const field=schema.fields[2],labels=new Map([['a','Profile A'],['b','Profile B']]);const groups=sequenceGroupsForDisplay(rows,field,labels);assert.deepEqual(groups.map(g=>[g.key,g.label,g.records.length]),[['a-one','Profile A / Session 1',2],['a-two','Profile A / Session 2',1],['b-one','Profile B / Session 1',1]]);
 const r=aggregateKnots({operation:'count',groupBy:'session'},rows,{schema,referenceLabels:labels});assert.deepEqual(r.rows.map(g=>[g.key,g.value]),[['a-one',2],['a-two',1],['b-one',1]]);assert.equal(r.excludedGroupCount,1);
 assert.equal(aggregateKnots({operation:'distinct',field:'session'},rows,options).rows[0].value,3);
 assert.deepEqual(runWeave({type:'filter',source:'entries',groupBySequence:'session'},rows,options).result,rows);assert.throws(()=>validateWeave({type:'filter',source:'entries',groupBySequence:'profile'},schema));
 const client={schema:async s=>s==='entries'?schema:{fields:[{name:'title',type:'text'}]},get:async s=>s==='entries'?rows:[{id:'a',title:'Profile A'},{id:'b',title:'Profile B'}]};assert.deepEqual((await runAggregate(client,{source:'entries',operation:'count',groupBy:'session'})).rows,r.rows);
 const duplicate=structuredClone(rows[3]);duplicate.session.group='a-one';assert.throws(()=>sequenceGroupsForDisplay([...rows,duplicate],field),/inconsistent/);
});
test('historical operand ignores missing or differently typed definitions but rejects malformed matching snapshots',()=>{
 const bad=structuredClone(rows[0]);bad.state.values.players[0].score='bad';assert.throws(()=>formationValues(bad,operand,schema));const forged=structuredClone(rows[0]);forged.state.source.id='b';assert.throws(()=>formationValues(forged,operand,schema),/source does not match/);
 const renamed=structuredClone(rows[0]);renamed.state.groups[0].label='New label';renamed.state.groups[0].fields[0].label='Renamed';assert.deepEqual(formationValues(renamed,operand,schema),[0,4]);
});
