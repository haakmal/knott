import {el, button} from './dom.js';
import {parse,stringify} from '../core/yaml.js';
import {authoredPages,pageLayouts} from '../core/pages.js';
import {slugify} from '../core/routes.js';

// A small first checkpoint of Fabric: route/source editing, not a layout builder.
export function mountFabricPages({host,knott,notify,onDirty=()=>{}}) {
  let source,config,pages=[],selected=null,form=null,dirty=false,busy=false,loaded=false;
  const clone=v=>structuredClone(v);
  const sidebar=el('aside',null,'fabric-page-list'), detail=el('section',null,'fabric-page-detail');
  host.replaceChildren(sidebar,detail);
  function mark(value){dirty=value;onDirty();}
  function canLeave(){return !busy&&(!dirty||confirm('Discard the unsaved Page changes?'));}
  function open(id){selected=id;form=id?clone(pages.find(p=>p.id===id)):null;mark(false);render();}
  async function refresh(){
    if(dirty||busy)return;
    source=await knott.readFile('knott.yaml');config=parse(source);pages=authoredPages(config);loaded=true;
    open(pages.some(p=>p.id===selected)?selected:pages[0]?.id||null);
  }
  function add(){if(!canLeave())return;let id='page',n=2;while(pages.some(p=>p.id===id))id=`page-${n++}`;
    const name=Object.keys(config.strings)[0];if(!name){notify('Create a String in Workbench first.','error');return;}
    selected=null;form={id,title:'',path:'',type:'collection',source:{string:name},layout:'list'};mark(true);render();
  }
  function field(label,control){const row=el('label',null,'fabric-field');row.append(el('span',label),control);detail.append(row);return control;}
  function text(label,key,placeholder=''){const input=el('input');input.type='text';input.name=`page-${key}`;input.value=form[key]||'';input.placeholder=placeholder;input.addEventListener('input',()=>{form[key]=input.value;mark(true);});return field(label,input);}
  function select(label,items,value,change){const input=el('select');input.name=`page-${label.toLowerCase().replaceAll(' ','-')}`;for(const [key,title] of items){const option=el('option',title);option.value=key;input.append(option);}input.value=value||'';input.addEventListener('change',()=>{change(input.value);mark(true);render();});return field(label,input);}
  async function persist(remove=false){
    if(busy||!form||(!dirty&&!remove))return;
    if(remove&&!confirm('Remove this Page? Its source data will be retained.'))return;
    busy=true;detail.inert=true;sidebar.inert=true;try{
      const next=clone(config),list=clone(pages);let savedId=selected;
      if(remove){if(selected)list.splice(list.findIndex(p=>p.id===selected),1);}
      else {
        const item=clone(form);item.title=item.title.trim();item.path=item.path.trim().replace(/^\/+|\/+$/g,'');
        if(!selected){let id=slugify(item.title)||item.id;if(!/^[a-z]/.test(id))id=`page-${id}`;let n=2,base=id;while(list.some(p=>p.id===id))id=`${base}-${n++}`;item.id=id;list.push(item);}else list[list.findIndex(p=>p.id===selected)]=item;
        savedId=item.id;
      }
      next.fabric={...next.fabric,pages:list};
      await knott.stageConfiguration('knott.yaml',stringify(next),source);
      mark(false);source=await knott.readFile('knott.yaml');config=parse(source);pages=authoredPages(config);
      open(remove?pages[0]?.id||null:savedId);notify(remove?'Page removal staged.':'Page staged. Publish to build its URL.');
    }catch(error){notify(error.message,'error');}finally{busy=false;detail.inert=false;sidebar.inert=false;}
  }
  let draw=0;
  function render(){
    const ticket=++draw;sidebar.replaceChildren();detail.replaceChildren();
    const heading=el('div',null,'fabric-pane-heading');heading.append(el('h2','Pages'),button('New Page',add,'','plus'));sidebar.append(heading);
    for(const p of pages){const item=button(p.title,()=>{if(canLeave())open(p.id);},'fabric-page-row');item.append(el('span',`/${p.path}/`,'muted'));item.setAttribute('aria-pressed',String(selected===p.id));sidebar.append(item);}
    if(!pages.length)sidebar.append(el('p','No authored Pages.','hint'));
    detail.append(el('h2',form?(selected?'Edit Page':'New Page'):'Fabric'));
    if(!form){detail.append(el('p','Create a Page from an existing String or Knot. Existing generated pages remain unchanged.','hint'));return;}
    text('Page title','title');text('URL path','path','about');
    detail.append(el('p','Use a unique path, such as about or collection/history.','hint'));
    select('Page type',[['collection','Collection'],['content','Content']],form.type,v=>{form.type=v;delete form.source.knot;});
    select('Source String',Object.entries(config.strings).map(([k,d])=>[k,d.label||k]),form.source.string,v=>{form.source.string=v;delete form.source.knot;});
    if(form.type==='collection')select('Layout',pageLayouts.map(v=>[v,v[0].toUpperCase()+v.slice(1)]),form.layout||'list',v=>form.layout=v);
    else {
      const input=el('select');input.name='page-knot';input.disabled=true;field('Source Knot',input);
      const string=form.source.string;
      Promise.all([knott.get(string),knott.schema(string)]).then(([records,schema])=>{
        if(ticket!==draw)return;
        const primary=schema.presentation?.primary||'id';
        for(const [id,label] of [['','Choose a Knot'],...records.map(r=>[r.id,String(r[primary]||r.id)])]){const o=el('option',label);o.value=id;input.append(o);}
        input.value=form.source.knot||'';input.disabled=false;
        input.addEventListener('change',()=>{form.source.knot=input.value;mark(true);});
      }).catch(error=>notify(error.message,'error'));
    }
    detail.append(el('p','Pages currently use a neutral layout. Navigation and theme layouts will be added in subsequent checkpoints.','hint'));
    const actions=el('div',null,'fabric-page-actions');actions.append(button('Save Page',()=>persist(),'primary'),button('Discard',()=>{mark(false);void refresh().catch(e=>notify(e.message,'error'));}));
    if(selected)actions.append(button('Remove Page',()=>persist(true),'destructive'));
    detail.append(actions);
  }
  return {refresh,save:()=>persist(),isDirty:()=>dirty,focus:()=>host.focus(),get loaded(){return loaded;}};
}
