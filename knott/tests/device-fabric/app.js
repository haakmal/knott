import {openAuthoringFixture} from '../device-authoring-fixture.js?v=1.6.0-alpha.4.2';
import {openLocalApplicationFabric,mountApplicationPage} from '../../core/local-application-fabric.js?v=1.6.0-alpha.4.2';
import {offlineShellPlan} from '../../core/offline-shell.js?v=1.4.0';
import {version,assets} from './shell-assets.js';
const $=id=>document.getElementById(id),status=$('status'),content=$('content'),navigation=$('navigation'),offline=$('offline');
const scope=new URL('./',location.href).href,workerURL=new URL('sw.js',scope).href;
let app,context,dispose,active,busy=false,dirty=false;
const message=e=>e?.message||String(e);
function buttons(){for(const button of navigation.querySelectorAll('button')){button.disabled=busy||!button.dataset.page;button.removeAttribute('aria-current');if(button.dataset.page&&button.dataset.page===active)button.setAttribute('aria-current','page');}}
async function show(id,{initial=false}={}){
  if(busy||app.pending||(!initial&&id===active))return;
  if(dirty&&!confirm('Leave this Page? Unfinished entries may be discarded. An already confirmed recording may still finish.'))return;
  busy=true;content.inert=true;buttons();
  try{
    await app.assertCurrent();
    const page=app.plan.routes.find(p=>p.id===id);if(!page)throw Error('Choose a saved Page.');
    // Check before disposing the active form; a stale definition preserves it.
    if(page.unavailable)throw Error(page.unavailable);
    dispose?.();dispose=null;active=null;dirty=false;
    dispose=await mountApplicationPage(content,{application:app,pageId:id,basePath:new URL('../../../',location.href).pathname});
    active=id;$('page-title').textContent=page.title;
    history.replaceState(null,'',`#${id}`);
    status.textContent=app.writable?'Saved Pages · Device records.':'Web Locks unavailable. Recording is disabled; use Workbench.';
    if(!initial)$('page-title').focus();
  }catch(e){status.textContent=message(e);}finally{busy=false;content.inert=false;buttons();}
}
// The shared Input runtime does not expose per-form dirty state yet. Guard
// navigation conservatively after any interaction, even after a successful save.
for(const event of ['input','change'])content.addEventListener(event,()=>{dirty=true;});
content.addEventListener('click',event=>{if(event.target.closest?.('button'))dirty=true;});
window.addEventListener('beforeunload',event=>{if(dirty||app?.pending){event.preventDefault();event.returnValue='';}});
try{
  if(!['localhost','127.0.0.1','[::1]'].includes(location.hostname))throw Error('This fictional application is available only on loopback.');
  context=await openAuthoringFixture();app=await openLocalApplicationFabric(context);
  for(const item of app.plan.navigation){const button=document.createElement('button');button.type='button';button.className='quiet-button';button.textContent=item.label;if(item.id)button.dataset.page=item.id;else button.title='This navigation destination is not supported in the neutral test.';button.addEventListener('click',()=>show(item.id));navigation.append(button);navigation.append(document.createTextNode(' '));}
  buttons();
  const selected=location.hash.slice(1);
  if(app.plan.initial)await show(app.plan.routes.some(p=>p.id===selected)?selected:app.plan.initial,{initial:true});
  else status.textContent='No saved Pages. Open Knott, compose a Page in Fabric and reload here.';
  const plan=offlineShellPlan({scope,version,assets});
  async function offlineStatus(){
    if(!navigator.serviceWorker||!globalThis.caches){offline.textContent='Offline access unavailable.';return;}
    const reg=await navigator.serviceWorker.getRegistration(scope);
    if(reg?.scope===scope&&(reg.waiting||reg.installing)){offline.textContent=reg.waiting?'Shell update waiting. Close all copies and reopen.':'Offline shell installing.';return;}
    if(reg?.scope!==scope||reg.active?.scriptURL!==workerURL||navigator.serviceWorker.controller?.scriptURL!==workerURL){offline.textContent='Offline shell not controlling this page. Reopen after preparation.';return;}
    if(!(await caches.keys()).includes(plan.cacheName)){offline.textContent='Offline shell missing.';return;}
    const cache=await caches.open(plan.cacheName);for(const url of plan.urls)if(!await cache.match(url)){offline.textContent='Offline shell incomplete.';return;}
    offline.textContent='Offline shell ready. Install if your browser offers it.';
  }
  $('prepare').disabled=false;$('uninstall').disabled=false;
  $('prepare').addEventListener('click',async()=>{
    $('prepare').disabled=true;$('uninstall').disabled=true;offline.textContent='Preparing offline shell…';
    try{if(!isSecureContext||!navigator.serviceWorker)throw Error('Offline access needs a secure context.');
      const reg=await navigator.serviceWorker.register(workerURL,{scope,type:'module'});if(reg.scope!==scope)throw Error('Unexpected service worker scope.');
      const installing=reg.installing;if(installing)await new Promise((resolve,reject)=>{const check=()=>{if(installing.state==='redundant'){installing.removeEventListener('statechange',check);reject(Error('Offline shell installation failed.'));}else if(['installed','activated'].includes(installing.state)){installing.removeEventListener('statechange',check);resolve();}};installing.addEventListener('statechange',check);check();});
      await offlineStatus();
    }catch(e){offline.textContent=message(e);}finally{$('prepare').disabled=false;$('uninstall').disabled=false;}
  });
  $('uninstall').addEventListener('click',async()=>{try{const reg=await navigator.serviceWorker?.getRegistration(scope);if(reg?.scope===scope&&[reg.active,reg.waiting,reg.installing].filter(Boolean).every(w=>w.scriptURL===workerURL))await reg.unregister();for(const key of await caches.keys())if(key.startsWith(plan.prefix))await caches.delete(key);offline.textContent='Offline shell removed. Close this page. Records are unchanged.';}catch(e){offline.textContent=message(e);}});
  navigator.serviceWorker?.addEventListener('controllerchange',()=>offlineStatus().catch(e=>offline.textContent=message(e)));
  offlineStatus().catch(e=>offline.textContent=message(e));
}catch(e){context?.close();status.textContent=message(e);}
