#!/usr/bin/env node
// Loopback acceptance service ONLY. The stable server and protocol are unchanged.
// All fixture operations share a cooperative exclusive lock; never open this
// database with another server or manually remove an active lock.
import {DatabaseSync} from 'node:sqlite';
import {mkdir,realpath,lstat,stat,open,unlink,copyFile} from 'node:fs/promises';
import {constants} from 'node:fs';
import {resolve,dirname,basename} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {openStorageService} from './storage.mjs';
import {reviewServerStructure} from '../core/connected-structure.js';
import {assets} from '../tests/device-offline/shell-assets.js';
import {seed,projectKey,extendedDefinitions} from '../tests/connected-structure/fixture.js';
const root=new URL('../../',import.meta.url),scope=new URL('knott/tests/connected-structure/',root);
const fail=message=>new Error(message);
async function lockDatabase(path){
  if(typeof path!=='string'||!path||path===':memory:')throw fail('Choose an explicit private fixture database.');
  const absolute=resolve(path);await mkdir(dirname(absolute),{recursive:true,mode:0o700});const parent=await realpath(dirname(absolute)),file=resolve(parent,basename(absolute)),repo=await realpath(fileURLToPath(root));
  if(file===repo||file.startsWith(repo+'/'))throw fail('Keep the fixture database outside the repository.');
  const lock=file+'.structure-lock';let handle;try{handle=await open(lock,'wx',0o600);}catch(e){if(e.code==='EEXIST')throw fail('Fixture database is locked. Stop the fixture service before review or apply.');throw e;}
  let released=false;
  const release=async()=>{if(released)return;released=true;try{await handle.close();}finally{await unlink(lock);}};
  try{await handle.writeFile(`${process.pid}\n`);let exists=true;try{const info=await lstat(file);if(!info.isFile()||info.isSymbolicLink()||info.nlink!==1||(info.mode&0o077))throw fail('Fixture database must be a private ordinary file (chmod 600), not a link.');}catch(e){if(e.code!=='ENOENT')throw e;exists=false;}return {file,exists,release};}catch(e){await release();throw e;}
}
function state(db){const row=db.prepare('SELECT server_id,revision,snapshot FROM state WHERE id=1').get();if(!row)throw fail('Fixture has not been initialised.');const snapshot=JSON.parse(row.snapshot);if(snapshot.projectKey!==projectKey)throw fail('Only the dedicated fictional structural fixture is supported.');return {version:1,serverId:row.server_id,revision:row.revision,snapshot};}
function openExisting(file){return new DatabaseSync(file);}
function staticAssets(){
  const allowed=new Map();const add=u=>allowed.set('/'+u.pathname.slice(root.pathname.length),u);
  for(const name of assets){const u=new URL(name,new URL('knott/tests/device-offline/',root));const p=u.pathname.slice(root.pathname.length);if(/^(knott\/(core|vendor|workbench\/icons)\/|fabric\/weaves\/)/.test(p))add(u);}
  for(const name of ['index.html','app.js','fixture.js','../device-server/style.css','../../core/connected-structure.js','../../core/device-structure.js'])add(new URL(name,scope));
  allowed.set('/knott/tests/connected-structure/',new URL('index.html',scope));return allowed;
}
export async function openStructureTestService({dbPath,token}={}){
  const lock=await lockDatabase(dbPath);let service;
  try{if(lock.exists){const db=openExisting(lock.file);try{state(db);}finally{db.close();}}
    service=await openStorageService({dbPath:lock.file,...(!lock.exists?{seed}:{}),token,staticAssets:staticAssets(),validateSnapshot:s=>{if(s.projectKey!==projectKey)throw fail('Wrong fixture project.');}});
    let closed=false;return {listen:port=>service.listen(port),async close(){if(closed)return;closed=true;try{await service.close();}finally{await lock.release();}}};
  }catch(e){await lock.release();throw e;}
}
const reviewToken=review=>createHash('sha256').update(JSON.stringify(review)).digest('hex');
export async function maintainStructureTest({dbPath,applyToken}={}){
  const lock=await lockDatabase(dbPath);let db,transaction=false;
  try{if(!lock.exists)throw fail('Initialise the fictional fixture server first.');db=openExisting(lock.file);
    // DELETE journal is the existing service contract. Do not copy WAL state.
    if(db.prepare('PRAGMA journal_mode').get().journal_mode!=='delete')throw fail('Unexpected database journal mode. Stop and review the database.');
    db.exec('PRAGMA busy_timeout=5000; BEGIN IMMEDIATE');transaction=true;
    const before=state(db),result=await reviewServerStructure(before,extendedDefinitions()),token=reviewToken(result.review);
    const summary={serverRevision:before.revision,addedStrings:result.addedStrings,addedFields:result.addedFields,retained:result.retained,reviewToken:token};
    if(applyToken===undefined){db.exec('ROLLBACK');transaction=false;return summary;}
    if(applyToken!==token)throw fail('Review is stale or incorrect. Nothing was saved. Review again.');
    const backup=lock.file+`.before-structure-${before.revision}.sqlite`;
    await copyFile(lock.file,backup,constants.COPYFILE_EXCL);if((await stat(backup)).mode&0o077)throw fail('Backup is not private. Nothing was saved.');
    const changed=db.prepare('UPDATE state SET revision=?,snapshot=? WHERE id=1 AND server_id=? AND revision=? AND snapshot=?').run(result.proposed.revision,JSON.stringify(result.proposed.snapshot),before.serverId,before.revision,db.prepare('SELECT snapshot FROM state WHERE id=1').get().snapshot);
    if(changed.changes!==1)throw fail('Server changed after review. Nothing was saved.');db.exec('COMMIT');transaction=false;
    return {...summary,applied:true,revision:result.proposed.revision,backup};
  }finally{try{if(transaction)db.exec('ROLLBACK');}finally{try{db?.close();}finally{await lock.release();}}}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){try{
  const [command,...args]=process.argv.slice(2),options={};for(let i=0;i<args.length;i+=2){if(!['--db','--port','--review'].includes(args[i])||!args[i+1]||Object.hasOwn(options,args[i]))throw fail('Use serve|review|apply --db PATH [--port 8791 | --review TOKEN].');options[args[i]]=args[i+1];}
  const dbPath=options['--db'];if(command==='serve'&&!options['--review']){const port=Number(options['--port']??8791);if(!Number.isInteger(port)||port<1||port>65535)throw fail('Invalid port.');const service=await openStructureTestService({dbPath,token:process.env.KNOTT_STORAGE_TOKEN});try{const url=await service.listen(port);console.log(url+'/knott/tests/connected-structure/');}catch(e){await service.close();throw e;}for(const signal of ['SIGINT','SIGTERM'])process.once(signal,async()=>{await service.close();process.exit(0);});}
  else if(!options['--port']&&((command==='review'&&!options['--review'])||(command==='apply'&&options['--review'])))console.log(JSON.stringify(await maintainStructureTest({dbPath,applyToken:options['--review']}),null,2));
  else throw fail('Use serve|review|apply --db PATH [--port 8791 | --review TOKEN].');
}catch(e){console.error(e.message);process.exitCode=1;}}
