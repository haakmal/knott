// Coordinate saved-definition changes with application record writes in the
// same origin. This is not authentication or a substitute for the IDB CAS.
export function withDeviceDefinitionLock(projectKey,task,{locks=globalThis.navigator?.locks,required=false}={}){
  if(typeof projectKey!=='string'||!projectKey)throw new Error('An explicit project identity is required.');
  if(typeof locks?.request!=='function'){
    if(required)throw new Error('Application recording requires browser Web Locks support. Use Workbench to record.');
    return task();
  }
  return locks.request(`knott:device:definitions:${projectKey}`,{mode:'exclusive'},task);
}
