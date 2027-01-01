import './install-app.js';
import './style.css';
import { launchProgramme, programmes, readiness, teachOut } from './programmes.js';
import { icon } from './icons.js';
import { makeWorld } from './world.js';
import { campusObjects, options, placement, siteDefinitions } from './campus.js';
import { midpoint, project } from './geography.js';
import { act, actionQuotes, advance, build, DAY, dayOf, loadState, metrics, policies, recruit, recruitment, setPolicy, progress, saveState, visualStage } from './simulation.js';
import { personName, roles } from './people.js';
import { buildingForm, roofProfile } from './architecture.js';

const get=id=>document.getElementById(id);
document.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML=icon(el.dataset.icon));
const views={overview:'Campus overview',build:'Construction',places:'Facility directory',people:'Campus life',policy:'University policies'};
const capacityUnit={housing:'beds',teaching:'teaching seats',services:'service places',research:'workstations'};
const canvas=get('scene'), content=get('content'), dialog=get('dialog'), hint=get('placement-hint');
const number=n=>new Intl.NumberFormat('en-MY').format(n);
const cash=n=>(n<0?'−':'')+'RM '+number(Math.abs(n));
const compact=n=>n>=1000000?'RM '+(n/1000000).toFixed(2)+'m':'RM '+Math.round(n/1000)+'k';
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'})[c]);
const pair=(title,value)=>'<div class="pair"><span>'+title+'</span><b>'+value+'</b></div>';
const types={teaching:'Academic',housing:'Accommodation',services:'Student services',administration:'Administration',
  hall:'Auditorium',gate:'Access',medical:'Medical',workshop:'Workshop',sport:'Recreation',research:'Research'};
const statuses={operational:'Operational',site:'Site preparation',foundation:'Foundations',frame:'Structure & scaffolding',
  finishing:'Finishing works',renovation:'Renovation','upgrade-prep':'Upgrade · Scaffolding',
  'upgrade-frame':'Upgrade · New level framing','upgrade-fitout':'Upgrade · Exterior fit-out',
  demolition:'Site clearance',demolished:'Cleared'};
const campus=[374,-182], westlake=project(101.13582,4.32945), region=project(101.1458,4.336);
const source=p=>fetch(import.meta.env.BASE_URL+'data/'+p).then(r=>{
  if(!r.ok) throw new Error('Could not load '+p);
  return r.json();
});
let map, state, world, speed=0, tab='overview', selected=null, person=null, tool=null, aim=null;
let policyView='strategy', folded=false;
let filter='all', search='', showLabels=true, lastNews, toastTimer, dirty=true, placementFrame=0, renderedPanel='';
const tabButtons=[...document.querySelectorAll('[data-tab]')];
const speedButtons=[...document.querySelectorAll('[data-speed]')];
const chosen=()=>state.objects.find(b=>b.id===selected);
function toast(message){
  get('toast').textContent=message;
  clearTimeout(toastTimer);toastTimer=setTimeout(()=>get('toast').textContent='',3200);
}
function flushSave(announce){
  try{saveState(localStorage,state);if(announce)toast('Campus saved in this browser.');}
  catch{if(announce)toast('Browser storage is unavailable.');}
}
function presets(which){
  const next={campus:[campus,3.1],westlake:[westlake,1.28],regional:[region,.53]}[which];
  if(next){world.focus(next[0],next[1],true);get('district').value=which;}
}
function unfold(){
  folded=false;get('panel').classList.remove('folded');get('fold').innerHTML=icon('minus');
  get('fold').setAttribute('aria-label','Collapse panel');
}
function clearPlacement(){
  tool=null;aim=null;world.setBuild(false);hint.hidden=true;
}
function openTab(next){
  unfold();
  const changed=next!==tab;
  tab=next;selected=null;person=null;
  clearPlacement();
  if(changed||next!=='places'){drawPanel();content.scrollTop=0;}
  else drawPanel();
  world.highlight(null);
  world.trackWalker(null);
}
function openBuilding(id,zoom){
  unfold();
  selected=id;person=null;tool=null;aim=null;hint.hidden=true;world.setBuild(false);
  world.trackWalker(null);
  const item=chosen();
  if(zoom&&item)world.focus(item.center,item.type==='housing'?4.8:5.5);
  world.highlight(item?.stage==='demolished'?null:item);
  drawPanel();content.scrollTop=0;
}
function openWalker(walker,follow=false){
  unfold();
  person=walker;selected=null;tab='people';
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
  aim={p:target,reason};
  world.ghost(tool,target,!reason);
  hint.hidden=false;hint.textContent=reason||'Click to place '+options[tool].name;
  return aim;
}
function pick(p,id,agent){
  if(tool){
    const {p:position,reason}=reticle(p);
    if(reason){toast(reason);return;}
    const result=build(state,map,world.height,tool,position);
    if(result.error){toast(result.error);return;}
    openBuilding(result.item.id,false);world.sync(state);flushSave(false);dirty=true;return;
  }
  if(agent){openWalker(agent);return;}
  if(id)openBuilding(id,false);
}
function hud(){
  const m=metrics(state);
  const items=[
    ['cash','Treasury',compact(state.cash),'mint'],['cap','Students',number(m.students),'blue'],
    ['smile','Happiness',m.satisfaction+'%','peach'],['star','Prestige',String(Math.round(state.prestige)),'lilac']
  ];
  get('metrics').innerHTML=items.map(([symbol,label,value,color])=>'<div class="metric"><i class="badge '+color+'">'+icon(symbol)+'</i><div><small>'+label+'</small><strong>'+value+'</strong></div></div>').join('');
  const mins=Math.floor(state.minute%DAY),hour=Math.floor(mins/60);
  get('day').textContent='Day '+String(dayOf(state)+1).padStart(2,'0');
  get('clock').textContent=[hour,mins%60].map(n=>String(n).padStart(2,'0')).join(':');
  get('sky-icon').innerHTML=icon(hour>=6&&hour<19?'sun':'moon',26);
  get('running').textContent=speed?'Live':'Paused';get('running').classList.toggle('paused',!speed);
}
function meter(label,value,ratio,color,symbol){
  return '<div class="meter"><div><span>'+icon(symbol,15)+label+'</span><b>'+value+'</b></div><div class="track"><i style="width:'+Math.min(100,Math.max(0,ratio*100))+'%;background:'+color+'"></i></div></div>';
}
function overview(){
  const m=metrics(state);
  return '<div class="postcard"><div class="location">'+icon('pin',12)+' Kampar, Malaysia</div><div class="campus-title"><h1>Kampar Campus</h1><small>'+icon('star',12)+m.stage.name+'</small></div></div>'+
    '<section class="overview-section"><div class="section-title">'+icon('activity',17)+'Campus pulse</div>'+
    meter('Teaching seats',number(m.students)+' / '+number(m.teaching),m.students/Math.max(1,m.teaching),'#7acbb2','cap')+
    meter('Hostel occupancy',number(m.occupancy)+' / '+number(m.beds),m.occupancy/Math.max(1,m.beds),'#87b7e2','bed')+
    meter('Staff morale',Math.round(state.morale)+'%',state.morale/100,'#c7a5da','people')+'</section>'+
    '<section class="intake"><div class="section-title">'+icon('flag',16)+'Next intake <small data-live>Day '+(state.nextIntake+1)+'</small></div>'+
    '<p data-live><b>'+number(m.canAdmit)+'</b> projected enrolments from '+number(m.applicants)+' applicants.</p>'+
    '<div class="constraint" data-live>'+((m.canAdmit===m.available)?m.bottleneck+' limit the next intake.':'Applications and offer acceptance limit the next intake.')+'</div>'+
    '<button data-jump="build">Plan expansion '+icon('arrow',15)+'</button></section>'+
    '<button class="cash-flow" data-ledger>'+icon('chart',16)+'Daily cash flow <b data-live>'+signed(m.net)+'</b>'+icon('arrow',14)+'</button>';
}
const signed=value=>(value>=0?'+':'')+cash(value);
function policyPanel(){
  const m=metrics(state);
  const tabs='<div class="subtabs">'+[['strategy','Policies'],['courses','Academics'],['ledger','Finances'],['outcomes','Outcomes']].map(([key,label])=>'<button data-policy-view="'+key+'" aria-pressed="'+(policyView===key)+'">'+label+'</button>').join('')+'</div>';
  if(policyView==='ledger')return tabs+'<h2>Operating budget</h2><p class="sub">Fictional RM per simulation day. Capital works and recruitment are paid up front.</p>'+
    '<div class="card"><div class="card-kicker">Revenue</div>'+pair('Tuition',cash(m.tuition))+pair('Accommodation',cash(m.lodging))+pair('Total income',cash(m.income))+'</div>'+
    '<div class="card"><div class="card-kicker">Operating expenses</div>'+[['Faculty salaries',m.salaries],['Building upkeep',m.upkeep],['Student services',m.servicesCost],['Student aid',m.aid],['Staff support',m.welfare],['Research funding',m.researchCost],['Specialist programmes',m.programmeCost],['Bicycle fleet',m.cyclingCost],['Total expenses',m.cost]].map(([k,v])=>pair(k,cash(v))).join('')+'</div>'+
    '<div class="card">'+pair('Daily cash flow',signed(m.net))+pair('Cash after seven days¹',cash(state.cash+7*m.net))+'</div><p class="sub">¹ At current enrolment, staffing and operating costs.</p>';
  if(policyView==='courses')return tabs+'<h2>Academic programmes</h2><p class="sub">Specialist tracks recruit new applicants and share campus capacity. Current cohorts retain their places through teach-out.</p>'+
    Object.entries(programmes).map(([id,course])=>{
      const run=state.programmes[id],reason=readiness(state,course),enrolled=state.cohorts.filter(c=>c.programme===id).reduce((n,c)=>n+c.size,0);
      const forecast=m.streams.find(stream=>stream.id===id)?.accepted??0;
      const status=run?.phase==='developing'?'Readiness review · Day '+(run.readyDay+1):run?.phase==='teach-out'?'Teaching out':run?'Open for admissions':'Proposed';
      return '<article class="card"><div class="card-kicker">'+status+'</div><strong>'+course.name+'</strong><p class="sub">'+course.facility+' · '+course.terms+' terms</p>'+
        pair('Enrolled / specialist seats',number(enrolled)+' / '+course.seats)+pair('Operating cost',cash(course.operating)+'/day')+
        (run?pair('Projected next intake',forecast):pair('Development time',course.days+' days'))+
        (reason?'<p class="sub">'+reason+'</p>':'')+
        (!run?'<button class="primary wide" data-programme="'+id+'" '+(reason||state.cash<course.fee?'disabled':'')+'>Launch · '+cash(course.fee)+'</button>':
        run.phase==='open'?'<button class="secondary wide" data-teachout="'+id+'">Phase out programme</button>':'')+'</article>';
    }).join('');
  if(policyView==='outcomes')return tabs+'<h2>University outcomes</h2><div class="card"><div class="card-kicker">'+m.stage.name+'</div>'+
    pair('Prestige',state.prestige.toFixed(1)+' / 100')+Object.entries({teaching:'Teaching quality',research:'Research record',careers:'Employability',experience:'Student experience',recognition:'External recognition',welfare:'Staff welfare'}).map(([k,label])=>pair(label,Math.round(m.components[k])+'%')).join('')+'</div>'+
    '<div class="card"><div class="card-kicker">Faculty research</div>'+pair('Completed publications',state.publications)+pair('Current project',Math.floor(state.researchProgress)+'%')+pair('Daily progress',m.researchRate.toFixed(1)+'%')+'</div>'+
    '<div class="card"><div class="card-kicker">Student progression</div>'+pair('Graduates to date',number(state.graduates))+pair('Withdrawals to date',number(state.withdrawals))+pair('Next intake bottleneck',m.bottleneck)+pair('Applicants / offers / enrolments',[m.applicants,m.offered,m.canAdmit].map(number).join(' / '))+'</div>';
  return tabs+'<h2>University policies</h2><p class="sub">Set priorities for the next intake. Budgets settle at midnight.</p>'+
    Object.entries(policies).map(([k,p])=>'<div class="card"><strong>'+p.label+'</strong><p class="sub">'+p.description+'</p><div class="policy-choices">'+p.levels.map((label,i)=>'<button data-policy="'+k+'" data-value="'+i+'" aria-pressed="'+(state.policy[k]===i)+'">'+label+'</button>').join('')+'</div></div>').join('')+
    '<div class="card"><div class="card-kicker">Faculty hiring</div>'+pair('Faculty',state.faculty)+pair('Teaching load',Math.round(m.workload*100)+'%')+
    '<button class="primary wide" data-recruit '+(state.hiring||state.cash<recruitment.fee?'disabled':'')+'>'+(state.hiring?'New faculty arrive on Day '+(state.hiring.day+1):'Hire 8 lecturers · RM 24,000')+'</button><p class="sub">Four-day recruitment. New lecturers receive salary and policy benefits.</p></div><div class="card">'+pair('Daily operating balance',signed(m.net))+'</div>';
}
function facilityList(){
  const list=state.objects.filter(b=>(filter==='all'||b.type===filter)&&((b.name+' '+b.code).toLowerCase().includes(search.toLowerCase())));
  return list.length?list.map(b=>'<button class="facility" data-building="'+esc(b.id)+'"><span class="code">'+esc(b.code)+'</span><span>'+
    esc(b.name)+'<small>'+types[b.type]+' · '+statuses[visualStage(state,b)]+'</small></span></button>').join(''):'<p class="sub">No places match this filter.</p>';
}
function places(){
  const groups=[['all','All places'],...Object.entries(types)];
  return '<div class="eyebrow">Campus directory</div><h2>Explore places</h2><div class="filters"><input id="search" placeholder="Find a building…" aria-label="Find a building" value="'+esc(search)+'"><select id="filter" aria-label="Filter buildings">'+groups.map(([k,v])=>'<option value="'+k+'" '+(k===filter?'selected':'')+'>'+v+'</option>').join('')+'</select></div><div id="facilities">'+facilityList()+'</div>';
}
function buildPanel(){
  return '<div class="eyebrow">Campus planning</div><h2>Develop the campus</h2><p class="sub">Choose a building, then place it on suitable ground on open campus land or in a reserve.</p>'+
    '<div class="catalogue">'+['teaching','housing','services','research'].map(id=>{
      const o=options[id];
      return '<button class="catalogue-item" aria-pressed="'+(tool===id)+'" data-tool="'+id+'"><img alt="" width="150" height="91" src="'+import.meta.env.BASE_URL+'facilities/'+id+'.webp"><strong>'+o.name+'</strong><span>+'+number(o.capacity)+' '+capacityUnit[id]+'</span><b>'+cash(o.cost)+'</b><small>'+o.days+' days · '+cash(o.upkeep)+'/day</small></button>';
    }).join('')+'</div>'+
    '<div class="card"><div class="card-kicker">Jump to a reserve</div><div class="site-buttons">'+siteDefinitions.map(site=>'<button class="secondary" data-site="'+site.id+'">'+site.name+'</button>').join('')+'</div></div>'+
    (tool?'<button class="secondary wide" data-cancel>Cancel placement</button>':'');
}
function buildingPanel(b){
  const stage=visualStage(state,b), active=b.stage==='operational';
  const unit=capacityUnit[b.type]??'places';
  const form=buildingForm(b);
  return '<div class="eyebrow">'+esc(b.code)+' · '+types[b.type]+'</div><div class="title-row"><h2>'+esc(b.name)+'</h2><button class="close" data-close aria-label="Close facility">×</button></div>'+
    '<p class="sub">'+esc(b.description)+'</p><div class="card"><div class="card-kicker">'+statuses[stage]+'</div>'+
    (b.capacity?pair('Usable capacity',active?number(b.capacity)+' '+unit:'0 '+unit):'')+
    pair('Condition',Math.floor(b.condition)+'%')+pair('Level',b.level)+pair('Daily upkeep',active?cash(b.upkeep):'—')+
    (form.addedFloors?pair('Upper levels added',form.addedFloors):'')+
    pair('Ground elevation',world.height(...b.center).toFixed(1)+' m')+
    (b.work?'<div class="progress"><span style="width:'+Math.round(progress(state,b)*100)+'%"></span></div>'+pair('Work progress',Math.round(progress(state,b)*100)+'%'):'')+'</div>'+
    (b.reference?'<p class="sub">'+esc(b.reference)+'</p>':'')+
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
  return '<div class="eyebrow">Representative pedestrians</div><h2>Campus movement</h2><p class="sub">Select a coloured marker to inspect a trip, or find a walker and follow them along the path.</p>'+
    '<div class="card dark"><div class="card-kicker">People travelling now</div>'+legend+
    '<p class="outcome" data-live>'+(!speed?'Clock paused':walkers.length?'Campus clock running':'Quiet hours')+'</p></div>'+
    '<div class="card">'+pair('Leased bicycle fleet',number(state.cycleFleet))+pair('Cyclists on the map',walkers.filter(w=>w.mode==='Cycling').length)+'</div>'+
    '<button class="primary wide" data-find-walker '+(!walkers.length?'disabled':'')+'>Find a walker</button>'+
    '<button class="secondary wide" data-find-cyclist '+(walkers.some(w=>w.mode==='Cycling')?'':'disabled')+'>Find a cyclist</button>'+
    '<button class="secondary wide" data-play-walkers data-live>'+(!speed?'Play at 1×':'Pause movement')+'</button>';
}
function pedestrian(){
  const live=world.walkers().find(w=>w.id===person.id);
  if(live)person=live;
  const role=roles[person.role];
  const following=world.followingWalker()===person.id;
  return '<div class="eyebrow"><i class="role-dot" style="--dot:#'+role.color.toString(16)+'"></i>'+role.label+'</div>'+
    '<div class="title-row"><h2 data-live>'+esc(personName(person))+'</h2><button class="close" data-close aria-label="Close walker">×</button></div>'+
    '<div class="card">'+pair('Current activity',esc(live?person.activity:'Trip ended'))+pair('From',esc(person.from.name))+pair('Destination',esc(person.to.name))+pair('Travel mode',person.mode)+
    pair('Time remaining',live?person.minutes+' min':'—')+
    '<div class="progress"><span style="width:'+Math.round((live?.progress??1)*100)+'%"></span></div></div>'+
    '<button class="primary wide" data-follow-walker data-live aria-pressed="'+following+'" '+(!live?'disabled':'')+'>'+
    (following?'Stop following':'Follow walker')+'</button>'+
    '<button class="secondary wide" data-play-walkers data-live>'+(!speed?'Play at 1×':'Pause movement')+'</button>';
}
function drawPanel(quiet=false){
  tabButtons.forEach(b=>b.setAttribute('aria-pressed',b.dataset.tab===tab));
  get('view-name').textContent=person?'Pedestrian inspector':chosen()?'Facility inspector':views[tab];
  get('view-icon').innerHTML=icon(chosen()?'places':tab,17);
  if(quiet&&dialog.open)return;
  const building=chosen();
  if(quiet&&!person&&!building&&!['overview','people','policy'].includes(tab))return;
  const courseStatus=tab==='policy'&&policyView==='courses'?Object.entries(programmes).map(([id,course])=>[state.programmes[id]?.phase,readiness(state,course),state.cash>=course.fee].join('/')).join('|'):'';
  const key=person?person.id:building?building.id+'/'+building.stage:tab==='policy'?tab+policyView+courseStatus:tab;
  const markup=person?pedestrian():building?buildingPanel(building):tab==='places'?places():tab==='build'?buildPanel():tab==='people'?peoplePanel():tab==='policy'?policyPanel():overview();
  if(quiet&&key===renderedPanel){
    const next=document.createElement('template');
    next.innerHTML=markup;
    const fields='.pair b,.card-kicker,.outcome,.meter b,.track i,.campus-title small,.progress span,[data-live],[data-find-walker],[data-find-cyclist],[data-recruit]';
    const current=content.querySelectorAll(fields), updates=next.content.querySelectorAll(fields);
    current.forEach((element,i)=>{
      const update=updates[i];
      if(!update)return;
      if(element.innerHTML!==update.innerHTML)element.innerHTML=update.innerHTML;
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
  const [l,t,r,b]=terrain.frame, sx=mini.width/(r-l),sz=mini.height/(b-t), point=([x,z])=>[(x-l)*sx,(z-t)*sz];
  const trace=(ctx,ring)=>{ring.forEach((q,i)=>ctx[i?'lineTo':'moveTo'](...point(q)));};
  paint.fillStyle='#a5b881';paint.fillRect(0,0,mini.width,mini.height);
  terrain.heights.forEach((h,i)=>{
    if(h<44)return;
    paint.fillStyle=h>230?'#637f57':h>92?'#759363':'#8ba373';
    paint.fillRect(i%terrain.cols*mini.width/terrain.cols,Math.floor(i/terrain.cols)*mini.height/terrain.rows,2,2);
  });
  paint.fillStyle='#558d95';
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
    world.focus([l+(r-l)*ratio(e.clientX-rect.left,rect.width),t+(b-t)*ratio(e.clientY-rect.top,rect.height)],world.camera.zoom);
  }
  mini.addEventListener('pointerdown',e=>{
    if(e.button!==0)return;
    mini.setPointerCapture(e.pointerId);panTo(e);
  });
  mini.addEventListener('pointermove',e=>{if(mini.hasPointerCapture(e.pointerId))panTo(e);});
  return ()=>{
    ctx.drawImage(back,0,0);const [x,z]=point([world.controls.target.x,world.controls.target.z]);
    ctx.strokeStyle='#fff4c9';ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,z,7,0,Math.PI*2);ctx.stroke();
    ctx.fillStyle='#234536';ctx.font='bold 15px system-ui';ctx.fillText('N ↑',10,21);
    ctx.strokeStyle='#234536';ctx.beginPath();ctx.moveTo(12,216);ctx.lineTo(12+500*sx,216);ctx.stroke();
    ctx.font='13px system-ui';ctx.fillText('500 m',12,232);
  };
}
let labelEls=[];
function initLabels(){
  get('labels').replaceChildren();
  const features=[
    ...state.objects.filter(x=>x.code!=='NEW'&&x.stage!=='demolished').map(b=>({p:b.center,y:(roofProfile(b)?.at(-1)[1]??0)+6,label:({A:'Heritage Hall',B:'Learning Complex',C:'Student Pavilion',D:'Science',E:'Engineering',F:'Administration',G:'Library',H:'Business & Finance',M:'Grand Hall',N:'ICT Faculty',O:'Arts & Social Science',SC:'Sports Complex',MED:'Hospital'})[b.code]??b.name,code:b.code,kind:'building',id:b.id})),
    ...map.water.filter(w=>w.name).map(w=>({p:midpoint(w.ring),y:2,label:w.name==='Lake 18'?'Campus Lake':w.name,kind:'lake'}))
  ];
  labelEls=features.map(f=>{
    const el=document.createElement('span');el.className='map-label '+f.kind;el.innerHTML=f.kind==='lake'?esc(f.label):'<b>'+esc(f.code)+'</b><span>'+esc(f.label)+'</span>';get('labels').append(el);
    return {...f,el};
  });
}
function moveLabels(){
  const occupied=[];
  for(const f of labelEls){
    const b=state.objects.find(item=>item.id===f.id);
    const stage=b?visualStage(state,b):null;
    const pendingLevel=stage==='upgrade-fitout'?1:0;
    const visualHeight=b?buildingForm(b,(b.level??1)+pendingLevel).height:0;
    const p=world.labelPoint(f.p,f.y+visualHeight);
    const major=['A','C','E','G','H','M','N','SC','MED','WH','UNI'].includes(f.code);
    const allowed=world.isStreet()?Boolean(b&&b.id===selected):f.kind==='lake'||world.camera.zoom>4.6||major;
    const inMap=p.y>74&&p.y<canvas.clientHeight-42;
    const width=f.kind==='lake'?85:Math.min(162,26+f.label.length*6);
    const collision=occupied.some(q=>Math.abs(p.x-q.x)<(width+q.width)/2+7&&Math.abs(p.y-q.y)<24);
    const visible=showLabels&&allowed&&p.visible&&inMap&&!collision&&b?.stage!=='demolished'&&(f.kind==='lake'||world.camera.zoom>.63);
    if(visible)occupied.push({x:p.x,y:p.y,width});
    f.el.hidden=!visible;
    if(visible)f.el.style.transform='translate('+Math.round(p.x)+'px,'+Math.round(p.y)+'px) translate(-50%,-50%)';
  }
  const walker=person&&world.walkers().find(w=>w.id===person.id);
  const marker=get('walker-marker');
  const point=walker&&world.labelPoint([walker.x,walker.z],2.95);
  marker.hidden=!point?.visible;
  if(point?.visible&&marker.textContent!==personName(walker))marker.textContent=personName(walker);
  if(point?.visible)marker.style.transform='translate('+Math.round(point.x)+'px,'+Math.round(point.y)+'px) translate(-50%,-100%)';
  get('needle').style.transform='rotate('+world.controls.getAzimuthalAngle()*180/Math.PI+'deg)';
}
function bind(){
  tabButtons.forEach(btn=>btn.addEventListener('click',()=>openTab(btn.dataset.tab)));
  speedButtons.forEach(btn=>btn.addEventListener('click',()=>setSpeed(Number(btn.dataset.speed))));
  canvas.addEventListener('pointermove',e=>{
    if(!tool||placementFrame||e.buttons)return;
    placementFrame=requestAnimationFrame(()=>{placementFrame=0;const p=world.hit(e);if(p&&tool)reticle(p);});
  });
  get('fold').onclick=()=>{
    if(folded){unfold();return;}
    folded=true;get('panel').classList.add('folded');get('fold').innerHTML=icon('plus');
    get('fold').setAttribute('aria-label','Expand panel');
  };
  get('district').onchange=e=>presets(e.target.value);
  get('mini-toggle').onclick=()=>{
    const hidden=document.querySelector('.footer-right').classList.toggle('folded');
    get('mini-toggle').setAttribute('aria-expanded',!hidden);get('mini-toggle').setAttribute('aria-label',(hidden?'Expand':'Collapse')+' regional map');
  };
  get('help').onclick=()=>{
    dialog.innerHTML='<h2>Playing UTARsim</h2><p>Run a university on the mapped terrain of Kampar. Balance classrooms, staff and housing to welcome the next intake on Day '+(state.nextIntake+1)+'.</p><p>On touchscreens, drag with one finger to pan, twist two fingers to rotate, and pinch to zoom. With a mouse, drag to pan, right-drag to rotate, and scroll to zoom. Select a facility or a pedestrian to inspect it. Space pauses the clock.</p><p>Use Build to place facilities on open campus land or in an expansion reserve. Policies shows your budgets, research and graduate outcomes. Your game saves in this browser.</p><form method="dialog"><button class="primary wide">Back to campus</button></form>';
    dialog.showModal();
  };
  content.addEventListener('click',e=>{
    const b=e.target.closest('button');
    if(!b)return;
    if(b.hasAttribute('data-ledger')){policyView='ledger';openTab('policy');}
    if(b.dataset.policyView){policyView=b.dataset.policyView;drawPanel();content.scrollTop=0;}
    if(b.dataset.policy){
      setPolicy(state,b.dataset.policy,Number(b.dataset.value));drawPanel();hud();flushSave(false);
    }
    if(b.dataset.programme){
      const error=launchProgramme(state,b.dataset.programme,dayOf(state));toast(error||'Programme development has begun.');drawPanel();hud();flushSave(false);
    }
    if(b.dataset.teachout){
      const id=b.dataset.teachout;
      dialog.innerHTML='<h2>Phase out '+programmes[id].name+'?</h2><p>New offers stop immediately. The university funds the programme until its last enrolled cohort finishes.</p><form method="dialog" class="buttons"><button value="cancel" class="secondary">Cancel</button><button value="confirm" class="primary">Begin teach-out</button></form>';
      dialog.returnValue='cancel';
      dialog.addEventListener('close',()=>{if(dialog.returnValue==='confirm'){teachOut(state,id);drawPanel();flushSave(false);}},{once:true});
      dialog.showModal();
    }
    if(b.hasAttribute('data-recruit')){
      const error=recruit(state);toast(error||'Recruitment started. Eight lecturers arrive in four days.');drawPanel();hud();flushSave(false);
    }
    if(b.dataset.preset)presets(b.dataset.preset);
    if(b.dataset.jump)openTab(b.dataset.jump);
    if(b.dataset.building)openBuilding(b.dataset.building,true);
    if(b.hasAttribute('data-close'))openTab(tab);
    if(b.hasAttribute('data-find-walker')||b.hasAttribute('data-find-cyclist')){
      const walkers=world.walkers().filter(w=>!b.hasAttribute('data-find-cyclist')||w.mode==='Cycling'), {x,z}=world.controls.target;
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
      tool=b.dataset.tool;world.ghost(null);world.setBuild(true);hint.hidden=false;hint.textContent='Choose a spot on open campus land or in a reserve.';drawPanel();
    }
    if(b.dataset.site){
      const site=siteDefinitions.find(s=>s.id===b.dataset.site);world.focus(site.center,4.1,true);
      world.setBuild(true);
    }
    if(b.hasAttribute('data-cancel'))openTab('build');
    if(b.hasAttribute('data-center')&&chosen())world.focus(chosen().center,5);
    if(b.hasAttribute('data-street')&&chosen())world.streetEntrance(chosen());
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
    world.camera.zoom=Math.max(.28,Math.min(60,world.camera.zoom*mult));world.camera.updateProjectionMatrix();
  }
  get('north').onclick=()=>world.north();get('zoom-in').onclick=()=>zoom(1.32);get('zoom-out').onclick=()=>zoom(.76);
  get('rotate-left').onclick=()=>world.rotate(-Math.PI/6);
  get('rotate-right').onclick=()=>world.rotate(Math.PI/6);
  get('home').onclick=()=>presets('campus');
  get('toggle-labels').onclick=()=>{
    showLabels=!showLabels;moveLabels();dirty=true;get('toggle-labels').setAttribute('aria-pressed',showLabels);
  };
  get('save').onclick=()=>flushSave(true);
  get('credits').onclick=()=>{
    dialog.innerHTML='<h2>Map and asset credits</h2><p>Map features © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a> under ODbL. Building forms and model details are stylised. Financial and population figures are fictional.</p><p>Produced using Copernicus WorldDEM-30 © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved.</p><p>CC0 scenery by Kenney. Block characters and their walking animation are generated in the game. The overview illustration is stylised artwork. Student accommodation is represented for gameplay.</p><form method="dialog" class="buttons"><button class="primary">Close</button></form>';
    dialog.showModal();
  };
  window.addEventListener('pagehide',()=>flushSave(false));
  window.addEventListener('keydown',e=>{
    if(e.code==='Space'&&!dialog.open&&!['BUTTON','INPUT','SELECT'].includes(document.activeElement.tagName)){
      e.preventDefault();setSpeed(speed?0:1);
    }
    if(e.key==='Escape'&&tool&&!dialog.open)openTab('build');
  });
}
function setSpeed(n){
  speed=n;dirty=true;state.clockSpeed=n;
  if(n>1)world?.stopFollowing();
  speedButtons.forEach(b=>b.setAttribute('aria-pressed',Number(b.dataset.speed)===speed));
}
async function start(){
  const [vectors,terrain]=await Promise.all([source('osm-kampar.json'),source('elevation-kampar.json')]);
  map=vectors;
  const objects=campusObjects(map);
  state=loadState(localStorage,objects,map);
  world=await makeWorld(canvas,map,terrain,objects,pick);
  const mini=minimap(terrain);
  initLabels();bind();setSpeed(state.clockSpeed??1);hud();drawPanel();world.sync(state);world.render(state);moveLabels();mini();
  get('loading').hidden=true;
  let previous=performance.now(), refreshed=0, saved=0, displayedMinute=-1, mapped=0;
  function frame(now){
    const seconds=Math.min(1,(now-previous)/1000);previous=now;
    if(speed&&!dialog.open&&!document.hidden)advance(state,seconds*speed);
    world.sync(state);
    const changed=world.render(state);
    if(changed||dirty)moveLabels();
    if(changed&&now-mapped>100){mini();mapped=now;}
    if(dirty||(state.minute!==displayedMinute&&now-refreshed>330)){
      refreshed=now;displayedMinute=state.minute;dirty=false;hud();drawPanel(true);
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
