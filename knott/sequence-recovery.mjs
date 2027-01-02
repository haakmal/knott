// Private, explicitly reviewed backup recovery. No live pairing or replacement.
import {inspectDeviceBackup,exportDeviceBackup,deviceBackupLimit} from './core/device-backup.js';
import {reviewSequenceConflicts,resolveSequenceConflicts} from './core/sequence-review.js';
import {sameData} from './core/layout.js';
import {readFile,realpath,stat,writeFile} from 'node:fs/promises';
import {resolve,join,dirname,basename,sep} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
const root=await realpath(fileURLToPath(new URL('../',import.meta.url)));
const outside=p=>p!==root&&!p.startsWith(root+sep);
const hash=s=>createHash('sha256').update(s).digest('hex');
async function privateText(filename){const p=await realpath(resolve(filename));const info=await stat(p);if(!outside(p)||!info.isFile()||info.size>deviceBackupLimit)throw Error('Use private files outside the checkout, up to 16 MiB.');const text=await readFile(p,'utf8');if(Buffer.byteLength(text)>deviceBackupLimit)throw Error('Private file exceeds 16 MiB.');return text;}
async function review(files){
 const texts=await Promise.all(files.map(privateText)),parsed=await Promise.all(texts.map(inspectDeviceBackup));
 if(parsed.slice(1).some(x=>!sameData(x.definitions,parsed[0].definitions)))throw Error('Saved definitions differ; manual recovery required.');
 const snapshots=parsed.map(x=>x.snapshot),conflicts=await reviewSequenceConflicts(...snapshots);
 const reviewToken=hash(JSON.stringify(['knott-sequence-recovery-v1',...texts.map(hash)]));
 return {snapshots,definitions:parsed[0].definitions,summary:{project:snapshots[0].projectKey,revisions:snapshots.map(x=>x.revision),conflicts,reviewToken}};
}
export async function reviewSequenceBackups(...files){return (await review(files)).summary;}
export async function resolveSequenceBackups(files,decisionFile,output,token){
 const {snapshots,definitions,summary}=await review(files);if(token!==summary.reviewToken)throw Error('Review token differs. Review the exact three backups again.');
 const decisions=JSON.parse(await privateText(decisionFile));const {snapshot,changes}=await resolveSequenceConflicts(...snapshots,decisions);
 const target=join(await realpath(dirname(resolve(output))),basename(resolve(output)));if(!outside(target))throw Error('Keep recovery backups outside Knott.');
 const text=await exportDeviceBackup({kind:'device',exportSnapshot:async()=>snapshot},{definitions});
 await writeFile(target,text,{flag:'wx',mode:0o600});return {changes,records:Object.values(snapshot.records).reduce((n,r)=>n+r.length,0)};
}
