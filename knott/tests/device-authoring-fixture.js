import {openDeviceProject} from '../core/device-project.js?v=1.5.0-alpha.4';
import {deviceProjectContext} from '../core/project-context.js?v=1.6.0-alpha.4.2';
import {readLocalDeviceStructure} from '../core/device-structure.js?v=1.6.0-alpha.4';
// A fixed, fictional, loopback-only acceptance project. Never import repository
// records, accept a URL-supplied key, or reuse a live application database.
export const projectKey='knott-1.6-alpha2-workbench-fixture';
const config={strings:{observations:{label:'Observations',schema:'data/schemas/observations.yaml',data:'data/strings/observations.yaml'},categories:{label:'Categories',schema:'data/schemas/categories.yaml',data:'data/strings/categories.yaml'}}};
const schemas={observations:{presentation:{primary:'title',columns:['date','value','category']},fields:[{name:'title',label:'Title',type:'text',required:true},{name:'date',label:'Date',type:'date',required:true},{name:'value',label:'Value',type:'number',required:true},{name:'category',label:'Category',type:'reference',string:'categories',required:true},{name:'notes',label:'Notes',type:'textarea'}]},categories:{presentation:{primary:'name'},fields:[{name:'name',label:'Name',type:'text',required:true}]}};
const records={observations:[{id:'sample-a',title:'Fictional sample',date:'2026-12-31',value:10,category:'sample-category',notes:''}],categories:[{id:'sample-category',name:'Sample category'}]};
export async function openAuthoringFixture({indexedDB=globalThis.indexedDB,locks}={}){
  const stored=await readLocalDeviceStructure({projectKey,indexedDB});
  const project=await openDeviceProject({scope:{querySelectorAll:()=>[]},projectKey,config:stored?.config??config,schemas:stored?.schemas??schemas,records:stored?{}:records,indexedDB});
  try{return await deviceProjectContext({project,projectKey,localStructure:true,localDefinitions:true,indexedDB,locks});}catch(error){project.close();throw error;}
}
