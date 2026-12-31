import {identity} from './identity.js';
import {openPublishedFabricProject} from '../../core/fabric-publication.js?v=1.6.0-alpha.4.3';
export async function openProject(){
  if(!['localhost','127.0.0.1','[::1]'].includes(location.hostname))throw Error('Local Fabric is available only on loopback.');
  return openPublishedFabricProject({projectKey:identity.projectKey,loadSeed:async()=>{const response=await fetch(new URL('./seed.json',import.meta.url),{cache:'no-store',credentials:'omit',redirect:'error'});if(!response.ok)throw Error('Application seed is unavailable. Connect to the local server for first use.');return response.text();}});
}
