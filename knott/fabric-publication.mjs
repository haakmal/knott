// Local Fabric publication: reviewed definitions -> independent static package.
// No repository data, live storage, credentials, or network deployment.
import {readFile,writeFile,realpath,lstat,mkdir,readdir,rm,stat} from 'node:fs/promises';
import {resolve,join,dirname,basename,sep,posix} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash,randomUUID} from 'node:crypto';
import {inspectFabricPublication} from './core/fabric-publication.js';
import {deviceBackupLimit} from './core/device-backup.js';
import {assets as fixtureAssets} from './tests/device-fabric/shell-assets.js';
const root=await realpath(fileURLToPath(new URL('../',import.meta.url)));
const version='1.6.0-alpha.4.10';
const hash=value=>createHash('sha256').update(value).digest('hex');
const outside=p=>p!==root&&!p.startsWith(root+sep);
const json=value=>Buffer.from(JSON.stringify(value,null,2)+'\n');
const template='knott/apps/fabric';
async function regular(rel){const p=join(root,rel);if(await realpath(p)!==p||!(await lstat(p)).isFile())throw Error('Unsafe publication source: '+rel);return readFile(p);}
async function reviewed(filename,name){
  if(typeof name!=='string'||name!==name.trim()||!name||name.length>80||/[\x00-\x1f\x7f]/.test(name))throw Error('Supply an application name of 1–80 characters.');
  const p=await realpath(resolve(filename));if(!outside(p)||!(await stat(p)).isFile()||(await stat(p)).size>deviceBackupLimit)throw Error('Choose a definitions export outside the Knott checkout, up to 16 MiB.');
  const bytes=await readFile(p);if(bytes.length>deviceBackupLimit)throw Error('Definitions export is too large.');
  const {snapshot,definitions,plan}=await inspectFabricPublication(bytes.toString('utf8'));
  const reviewToken=hash(json({version,name,source:hash(bytes)}));
  return {snapshot,definitions,summary:{name,core:version,storage:'local-device',strings:Object.keys(snapshot.schemas),pages:plan.routes.map(({id,title,path})=>({id,title,path})),navigation:plan.navigation,records:Object.values(snapshot.records).reduce((n,rows)=>n+rows.length,0),selected:Object.entries(snapshot.records).flatMap(([string,rows])=>rows.map(({id})=>({string,id}))),reviewToken}};
}
export async function reviewFabric(filename,name){return (await reviewed(filename,name)).summary;}
export async function publishFabric(filename,name,destination,reviewToken){
  const {snapshot,definitions,summary}=await reviewed(filename,name);
  if(summary.reviewToken!==reviewToken)throw Error('Review token differs. Review these definitions and the application name again.');
  if(!destination)throw Error('Choose a new application directory.');
  const request=resolve(destination),parent=await realpath(dirname(request)),dest=join(parent,basename(request));
  if(!outside(dest))throw Error('Choose a new directory outside the Knott checkout.');
  const files=new Map(),add=async(p,source=p)=>files.set(p,await regular(source));
  // Only reviewed runtime code/assets: never copy repository YAML, data, drafts,
  // tests, other application starters, theme layouts or arbitrary site content.
  async function walk(dir){for(const entry of await readdir(join(root,dir),{withFileTypes:true})){
    const p=dir+'/'+entry.name;if(entry.name.startsWith('.'))continue;
    if(entry.isDirectory())await walk(p);
    else if(entry.isFile()&&/\.(?:js|mjs|css|svg|png|ico|woff2?)$/.test(entry.name))await add(p);
  }}
  for(const dir of ['knott/core','knott/vendor','knott/workbench','knott/brand','fabric/weaves'])await walk(dir);
  for(const p of ['fabric/style.css','fabric/app.js','fabric/bindings.js','fabric/regions.js','knott/project.js','knott/dev.mjs','knott/version.json','LICENSE','THIRD_PARTY_NOTICES.md'])await add(p);
  files.set('knott/index.html',Buffer.from((await regular('knott/index.html')).toString('utf8').replace('<html lang="en">','<html lang="en" data-knott-application="true">')));
  for(const name of ['index.html','app.js','project.js','sw.js'])await add(template+'/'+name);
  for(const n of [192,512])await add(`${template}/icon-${n}.png`,`knott/tests/device-offline/icon-${n}.png`);
  const identity={name,projectKey:'knott-fabric-'+randomUUID()};
  files.set(template+'/identity.js',Buffer.from('export const identity=Object.freeze('+JSON.stringify(identity)+');\n'));
  files.set(template+'/seed.json',json({format:'knott-device-backup',version:1,snapshot:{...snapshot,projectKey:identity.projectKey},definitions}));
  files.set(template+'/manifest.webmanifest',json({id:'./',name,short_name:name,start_url:'./',scope:'./',display:'standalone',background_color:'#ffffff',theme_color:'#ffffff',icons:[192,512].map(n=>({src:`icon-${n}.png`,sizes:`${n}x${n}`,type:'image/png'}))}));
  // Reuse the tested neutral shell dependency closure. Replace the fixture
  // provider with the published provider and identity; seed JSON is NEVER cached.
  const assets=[...fixtureAssets.filter(p=>!p.startsWith('../device-authoring-fixture.js')&&!p.startsWith('../device-offline/')),'icon-192.png','icon-512.png','project.js','identity.js','../../core/fabric-publication.js?v=1.6.0-alpha.4.3'].sort();
  files.set(template+'/shell-assets.js',Buffer.from(`export const version=${JSON.stringify(version+'-'+identity.projectKey.slice(-12))};\nexport const assets=Object.freeze(${JSON.stringify(assets,null,2)});\n`));
  for(const ref of assets){const path=ref==='./'?template+'/index.html':posix.normalize(template+'/'+ref.split('?')[0]);if(!files.has(path))throw Error('Missing publication shell asset: '+path);}
  files.set('index.html',Buffer.from('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Knott application</title></head><body><main><a href="knott/apps/fabric/">Open application</a> · <a href="knott/?context=application">Open Knott</a></main></body></html>\n'));
  files.set('package.json',json({name:'knott-local-fabric',private:true,type:'module',engines:{node:'>=24'},scripts:{dev:'node knott/dev.mjs'}}));
  files.set('README.md',Buffer.from(`# Local application Fabric\n\nDevelopment checkpoint ${version}. Run \`npm run dev -- --port 8801\` on this computer only. Open http://localhost:8801/knott/apps/fabric/ and use Open Knott for authoring. Choose a unique unused port and retain that exact origin and directory. This package contains ${summary.records} explicitly selected seed Knot(s), including their complete values. Unselected records and provenance are excluded. First launch needs the local server. The seed is served on loopback, not encrypted or cached. Records and later definition changes stay in this browser. Back up using Settings → Storage. Do not serve this package remotely, reverse proxy it, commit private definitions/backups or use real sensitive information. Local loopback is not remote authentication. No connected storage or in-place update is supported.\n`));
  const manifest={format:1,starter:'fabric',core:version,version,files:[...files].sort(([a],[b])=>a.localeCompare(b)).map(([path,b])=>({path,sha256:hash(b)}))};
  files.set('starter-manifest.json',json(manifest));
  await mkdir(dest,{mode:0o700});try{for(const [p,b] of files){const target=join(dest,p);await mkdir(dirname(target),{recursive:true});await writeFile(target,b,{flag:'wx',mode:0o600});}}catch(e){await rm(dest,{recursive:true,force:true});throw e;}
  return {manifest,projectKey:identity.projectKey,records:summary.records};
}
