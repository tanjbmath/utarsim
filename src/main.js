import './style.css';
import { makeWorld } from './world.js';
import { campusObjects, expansionSites, modernCampusObjects, options, placement } from './campus.js';
import { campusFrame, compactCampus, framePoint, worldPoint } from './campus-frame.js';
import { elevationSampler, midpoint, project } from './geography.js';
import { act, actionQuotes, advance, build, DAY, dayOf, loadState, metrics, progress, saveState, visualStage } from './simulation.js';
import { roles } from './people.js';
import { buildingForm, roofProfile } from './architecture.js';

const get=id=>document.getElementById(id);
const canvas=get('scene'), content=get('content'), dialog=get('dialog'), hint=get('placement-hint'), panel=get('panel');
const number=n=>new Intl.NumberFormat('en-MY').format(n);
const cash=n=>(n<0?'−':'')+'RM '+number(Math.abs(n));
const compact=n=>Math.abs(n)>=1000000?'RM '+(n/1000000).toFixed(2)+'m':'RM '+Math.round(n/1000)+'k';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const pair=(title,value)=>'<div class="pair"><span>'+title+'</span><b>'+value+'</b></div>';
const types={teaching:'Academic',housing:'Accommodation',services:'Student services',administration:'Administration',
  hall:'Auditorium',gate:'Access',medical:'Medical',workshop:'Workshop',sport:'Recreation'};
const statuses={operational:'Operational',site:'Site preparation',foundation:'Foundations',frame:'Structure & scaffolding',
  finishing:'Finishing works',renovation:'Renovation','upgrade-prep':'Upgrade · Scaffolding',
  'upgrade-frame':'Upgrade · New level framing','upgrade-fitout':'Upgrade · Exterior fit-out',
  demolition:'Site clearance',demolished:'Cleared'};
const westlake=project(101.13582,4.32945), region=project(101.1458,4.336);
const source=p=>fetch(import.meta.env.BASE_URL+'data/'+p).then(r=>{
  if(!r.ok) throw new Error('Could not load '+p);
  return r.json();
});
const legacy=new URLSearchParams(location.search).get('campus')==='original';
let map, state, world, speed=1, tab=null, selected=null, person=null, tool=null;
let filter='all', search='', showLabels=true, lastNews, toastTimer, dirty=true, placementFrame=0, renderedPanel='';
const tabButtons=[...document.querySelectorAll('[data-tab]')];
const speedButtons=[...document.querySelectorAll('[data-speed]')];
const chosen=()=>state.objects.find(b=>b.id===selected);
function toast(message){
  get('toast').textContent=message;
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>get('toast').textContent='',3200);
}
function flushSave(announce){
  try{saveState(localStorage,state,legacy);if(announce)toast('Campus saved in this browser.');}
  catch{if(announce)toast('Browser storage is unavailable.');}
}
function presets(which){
  if(which==='campus'){world.home();return;}
  const next={westlake:[westlake,2.25],regional:[region,.53]}[which];
  if(next) world.focus(next[0],next[1],true);
}
function openTab(next){
  tab=next;selected=null;person=null;
  tool=null;world.setBuild(false);hint.hidden=true;
  drawPanel();content.scrollTop=0;
  world.highlight(null);
  world.trackWalker(null);
}
function openBuilding(id,zoom){
  selected=id;person=null;tab=null;tool=null;hint.hidden=true;world.setBuild(false);
  world.trackWalker(null);
  const item=chosen();
  if(zoom&&item)world.focus(item.center,item.type==='housing'?4.8:5.5);
  world.highlight(item?.stage==='demolished'?null:item);
  drawPanel();content.scrollTop=0;
}
function openWalker(walker,follow=false){
  person=walker;selected=null;tab=null;
  world.highlight(null);world.trackWalker(walker);
  if(follow)followWalker(walker);
  drawPanel();content.scrollTop=0;
}
function followWalker(walker){
  if(speed>1)setSpeed(1);
  world.startFollowing(walker);
  dirty=true;
}
function reticle(p) {
  const target=p.map(n=>Math.round(n/4)*4);
  const reason=placement(map,world.height,state.objects,tool,target,state.cash);
  world.ghost(tool,target,!reason);
  hint.hidden=false;hint.textContent=reason||'Click to place '+options[tool].name;
  return {p:target,reason};
}
function pick(p,id,agent){
  if(tool){
    const {p:position,reason}=reticle(p);
    if(reason){toast(reason);return;}
    const result=build(state,map,world.height,tool,position);
    if(result.error){toast(result.error);return;}
    initLabels();openBuilding(result.item.id,false);world.sync(state);flushSave(false);dirty=true;return;
  }
  if(agent){openWalker(agent,true);return;}
  if(id)openBuilding(id,false);
  else if(tab||person||selected)openTab(null);
}
function hud(){
  get('treasury').textContent=compact(state.cash);
  const mins=Math.floor(state.minute%DAY), t=[Math.floor(mins/60),mins%60].map(n=>String(n).padStart(2,'0')).join(':');
  get('clock').textContent='Day '+(dayOf(state)+1)+' · '+t;
}
function overview() {
  const m=metrics(state);
  return '<h2>Campus overview</h2><div class="snapshot"><div><strong data-live>'+number(m.students)+'</strong><small>Students</small></div><div><strong data-live>'+m.satisfaction+'%</strong><small>Satisfaction</small></div><div><strong data-live>'+cash(m.net)+'</strong><small>Daily balance</small></div></div>'+
    '<div class="card dark"><div class="card-kicker">Next intake · Day '+(state.nextIntake+1)+'</div>'+
    pair('Expected applicants',number(m.applicants))+pair('Places available',number(m.canAdmit))+
    '<div class="outcome '+(m.canAdmit<m.applicants?'warning':'')+'">'+(m.canAdmit<m.applicants?'Limiting factor · '+m.bottleneck:'Capacity meets expected demand')+'</div></div>'+
    '<details class="card"><summary>Operations and finances</summary>'+
    pair('Teaching seats',number(m.teaching))+pair('Beds occupied',number(m.occupancy)+' / '+number(m.beds))+
    pair('Teaching staff',number(state.faculty))+ '<div class="rule"></div>'+
    pair('Daily revenue',cash(m.income))+pair('Daily expenses',cash(m.cost))+'</details>'+
    '<p class="summary" id="news">'+esc(state.news)+'</p><div class="quick"><button class="primary" data-jump="build">Plan expansion</button><button class="secondary" data-preset="westlake">Visit Westlake</button></div>';
}
function facilityList(){
  const list=state.objects.filter(b=>(filter==='all'||b.type===filter)&&((b.name+' '+b.code).toLowerCase().includes(search.toLowerCase())));
  return list.length?list.map(b=>'<button class="facility" data-building="'+esc(b.id)+'"><span class="code">'+esc(b.code)+'</span><span>'+
    esc(b.name)+'<small>'+types[b.type]+' · '+statuses[visualStage(state,b)]+'</small></span></button>').join(''):'<p class="sub">No places match this filter.</p>';
}
function places(){
  const groups=[['all','All places'],...Object.entries(types)];
  return '<h2>Places</h2><div class="filters"><input id="search" placeholder="Find a building…" aria-label="Find a building" value="'+esc(search)+'"><select id="filter" aria-label="Filter buildings">'+groups.map(([k,v])=>'<option value="'+k+'" '+(k===filter?'selected':'')+'>'+v+'</option>').join('')+'</select></div><div id="facilities">'+facilityList()+'</div>';
}
function buildPanel(){
  return '<h2>Build</h2><p class="sub">Choose a building and place it on a green reserve or cleared site.</p>'+
    Object.entries(options).map(([id,o])=>'<button class="card build-select" aria-pressed="'+(tool===id)+'" data-tool="'+id+'"><strong>'+o.name+'</strong><div class="sub">+'+number(o.capacity)+' '+(id==='housing'?'beds':'teaching seats')+'</div><small>'+cash(o.cost)+' · '+o.days+' days · '+cash(o.upkeep)+'/day</small></button>').join('')+
    '<div class="site-buttons">'+expansionSites(map).map(site=>'<button class="secondary" data-site="'+site.id+'">'+site.name+'</button>').join('')+'</div>'+
    (tool?'<button class="secondary wide" data-cancel>Cancel placement</button>':'');
}
function buildingPanel(b){
  const stage=visualStage(state,b), active=b.stage==='operational';
  const unit=b.type==='housing'?'beds':b.type==='teaching'?'students':'places';
  const form=buildingForm(b);
  return '<div class="eyebrow">'+types[b.type]+'</div><h2>'+esc(b.name)+'</h2>'+
    '<div class="card"><div class="card-kicker">'+statuses[stage]+'</div>'+
    (b.capacity?pair('Usable capacity',active?number(b.capacity)+' '+unit:'0 '+unit):'')+
    pair('Condition',Math.floor(b.condition)+'%')+pair('Level',b.level)+pair('Daily upkeep',active?cash(b.upkeep):'—')+
    (form.addedFloors?pair('Upper levels added',form.addedFloors):'')+
    (b.work?'<div class="progress"><span style="width:'+Math.round(progress(state,b)*100)+'%"></span></div>'+pair('Work progress',Math.round(progress(state,b)*100)+'%'):'')+'</div>'+
    (active&&b.type!=='gate'?'<div class="actions">'+Object.entries(actionQuotes(b)).map(([id,q])=>
      '<button class="secondary '+(id==='demolition'?'danger':'')+'" data-action="'+id+'">'+q.label+'<small>'+cash(q.price)+(q.days?' · '+q.days+' d':'')+'</small></button>').join('')+'</div>':'')+
    '<div class="quick"><button data-center>Centre on map</button><button data-street>Street view</button></div>';
}
function peoplePanel(){
  const walkers=world.walkers();
  const groups=Map.groupBy(walkers,walker=>walker.role);
  const legend=Object.entries(roles).map(([role,{label,color}])=>
    pair('<i class="role-dot" style="--dot:#'+color.toString(16)+'"></i>'+label,String(groups.get(role)?.length??0))
  ).join('');
  return '<h2>Campus life</h2><p class="sub">Select a walking person to follow their trip.</p>'+
    '<div class="card dark"><div class="card-kicker">People outdoors</div>'+legend+
    '<p class="outcome" data-live>'+(!speed?'Clock paused':walkers.length?'Campus clock running':'Quiet hours')+'</p></div>'+
    '<button class="primary wide" data-find-walker '+(!walkers.length?'disabled':'')+'>Find a walker</button>'+
    '<button class="secondary wide" data-play-walkers data-live>'+(!speed?'Play at 1×':'Pause movement')+'</button>';
}
function pedestrian(){
  const live=world.walkers().find(w=>w.id===person.id);
  if(live)person=live;
  const role=roles[person.role];
  const following=world.followingWalker()===person.id;
  return '<div class="eyebrow"><i class="role-dot" style="--dot:#'+role.color.toString(16)+'"></i>'+role.label+'</div>'+
    '<h2 data-live>'+esc(live?person.activity:'Trip ended')+'</h2>'+
    '<div class="card">'+pair('From',esc(person.from.name))+pair('Destination',esc(person.to.name))+pair('Travel mode','Walking')+
    pair('Time remaining',live?person.minutes+' min':'—')+
    '<div class="progress"><span style="width:'+Math.round((live?.progress??1)*100)+'%"></span></div></div>'+
    '<button class="primary wide" data-follow-walker data-live aria-pressed="'+following+'" '+(!live?'disabled':'')+'>'+
    (following?'Stop following':'Follow walker')+'</button>'+
    '<button class="secondary wide" data-play-walkers data-live>'+(!speed?'Play at 1×':'Pause movement')+'</button>';
}
function settings(){
  let hasLegacy=false;
  try{hasLegacy=Boolean(localStorage.getItem('utarsim-v1'));}catch{/* Storage is optional. */}
  return '<h2>Settings</h2><div class="quick"><button id="toggle-labels" aria-pressed="'+showLabels+'">Place labels</button><button id="save" class="primary">Save campus</button></div>'+
    '<p class="sub">Drag to pan, right-drag to rotate, and scroll or pinch to zoom. Press Space to pause or play.</p>'+
    '<div class="site-buttons"><button id="credits" class="secondary">Credits</button>'+
    (legacy?'<a class="secondary" href="?">Open Modern Campus</a>':hasLegacy?'<a class="secondary" href="?campus=original">Open original save</a>':'')+'</div>';
}
function drawPanel(quiet=false){
  tabButtons.forEach(b=>b.setAttribute('aria-expanded',b.dataset.tab===tab));
  if(quiet&&dialog.open)return;
  const building=chosen();
  panel.hidden=!(tab||building||person);
  if(panel.hidden)return;
  if(quiet&&!person&&!building&&!['overview','people'].includes(tab))return;
  const key=person?person.id:building?building.id+'/'+building.stage:tab;
  const markup=person?pedestrian():building?buildingPanel(building):tab==='places'?places():tab==='build'?buildPanel():tab==='people'?peoplePanel():tab==='settings'?settings():overview();
  if(quiet&&key===renderedPanel){
    const next=document.createElement('template');
    next.innerHTML=markup;
    const fields='.pair b,.card-kicker,.outcome,#news,.progress span,[data-live],[data-find-walker]';
    const current=content.querySelectorAll(fields), updates=next.content.querySelectorAll(fields);
    current.forEach((element,i)=>{
      const update=updates[i];
      if(!update)return;
      if(element.textContent!==update.textContent)element.textContent=update.textContent;
      if(element.className!==update.className)element.className=update.className;
      if(element.style.width!==update.style.width)element.style.width=update.style.width;
      if(element instanceof HTMLButtonElement&&element.disabled!==update.disabled)element.disabled=update.disabled;
      if(update.hasAttribute('aria-pressed'))element.setAttribute('aria-pressed',update.getAttribute('aria-pressed'));
    });
    return;
  }
  const scroll=content.scrollTop;
  content.innerHTML=markup;
  renderedPanel=key;
  content.scrollTop=scroll;
}
function confirmAction(id){
  const item=chosen(), choice=actionQuotes(item)[id];
  if(id==='maintain'){
    const message=act(state,item,id);if(message)toast(message);else{drawPanel();flushSave(false);dirty=true;}return;
  }
  dialog.innerHTML='<h2>'+choice.label+' '+esc(item.name)+'?</h2><p>'+cash(choice.price)+' will be paid immediately. This facility closes for '+choice.days+' in-game days.'+
    (item.capacity?' Its capacity is unavailable during the work.':'')+'</p>'+
    (id==='upgrade'?'<p>'+buildingForm(item).description+' Capacity increases to '+number(Math.round(item.capacity*1.18))+'.</p>':'')+
    (id==='demolition'?'<p>Demolition permanently removes this facility and clears its footprint for future construction.</p>':'')+
    '<form method="dialog" class="buttons"><button class="secondary" value="cancel">Cancel</button><button class="primary" value="confirm">'+choice.label+'</button></form>';
  dialog.returnValue='cancel';
  dialog.addEventListener('close',()=>{
    if(dialog.returnValue!=='confirm')return;
    const message=act(state,item,id);
    if(message)toast(message);
    world.sync(state);drawPanel();flushSave(false);dirty=true;
  },{once:true});
  dialog.showModal();
}
function minimap(terrain){
  const mini=get('minimap'), ctx=mini.getContext('2d'), back=new OffscreenCanvas(mini.width,mini.height), paint=back.getContext('2d');
  const [l,t,r,b]=map.compact?[-campusFrame.halfWidth,-campusFrame.halfDepth,campusFrame.halfWidth,campusFrame.halfDepth]:terrain.frame;
  const sx=mini.width/(r-l),sz=mini.height/(b-t);
  const fromMap=([x,z])=>map.compact?worldPoint([x,z]):[x,z];
  const point=p=>{
    const [x,z]=map.compact?framePoint(p):p;
    return [(x-l)*sx,(z-t)*sz];
  };
  const trace=(ctx,ring)=>{ring.forEach((q,i)=>ctx[i?'lineTo':'moveTo'](...point(q)));};
  paint.fillStyle='#a5b881';paint.fillRect(0,0,mini.width,mini.height);
  const height=elevationSampler(terrain);
  for(let y=0;y<mini.height;y+=4)for(let x=0;x<mini.width;x+=4){
    const h=height(...fromMap([l+x/sx,t+y/sz]));
    if(h<28)continue;
    paint.fillStyle=h>74?'#617d52':h>44?'#809654':'#a1ad6a';
    paint.fillRect(x,y,4,4);
  }
  paint.fillStyle='#509293';
  for(const water of map.water){
    paint.beginPath();trace(paint,water.ring);paint.closePath();
    for(const hole of water.holes){trace(paint,hole);paint.closePath();}
    paint.fill('evenodd');
  }
  paint.strokeStyle='#e9dfb8';paint.lineWidth=1;
  for(const road of map.roads.filter(r=>!['footway','steps','path','service'].includes(r.type))){paint.beginPath();trace(paint,road.points);paint.stroke();}
  for(const b of map.boundaries){paint.beginPath();trace(paint,b.ring);paint.closePath();paint.strokeStyle=b.id===403049605?'#385e46':'#ba744b';paint.stroke();}
  function panTo(e){
    const rect=mini.getBoundingClientRect();
    const ratio=(value,size)=>Math.min(1,Math.max(0,value/size));
    world.focus(fromMap([l+(r-l)*ratio(e.clientX-rect.left,rect.width),t+(b-t)*ratio(e.clientY-rect.top,rect.height)]),world.camera.zoom);
  }
  mini.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;
    mini.setPointerCapture(e.pointerId);panTo(e);
  });
  mini.addEventListener('pointermove',e=>{if(mini.hasPointerCapture(e.pointerId))panTo(e);});
  return ()=>{
    ctx.drawImage(back,0,0);const [x,z]=point([world.controls.target.x,world.controls.target.z]);
    ctx.strokeStyle='#fff4c9';ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,z,7,0,Math.PI*2);ctx.stroke();
    ctx.fillStyle='#234536';ctx.font='bold 15px system-ui';ctx.fillText(map.compact?'N ↖':'N ↑',10,21);
    ctx.strokeStyle='#234536';ctx.beginPath();ctx.moveTo(12,mini.height-18);ctx.lineTo(12+500*sx,mini.height-18);ctx.stroke();
    ctx.font='13px system-ui';ctx.fillText('500 m',12,mini.height-4);
  };
}
let labelEls=[];
function initLabels(){
  get('labels').replaceChildren();
  const features=[
    ...state.objects.filter(x=>x.stage!=='demolished').map(b=>({p:b.center,y:(legacy?(roofProfile(b)?.at(-1)[1]??0):0)+5,label:b.name,kind:'building',id:b.id,type:b.type,
      marker:{teaching:'▤',housing:'⌂',services:'✦',administration:'⚑',workshop:'⚒',medical:'✚',hall:'◆',sport:'●',gate:'↗'}[b.type]})),
    ...map.water.filter(w=>w.name).map(w=>({p:midpoint(w.ring),y:2,label:w.name==='Lake 18'?'Campus Lake':w.name,kind:'lake'}))
  ];
  labelEls=features.map(f=>{
    const el=document.createElement(f.id?'button':'span');
    el.className='map-label '+f.kind;el.textContent=f.marker??f.label;
    if(f.id){
      el.dataset.type=f.type;el.title=f.label;el.setAttribute('aria-label','Inspect '+f.label);
      const name=document.createElement('span');name.textContent=f.label;el.append(name);
      el.onclick=()=>{if(!tool)openBuilding(f.id,false);};
    }
    get('labels').append(el);
    return {...f,el};
  });
}
function moveLabels(){
  for(const f of labelEls){
    const b=state.objects.find(item=>item.id===f.id);
    const stage=b?visualStage(state,b):null;
    const pendingLevel=stage==='upgrade-fitout'?1:0;
    const visualHeight=b?(['site','foundation','demolition'].includes(stage)?1:stage==='frame'?b.height*.68:buildingForm(b,(b.level??1)+pendingLevel).height):0;
    const p=world.labelPoint(f.p,f.y+visualHeight);
    const visible=showLabels&&p.visible&&b?.stage!=='demolished'&&(f.kind==='lake'||!tool);
    f.el.hidden=!visible;
    if(visible)f.el.style.transform='translate('+Math.round(p.x)+'px,'+Math.round(p.y)+'px) translate(-50%,-50%)';
  }
  const walker=person&&world.walkers().find(w=>w.id===person.id);
  const marker=get('walker-marker');
  const point=walker&&world.labelPoint([walker.x,walker.z],3.65*Math.max(1,Math.min(3.3,3/world.camera.zoom)));
  marker.hidden=!point?.visible;
  if(point?.visible)marker.style.transform='translate('+Math.round(point.x)+'px,'+Math.round(point.y)+'px) translate(-50%,-100%)';
  get('needle').style.transform='rotate('+world.controls.getAzimuthalAngle()*180/Math.PI+'deg)';
}
function bind(){
  tabButtons.forEach(btn=>btn.addEventListener('click',()=>openTab(tab===btn.dataset.tab?null:btn.dataset.tab)));
  get('close-panel').onclick=()=>openTab(null);
  get('toggle-map').onclick=()=>{
    const card=get('map-card');card.hidden=!card.hidden;
    get('toggle-map').setAttribute('aria-pressed',!card.hidden);
  };
  if(matchMedia('(max-width: 620px)').matches)get('toggle-map').click();
  speedButtons.forEach(btn=>btn.addEventListener('click',()=>setSpeed(Number(btn.dataset.speed))));
  canvas.addEventListener('pointermove',e=>{
    if(!tool||placementFrame||e.buttons)return;
    placementFrame=requestAnimationFrame(()=>{placementFrame=0;const p=world.hit(e);if(p&&tool)reticle(p);});
  });
  content.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(!b)return;
    if(b.dataset.preset)presets(b.dataset.preset);
    if(b.dataset.jump)openTab(b.dataset.jump);
    if(b.dataset.building)openBuilding(b.dataset.building,true);
    if(b.id==='save')flushSave(true);
    if(b.id==='credits')showCredits();
    if(b.id==='toggle-labels'){showLabels=!showLabels;b.setAttribute('aria-pressed',showLabels);}
    if(b.hasAttribute('data-find-walker')){
      const walkers=world.walkers(), {x,z}=world.controls.target;
      const nearest=walkers.reduce((best,w)=>{
        const d=Math.hypot(w.x-x,w.z-z);
        return !best||d<best.d?{walker:w,d}:best;
      },null);
      if(nearest)openWalker(nearest.walker,true);
    }
    if(b.hasAttribute('data-play-walkers'))setSpeed(speed?0:1);
    if(b.hasAttribute('data-follow-walker')){
      const walker=world.walkers().find(w=>w.id===person.id);
      if(walker){
        if(world.followingWalker()===walker.id)world.stopFollowing();
        else followWalker(walker);
        dirty=true;
      }
    }
    if(b.dataset.tool){
      tool=b.dataset.tool;world.setBuild(true);hint.hidden=false;hint.textContent='Choose a spot inside a green reserve.';drawPanel();
    }
    if(b.dataset.site){
      const site=expansionSites(map).find(s=>s.id===b.dataset.site);world.focus(site.center,3.25,true);
      world.setBuild(true);
    }
    if(b.hasAttribute('data-cancel'))openTab('build');
    if(b.hasAttribute('data-center')&&chosen())world.focus(chosen().center,5);
    if(b.hasAttribute('data-street')&&chosen())world.streetView(chosen().center,8);
    if(b.dataset.action)confirmAction(b.dataset.action);
  });
  content.addEventListener('input',e=>{
    if(e.target.id!=='search')return;
    search=e.target.value;get('facilities').innerHTML=facilityList();
  });
  content.addEventListener('change',e=>{
    if(e.target.id!=='filter')return;
    filter=e.target.value;get('facilities').innerHTML=facilityList();
  });
  function zoom(mult){
    world.camera.zoom=Math.max(world.controls.minZoom,Math.min(world.controls.maxZoom,world.camera.zoom*mult));world.camera.updateProjectionMatrix();
  }
  get('north').onclick=()=>world.north();get('zoom-in').onclick=()=>zoom(1.32);get('zoom-out').onclick=()=>zoom(.76);
  get('rotate-left').onclick=()=>world.rotate(-Math.PI/6);
  get('rotate-right').onclick=()=>world.rotate(Math.PI/6);
  get('home').onclick=()=>presets('campus');
  window.addEventListener('pagehide',()=>flushSave(false));
  window.addEventListener('keydown',e=>{
    if(e.code==='Space'&&!dialog.open&&!['BUTTON','INPUT','SELECT'].includes(document.activeElement.tagName)){
      e.preventDefault();setSpeed(speed?0:1);
    }
    if(e.key==='Escape'&&!dialog.open)openTab(tool?'build':null);
  });
}
function showCredits(){
  dialog.innerHTML='<h2>Credits</h2><p>Map features © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a> under ODbL. Financial and population figures are fictional. Student accommodation is represented for gameplay.</p><p>Produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.</p><p>Modern buildings, scenery and citizens adapted from Lumvee: Epochs with Kenney and KayKit CC0 models. <a href="'+import.meta.env.BASE_URL+'ASSET-CREDITS.md">Asset licences</a></p><form method="dialog" class="buttons"><button class="primary">Close</button></form>';
  dialog.showModal();
}
function setSpeed(n){
  speed=n;dirty=true;
  if(n>1)world?.stopFollowing();
  speedButtons.forEach(b=>b.setAttribute('aria-pressed',Number(b.dataset.speed)===speed));
}
async function start(){
  const [vectors,elevations]=await Promise.all([source('osm-kampar.json'),source('elevation-kampar.json')]);
  const original=campusObjects(vectors);
  const objects=legacy?original:modernCampusObjects(original);
  const campus=legacy?{map:vectors,terrain:elevations}:compactCampus(vectors,elevations,objects);
  map=campus.map;
  const terrain=campus.terrain;
  state=loadState(localStorage,objects,legacy);
  if(legacy)get('edition').textContent='Kampar · Original layout';
  world=await makeWorld(canvas,map,terrain,state.objects,pick);
  const mini=minimap(terrain);
  initLabels();bind();setSpeed(1);hud();drawPanel();world.sync(state);world.render(state);moveLabels();mini();
  get('loading').hidden=true;
  let previous=performance.now(), refreshed=0, saved=0;
  function frame(now){
    const seconds=Math.min(1,(now-previous)/1000);previous=now;
    if(speed&&!dialog.open)advance(state,seconds*speed);
    world.sync(state);world.render(state);moveLabels();
    if(now-refreshed>330||dirty){
      refreshed=now;dirty=false;hud();drawPanel(true);mini();
      if(lastNews&&lastNews!==state.news)toast(state.news);
      lastNews=state.news;
    }
    if(speed&&now-saved>5000){saved=now;flushSave(false);}
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
start().catch(error=>{
  console.error(error);
  const loading=get('loading');
  loading.replaceChildren();
  const title=document.createElement('strong'), message=document.createElement('span');
  title.textContent='Kampar Campus could not open';
  message.textContent='Reload the page, or open the game in a browser with WebGL 2 enabled.';
  loading.append(title,message);
});
