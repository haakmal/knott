import {openDeviceRecordAdapter} from '../../core/device-record-adapter.js?v=1.5.0-alpha.4';
import {createDeviceSync,createSnapshotTransport} from '../../core/device-sync.js?v=1.5.0-alpha.4';
import {exportDeviceBackup} from '../../core/device-backup.js?v=1.5.0-alpha.4';
import {createConnectedStructureAccess,readStoredDeviceStructure} from '../../core/connected-structure.js?v=1.6.0-alpha.3.1';
import {seed,projectKey} from './fixture.js';
const $=id=>document.getElementById(id);let adapter,structure,busy=false,review;
const transport=()=>createSnapshotTransport({token:$('token').value});
const controls=['string','value','context','save','sync','adopt','review','backup','apply','cancel'];
function enable(){for(const id of controls)$(id).disabled=!adapter||busy;}
function clearPlan(){review=null;structure=null;$('plan').hidden=true;}
async function show(){const s=await adapter.exportSnapshot(),name=$('string').value;$('records').replaceChildren();$('context-row').hidden=!s.schemas[name].fields.some(f=>f.name==='context');for(const row of s.records[name]){const li=document.createElement('li');li.textContent=`${row.value}${row.context?' · '+row.context:''} (${row.id})`;$('records').append(li);}$('status').textContent=`Device revision ${s.revision} · ${Object.keys(s.schemas).length} String(s) · ${Object.values(s.records).reduce((n,r)=>n+r.length,0)} Knot(s).`;}
async function reopen(){adapter?.close();adapter=null;const saved=await readStoredDeviceStructure({projectKey});adapter=await openDeviceRecordAdapter({...seed,...saved,records:{}});$('string').replaceChildren(...Object.entries(await adapter.config().then(c=>c.strings)).map(([name,d])=>{const o=document.createElement('option');o.value=name;o.textContent=d.label;return o;}));await show();}
async function run(fn){if(busy)return;busy=true;enable();try{await fn();}catch(e){$('sync-status').textContent=e.message;if(!adapter)$('status').textContent='Device not open. Reload to retry.';}finally{busy=false;enable();}}
$('string').onchange=()=>run(show);$('token').oninput=clearPlan;
$('save').onclick=()=>run(async()=>{if(!$('value').value.trim()||!Number.isFinite(Number($('value').value)))throw Error('Enter a number.');clearPlan();await adapter.add($('string').value,{id:crypto.randomUUID(),value:Number($('value').value),...(!$('context-row').hidden&&$('context').value?{context:$('context').value}:{})},{provenance:{source:'workbench',origin:'connected-fixture'}});$('value').value=$('context').value='';await show();$('sync-status').textContent='Saved on device.';});
async function sync(adoptRemote=false){clearPlan();const result=await createDeviceSync(adapter,transport()).sync({adoptRemote});await show();$('sync-status').textContent=`${result.state} · Server revision ${result.revision}.`;}
$('sync').onclick=()=>run(()=>sync());$('adopt').onclick=()=>{if(confirm('Adopt only into an unused fictional device?'))run(()=>sync(true));};
$('review').onclick=()=>run(async()=>{clearPlan();structure=createConnectedStructureAccess({projectKey,transport:transport()});review=await structure.review();$('summary').textContent=`New Strings: ${review.addedStrings.join(', ')||'none'}. New Fields: ${review.addedFields.map(f=>f.string+'.'+f.field).join(', ')||'none'}. Local ${review.localRecords}, server ${review.remoteRecords}, reconciled ${review.mergedRecords} Knots. No writes yet.`;$('plan').hidden=false;});
$('cancel').onclick=()=>{clearPlan();$('sync-status').textContent='Review cancelled. Nothing saved.';};
$('apply').onclick=()=>run(async()=>{if(!review)return;await structure.apply(review);clearPlan();await reopen();$('sync-status').textContent='Definitions applied locally. Synchronise to send any retained local records.';});
$('backup').onclick=()=>run(async()=>{const url=URL.createObjectURL(new Blob([await exportDeviceBackup(adapter)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='knott-connected-structure-fictional.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});
run(reopen);
