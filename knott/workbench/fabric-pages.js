import {el, button, display} from './dom.js';
import {parse,stringify} from '../core/yaml.js';
import {authoredPages,pageLayouts,pageTypes,pageRegions,hasPageSource,pageCatalogues} from '../core/pages.js?v=1.1.0-alpha.2';
import {slugify} from '../core/routes.js';
import {loadThemeContract} from '../core/theme-contract.js?v=1.1.0-alpha.2';

// Author Pages through declared layouts and ordered components, not arbitrary HTML.
export function mountFabricPages({host,knott,notify,onDirty=()=>{}}) {
  let source,config,pages=[],selected=null,form=null,dirty=false,busy=false,loaded=false,preview=false,contract=null,catalogues={weaves:[],chains:[]};
  const clone=v=>structuredClone(v);
  const sidebar=el('aside',null,'fabric-page-list'), detail=el('section',null,'fabric-page-detail');
  host.replaceChildren(sidebar,detail);
  function mark(value){dirty=value;onDirty();}
  function canLeave(){return !busy&&(!dirty||confirm('Discard the unsaved Page changes?'));}
  function open(id){preview=false;selected=id;form=id?clone(pages.find(p=>p.id===id)):null;mark(false);render();}
  async function refresh(){
    if(busy)return;
    if(dirty){catalogues=await pageCatalogues(config,(path,options)=>knott.readFile(path,{...options,fresh:true}));render();return;}
    source=await knott.readFile('knott.yaml');config=parse(source);pages=authoredPages(config);
    [contract,catalogues]=await Promise.all([loadThemeContract(knott,config.fabric?.theme||'index',{fresh:true}),pageCatalogues(config,(path,options)=>knott.readFile(path,{...options,fresh:true}))]);loaded=true;
    open(pages.some(p=>p.id===selected)?selected:pages[0]?.id||null);
  }
  function add(){if(!canLeave())return;let id='page',n=2;while(pages.some(p=>p.id===id))id=`page-${n++}`;
    const name=Object.keys(config.strings)[0];if(!name){notify('Create a String in Workbench first.','error');return;}
    preview=false;selected=null;form={id,title:'',path:'',type:'collection',source:{string:name},layout:'list'};mark(true);render();
  }
  function field(label,control){const row=el('label',null,'fabric-field');row.append(el('span',label),control);detail.append(row);return control;}
  function text(label,key,placeholder=''){const input=el('input');input.type='text';input.name=`page-${key}`;input.value=form[key]||'';input.placeholder=placeholder;input.addEventListener('input',()=>{form[key]=input.value;mark(true);});return field(label,input);}
  function select(label,items,value,change){const input=el('select');input.name=`page-${label.toLowerCase().replaceAll(' ','-')}`;for(const [key,title] of items){const option=el('option',title);option.value=key;input.append(option);}input.value=value||'';input.addEventListener('change',()=>{if(change(input.value)!==false)mark(true);render();});return field(label,input);}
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
  const titleCase=v=>v[0].toUpperCase()+v.slice(1);
  const kindLabel=c=>c.kind==='weave'?'Weave':'Chain';
  const componentName=c=>catalogues[c.kind==='weave'?'weaves':'chains'].find(item=>item.id===c.id)?.name||c.id;
  const theme=()=>config.fabric?.theme||'index';
  function placements(region){return (form.components||[]).filter(c=>c.region===region);}
  function editComponents(region){
    const section=el('section',null,'fabric-component-group');
    section.append(el('h3',region==='before'?'Before content':region==='after'?'After content':'Main content'));
    const items=placements(region);
    for(const [i,c] of items.entries()){
      const row=el('div',null,'fabric-component-row');
      row.append(el('span',`${componentName(c)} · ${kindLabel(c)}`));
      function move(delta){if(i+delta<0||i+delta>=items.length)return;const a=form.components.indexOf(c),b=form.components.indexOf(items[i+delta]);[form.components[a],form.components[b]]=[form.components[b],form.components[a]];mark(true);render();}
      const action=(label,fn,glyph)=>{const b=button('',fn,'icon-button',glyph);b.title=label;b.setAttribute('aria-label',label);return b;};
      const up=action('Move component up',()=>move(-1),'arrow-up'),down=action('Move component down',()=>move(1),'arrow-down');up.disabled=i===0;down.disabled=i===items.length-1;
      row.append(up,down,action('Remove component',()=>{form.components=form.components.filter(item=>item!==c);mark(true);render();},'trash'));
      section.append(row);
    }
    if(form.type==='interaction'&&items.length){detail.append(section);return;}
    const choices=[];
    for(const kind of ['weave','chain'])for(const item of catalogues[kind==='weave'?'weaves':'chains'])if(!(form.components||[]).some(c=>c.kind===kind&&c.id===item.id))choices.push({kind,id:item.id,name:item.name||item.id});
    const row=el('div',null,'fabric-component-row'), picker=el('select');picker.name=`page-add-${region}`;picker.setAttribute('aria-label',`Add ${region} component`);
    for(const [value,label] of [['','Choose component…'],...choices.map((c,i)=>[String(i),`${c.name} · ${kindLabel(c)}`])]){const o=el('option',label);o.value=value;picker.append(o);}picker.value='';picker.disabled=!choices.length;
    const add=button('Add',()=>{if(picker.value==='')return;const c=choices[Number(picker.value)];if(!c)return;(form.components??=[]).push({kind:c.kind,id:c.id,region});mark(true);render();},'','plus');add.disabled=true;picker.addEventListener('change',()=>{add.disabled=picker.value==='';});row.append(picker,add);section.append(row);detail.append(section);
  }
  async function renderPreview(ticket){
    detail.append(el('p','Content and placement preview. Theme styling and live interactions are available after publication.','hint'));
    const panel=el('section',null,'fabric-page-preview');panel.append(el('h2',form.title||'Untitled Page'),el('p',`/${form.path||'page'}/`,'muted'));
    const layout=contract?.layouts?.page?.find(l=>l.id===form.themeLayout?.id&&form.themeLayout?.theme===theme());
    if(layout)panel.append(el('p',`Layout: ${layout.label}`,'muted'));
    const region=(name)=>{for(const c of placements(name)){const box=el('div',null,'fabric-preview-component');box.append(el('strong',componentName(c)),el('span',kindLabel(c),'muted'));panel.append(box);}};
    region('before');const body=el('div',null,'fabric-preview-content');panel.append(body);region('main');region('after');detail.append(panel);
    if(!hasPageSource(form))return;
    try{
      const [records,schema]=await Promise.all([knott.get(form.source.string),knott.schema(form.source.string)]);
      const primary=schema.presentation?.primary||schema.fields.find(f=>f.type!=='relation')?.name||'id';
      const keys=[...new Set([primary,...(schema.presentation?.secondary||[])])];
      const model={records,schema,columns:keys.map(key=>({label:schema.fields.find(f=>f.name===key)?.label||key})),rows:records.map(r=>keys.map((key,i)=>display(r[key]??(i===0?r.id:null))))};
      if(ticket!==draw)return;
      if(form.type==='content'){
        const record=model.records.find(r=>r.id===form.source.knot);
        if(!record){body.append(el('p','Choose a source Knot.','hint'));return;}
        for(const f of model.schema.fields)if(Object.hasOwn(record,f.name)){const row=el('div',null,'fabric-preview-field');row.append(el('strong',f.label||f.name),el('p',display(record[f.name])));body.append(row);}
      }else{
        if(!model.rows.length){body.append(el('p','No records.','hint'));return;}
        const table=el(form.layout==='table'?'table':form.layout==='editorial'?'ol':'ul');
        if(form.layout==='table'){const head=el('thead'),tr=el('tr');for(const col of model.columns)tr.append(el('th',col.label));head.append(tr);table.append(head);const tbody=el('tbody');for(const r of model.rows.slice(0,20)){const tr=el('tr');for(const v of r)tr.append(el('td',v));tbody.append(tr);}table.append(tbody);}
        else for(const r of model.rows.slice(0,20))table.append(el('li',form.layout==='editorial'?r.join(' · '):r[0]));
        body.append(table);if(model.rows.length>20)body.append(el('p',`Showing 20 of ${model.rows.length} records.`,'hint'));
      }
    }catch(error){if(ticket===draw)body.append(el('p',error.message,'hint'));}
  }
  let draw=0;
  function render(){
    const ticket=++draw;sidebar.replaceChildren();detail.replaceChildren();
    const heading=el('div',null,'fabric-pane-heading');heading.append(el('h2','Pages'),button('New Page',add,'','plus'));sidebar.append(heading);
    for(const p of pages){const item=button(p.title,()=>{if(canLeave())open(p.id);},'fabric-page-row');item.append(el('span',`/${p.path}/`,'muted'));item.setAttribute('aria-pressed',String(selected===p.id));sidebar.append(item);}
    if(!pages.length)sidebar.append(el('p','No authored Pages.','hint'));
    const header=el('div',null,'fabric-pane-heading');header.append(el('h2',form?(selected?'Edit Page':'New Page'):'Fabric'));
    if(form){const toggle=el('div',null,'ui-view-switch');for(const [label,value] of [['Edit',false],['Preview',true]]){const b=button(label,()=>{preview=value;render();});b.setAttribute('aria-pressed',String(preview===value));toggle.append(b);}header.append(toggle);}detail.append(header);
    if(!form){detail.append(el('p','Create a Page from existing content or interactions.','hint'));return;}
    if(preview){void renderPreview(ticket);return;}
    text('Page title','title');text('URL path','path','about');
    detail.append(el('p','Use a unique path, such as about or collection/history.','hint'));
    select('Page type',pageTypes.map(v=>[v,titleCase(v)]),form.type,v=>{
      if(v===form.type)return false;
      const source=hasPageSource(form),nextSource=['collection','content'].includes(v);
      const placements=form.components||[];
      if(placements.length&&((source!==nextSource)||v==='interaction')&&!confirm('Changing Page type clears component placements. Continue?'))return false;
      if((source!==nextSource)||v==='interaction')form.components=[];
      form.type=v;delete form.themeLayout;
      if(nextSource){form.source={string:form.source.string||Object.keys(config.strings)[0]};}else form.source={};
    });
    if(hasPageSource(form)){
      select('Source String',Object.entries(config.strings).map(([k,d])=>[k,d.label||k]),form.source.string,v=>{form.source.string=v;delete form.source.knot;});
      if(form.type==='collection')select('Layout',pageLayouts.map(v=>[v,titleCase(v)]),form.layout||'list',v=>form.layout=v);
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
    }
    const layouts=contract?.layouts?.page?.filter(l=>l.types.includes(form.type))||[];
    const assigned=form.themeLayout?.theme===theme()?form.themeLayout.id:'';
    select('Theme layout',[['','Neutral'],...layouts.map(l=>[l.id,l.label]),...(assigned&&!layouts.some(l=>l.id===assigned)?[[assigned,`${assigned} (unavailable)`]]:[])],assigned,v=>{if(v)form.themeLayout={theme:theme(),id:v};else delete form.themeLayout;});
    if(!layouts.length)detail.append(el('p','This theme has no declared Page layouts. Neutral layout is available.','hint'));
    detail.append(el('h2','Components'));
    for(const region of (form.type==='interaction'?['main']:hasPageSource(form)?['before','after']:pageRegions))editComponents(region);
    const actions=el('div',null,'fabric-page-actions');actions.append(button('Save Page',()=>persist(),'primary'),button('Discard',()=>{mark(false);void refresh().catch(e=>notify(e.message,'error'));}));
    if(selected)actions.append(button('Remove Page',()=>persist(true),'destructive'));
    detail.append(actions);
  }
  return {refresh,save:()=>persist(),isDirty:()=>dirty,focus:()=>host.focus(),get loaded(){return loaded;}};
}
