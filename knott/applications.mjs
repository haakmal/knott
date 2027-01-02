#!/usr/bin/env node
// Local application management. No credentials, remote calls or project writes.
import {createDeviceApp, availableDeviceApps} from './create-device-app.mjs';
import {inspectDeviceBackup,deviceBackupLimit} from './core/device-backup.js';
import {validateCompleteDeviceSnapshot} from './core/device-record-adapter.js?v=1.5.0-alpha.4';
import {readFile,lstat,realpath,stat,writeFile} from 'node:fs/promises';
import {resolve,join,sep,dirname,basename} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
const root=await realpath(fileURLToPath(new URL('../',import.meta.url)));
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const outside=(p,dir)=>p!==dir&&!p.startsWith(dir+sep);
const safePath=p=>typeof p==='string'&&p.length>0&&p.length<=512&&!/[\\:\x00-\x1f]/.test(p)&&p.split('/').every(s=>s&&s!=='.'&&s!=='..');
async function regular(p){const actual=await realpath(p);if(actual!==p||!(await lstat(p)).isFile())throw Error('Not a regular file: '+p);return p;}
export async function verifyApplication(directory){
  const dir=await realpath(resolve(directory));
  if(!outside(dir,root))throw Error('Choose the independent application directory outside Knott.');
  const manifestPath=await regular(join(dir,'starter-manifest.json'));
  if((await stat(manifestPath)).size>1024*1024)throw Error('Starter manifest is too large.');
  const m=JSON.parse(await readFile(manifestPath,'utf8'));
  if(m?.format!==1||typeof m.starter!=='string'||typeof m.core!=='string'||typeof m.version!=='string'||!Array.isArray(m.files)||!m.files.length||m.files.length>1000)throw Error('Invalid starter manifest.');
  const seen=new Set();for(const f of m.files){if(!safePath(f?.path)||f.path==='starter-manifest.json'||seen.has(f.path)||!/^[a-f0-9]{64}$/.test(f.sha256))throw Error('Invalid starter manifest path or hash.');seen.add(f.path);}
  const changed=[];for(const f of m.files){try{const p=await regular(join(dir,f.path));if(hash(await readFile(p))!==f.sha256)changed.push({path:f.path,status:'modified'});}catch(e){changed.push({path:f.path,status:e.code==='ENOENT'?'missing':'unreadable or unsafe'});}}
  return {starter:m.starter,version:m.version,core:m.core,checked:m.files.length,changed,valid:changed.length===0};
}
export async function inspectApplicationBackup(filename,string){
  const p=await realpath(resolve(filename));if(!outside(p,root))throw Error('Keep private backups outside the Knott checkout.');
  if(!(await stat(p)).isFile()||(await stat(p)).size>deviceBackupLimit)throw Error('Choose a backup file up to 16 MiB.');
  const backup=await inspectDeviceBackup(await readFile(p,'utf8'));
  await validateCompleteDeviceSnapshot(backup.snapshot);
  if(string!==undefined&&!Object.hasOwn(backup.snapshot.records,string))throw Error('Unknown String. Inspect the summary first.');
  return string===undefined?backup.summary:{string,records:backup.snapshot.records[string],provenance:(backup.snapshot.provenance??[]).filter(e=>e.string===string)};
}
const help=`Knott applications\n  list\n  create <starter> <new-directory>\n  verify <application-directory>\n  inspect-backup <private-file.json> [--string <key>]\n  select-fabric <private-backup.json> <selection.json> <new-definitions.json>\n  review-fabric <definitions.json> <name>\n  publish-fabric <definitions.json> <name> <new-directory> --review <token>\n  review-sequences <base.json> <local.json> <incoming.json>\n  resolve-sequences <base.json> <local.json> <incoming.json> <decisions.json> <new-backup.json> --review <token>\n\nRun from the Knott checkout: node knott/applications.mjs <command>\nVerification compares the local starter manifest, not a remote signature.\nInspection is read-only; --string prints private values to the terminal.\nFabric publication creates a new local-only package, never modifies a live application.`;
async function main(args){const [command,...rest]=args;if(!command||command==='--help'){console.log(help);return;}
  if(command==='list'&&!rest.length)console.log(JSON.stringify(availableDeviceApps(),null,2));
  else if(command==='create'&&rest.length===2){const m=await createDeviceApp(...rest);console.log(`Created ${m.starter} ${m.version} (${m.files.length} checked files). No records copied.\nRead README.md and DEPLOYMENT.md in the new directory.`);}
  else if(command==='verify'&&rest.length===1){const result=await verifyApplication(rest[0]);console.log(JSON.stringify(result,null,2));if(!result.valid)process.exitCode=1;}
  else if(command==='inspect-backup'&&(rest.length===1||(rest.length===3&&rest[1]==='--string')))console.log(JSON.stringify(await inspectApplicationBackup(rest[0],rest[2]),null,2));
  else if(command==='select-fabric'&&rest.length===3){
    const [backup,selectionFile,output]=rest;const readPrivate=async filename=>{const p=await realpath(resolve(filename));if(!outside(p,root)||!(await stat(p)).isFile()||(await stat(p)).size>deviceBackupLimit)throw Error('Use private files outside the checkout, up to 16 MiB.');return readFile(p,'utf8');};
    const target=join(await realpath(dirname(resolve(output))),basename(resolve(output)));if(!outside(target,root))throw Error('Keep the selected export outside Knott.');
    const {exportFabricPublication}=await import('./core/fabric-publication.js');const selection=JSON.parse(await readPrivate(selectionFile));const text=await exportFabricPublication(await readPrivate(backup),{selection});await writeFile(target,text,{flag:'wx',mode:0o600});console.log(`Selected ${selection.length} complete Knot(s). Review the private export before publication; no unselected records or provenance copied.`);
  }
  else if(command==='review-fabric'&&rest.length===2){const {reviewFabric}=await import('./fabric-publication.mjs');console.log(JSON.stringify(await reviewFabric(...rest),null,2));}
  else if(command==='publish-fabric'&&rest.length===5&&rest[3]==='--review'){const {publishFabric}=await import('./fabric-publication.mjs');const result=await publishFabric(rest[0],rest[1],rest[2],rest[4]);console.log(`Created local application Fabric (${result.manifest.files.length} checked files). ${result.records} explicitly selected seed Knot(s). Read README.md.`);}
  else if(command==='review-sequences'&&rest.length===3){const {reviewSequenceBackups}=await import('./sequence-recovery.mjs');console.log(JSON.stringify(await reviewSequenceBackups(...rest),null,2));}
  else if(command==='resolve-sequences'&&rest.length===7&&rest[5]==='--review'){const {resolveSequenceBackups}=await import('./sequence-recovery.mjs');console.log(JSON.stringify(await resolveSequenceBackups(rest.slice(0,3),rest[3],rest[4],rest[6]),null,2));}
  else throw Error(help);
}
if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url)try{await main(process.argv.slice(2));}catch(e){console.error(e.message);process.exitCode=1;}
