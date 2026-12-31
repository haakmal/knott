// Minimal asynchronous transactional model for adapter unit tests, NOT an
// IndexedDB polyfill or a browser conformance test. All transactions serialize.
export function indexedDBModel(){
  const databases=new Map();let failNextWrite=false,commits=0;
  const later=fn=>setTimeout(fn,0),clone=value=>structuredClone(value);
  return {get commits(){return commits;},failWrite(){failNextWrite=true;},
    open(name){const req={};later(()=>{
      let data=databases.get(name),fresh=!data;
      if(fresh){data={values:new Map(),queue:Promise.resolve()};databases.set(name,data);}
      let closed=false;
      const db={createObjectStore(){},close(){closed=true;},transaction(_store,mode){
        if(closed)throw new Error('Connection closed');
        let release;const prior=data.queue;data.queue=new Promise(r=>{release=r;});
        let aborted=false,done=false,pending=0,completion=false;const staged=new Map();
        const tx={error:null,abort(){if(done)throw new Error('Transaction finished');aborted=true;schedule();},objectStore(){return store;}};
        function schedule(){if(completion||pending)return;completion=true;later(()=>{
          completion=false;if(pending||done)return;
          if(mode==='readwrite'&&staged.size&&failNextWrite){failNextWrite=false;aborted=true;tx.error=Object.assign(new Error('Quota exceeded'),{name:'QuotaExceededError'});}
          done=true;if(aborted)tx.onabort?.();else{if(staged.size){for(const [key,value] of staged)data.values.set(key,clone(value));commits++;}tx.oncomplete?.();}release();
        });}
        const value=key=>staged.has(key)?staged.get(key):data.values.get(key);
        const store={get(key){const request={};pending++;prior.then(()=>later(()=>{
          if(!aborted){request.result=clone(value(key));request.onsuccess?.();}pending--;schedule();
        }));return request;},put(v,key){if(mode!=='readwrite')throw new Error('Readonly');staged.set(key,clone(v));return {};},add(v,key){if(value(key)!==undefined)throw new Error('Existing key');return this.put(v,key);}};
        return tx;
      }};req.result=db;if(fresh)req.onupgradeneeded?.();req.onsuccess?.();
    });return req;}
  };
}
