// Deliberately separate from the alpha.2 Workbench, Vitals and 1.5 demo.
export const projectKey='knott-1.6-alpha31-connected-fixture';
export const config={strings:{samples:{label:'Samples',schema:'data/schemas/samples.yaml',data:'data/strings/samples.yaml'}}};
export const schemas={samples:{fields:[{name:'value',label:'Value',type:'number',required:true}]}};
export const seed={format:1,projectKey,revision:0,config,schemas,records:{samples:[]},provenance:[]};
export function extendedDefinitions(){const next=structuredClone({config,schemas});next.config.strings.additional={label:'Additional observations',schema:'data/schemas/additional.yaml',data:'data/strings/additional.yaml'};next.schemas.additional={fields:[{name:'value',label:'Value',type:'number',required:true}]};next.schemas.samples.fields.push({name:'context',label:'Context',type:'text'});return next;}
