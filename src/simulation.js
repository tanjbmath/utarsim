import { options, rectangle, placement } from './campus.js';
import { navigation } from './walking.js';

export const VERSION=1;
export const HOUR=60;
export const DAY=24*HOUR;
export const HOUSING_SHARE=.62;
export const INTAKE_DAYS=42;
const price={tuition:9.6,bed:2.1,salary:41};
const intakes=[640,695,735,720];
const bounded=(n,a,b)=>Math.max(a,Math.min(b,n));

export const newState=objects=>({
  version:VERSION,minute:7*HOUR+35,cash:1850000,faculty:172,cohorts:[
    {size:610,graduation:50},{size:605,graduation:92},{size:625,graduation:134},{size:630,graduation:176}],
  nextIntake:12,intakeIndex:0,lastIntake:null,lastDay:null,nextId:1,
  objects:objects.map(a=>({...a,stage:'operational',level:1})),
  news:'The next intake is approaching. Check teaching seats and available beds.'
});
export const dayOf=state=>Math.floor(state.minute/DAY);
export function metrics(state) {
  const active=state.objects.filter(b=>b.stage==='operational');
  const total=type=>active.filter(b=>b.type===type).reduce((sum,b)=>sum+b.capacity,0);
  const students=state.cohorts.reduce((sum,c)=>sum+c.size,0);
  const teaching=total('teaching'), beds=total('housing'), services=total('services');
  const housingDemand=Math.ceil(students*HOUSING_SHARE), occupancy=Math.min(housingDemand,beds);
  const staffing=state.faculty*22;
  const support=services*3;
  const supported=Math.min(teaching,staffing,support,Math.floor(beds/HOUSING_SHARE));
  const conditions=active.length?active.reduce((sum,b)=>sum+b.condition,0)/active.length:0;
  const satisfaction=Math.round(bounded(35+conditions*.55-30*Math.max(0,housingDemand-beds)/Math.max(1,housingDemand)
    -63*Math.max(0,students-Math.min(teaching,staffing,support))/Math.max(1,students),10,98));
  const applicants=Math.round(intakes[state.intakeIndex%intakes.length]*(.65+satisfaction*.0045));
  const forecastContinuing=state.cohorts.filter(c=>c.graduation>state.nextIntake).reduce((sum,c)=>sum+c.size,0);
  const canAdmit=Math.min(applicants,Math.max(0,supported-forecastContinuing));
  const income=Math.round(students*price.tuition+occupancy*price.bed);
  const cost=Math.round(state.faculty*price.salary+active.reduce((sum,b)=>sum+b.upkeep,0)+students*1.4);
  const bottleneck=[[teaching,'Teaching seats'],[Math.floor(beds/HOUSING_SHARE),'Hostel beds'],[staffing,'Qualified staff'],[support,'Student services']].sort((a,b)=>a[0]-b[0])[0][1];
  return {students,teaching,beds,housingDemand,occupancy,staffing,services,satisfaction,applicants,canAdmit,bottleneck,income,cost,net:income-cost};
}
export function progress(state,b) {
  return b.work ? bounded((state.minute-b.work.start)/(b.work.end-b.work.start),0,1) : 1;
}
export function visualStage(state,b) {
  if(b.stage==='upgrade') {
    const p=progress(state,b);
    return p<.25?'upgrade-prep':p<.70?'upgrade-frame':'upgrade-fitout';
  }
  if(b.stage!=='construction') return b.stage;
  const p=progress(state,b);
  return p<.20?'site':p<.41?'foundation':p<.73?'frame':'finishing';
}
export function advance(state, minutes) {
  const target=state.minute+Math.max(0,minutes);
  while(state.minute<target) {
    const boundary=(dayOf(state)+1)*DAY;
    const job=Math.min(Infinity,...state.objects.flatMap(b=>b.work?[b.work.end]:[]));
    state.minute=Math.min(target,boundary,job);
    for(const item of state.objects) if(item.work && state.minute>=item.work.end) {
      if(item.stage==='demolition') {
        item.stage='demolished';
        state.news=item.name+' has been cleared. Its site can be reused.';
      } else {
        if(item.stage==='upgrade'){item.level++;item.capacity=Math.round(item.capacity*1.18);item.upkeep=Math.round(item.upkeep*1.12);}
        item.stage='operational';item.condition=100;
        state.news=item.name+' is open and its capacity is available.';
      }
      delete item.work;
    }
    if(state.minute===boundary) {
      const day=dayOf(state), m=metrics(state);
      state.cash+=m.net;
      state.lastDay={day,income:m.income,cost:m.cost};
      state.cohorts=state.cohorts.filter(c=>c.graduation>day);
      for(const b of state.objects) if(b.stage==='operational') b.condition=Math.max(45,b.condition-.12);
      if(day===state.nextIntake){
        const next=metrics(state);
        if(next.canAdmit>0) state.cohorts.push({size:next.canAdmit,graduation:day+INTAKE_DAYS*4});
        state.lastIntake={day,accepted:next.canAdmit,applicants:next.applicants};
        state.nextIntake+=INTAKE_DAYS;
        state.intakeIndex++;
        state.news='Intake complete: '+next.canAdmit+' of '+next.applicants+' applicants enrolled.';
      }
    }
  }
}
export function build(state,map,height,type,p){
  const error=placement(map,height,state.objects,type,p,state.cash);
  if(error) return {error};
  const option=options[type];
  const item={...option,id:'new-'+state.nextId,type,center:p,ring:rectangle(p,option.width,option.depth),
    condition:100,level:1,stage:'construction',work:{start:state.minute,end:state.minute+option.days*DAY},reference:'New development'};
  if(map.compact&&!navigation(map,state.objects.filter(b=>b.stage!=='demolished')).entrance(item)){
    return {error:'Leave room for a walking connection to the campus.'};
  }
  state.cash-=option.cost;
  state.nextId++;
  state.objects.push(item);
  state.news=item.name+' construction has started.';
  return {item};
}
export const actionQuotes=b=>({
  maintain:{price:Math.round(9500+b.upkeep*18),days:0,label:'Maintain'},
  renovation:{price:Math.round(29000+b.upkeep*48),days:2,label:'Renovate'},
  upgrade:{price:Math.round(65000+b.upkeep*92),days:3,label:'Upgrade'},
  demolition:{price:Math.round(14000+b.upkeep*24),days:2,label:'Demolish'}
});
export function act(state,b,action){
  if(!b||b.stage!=='operational'||b.type==='gate') return 'This facility is unavailable for redevelopment.';
  const quote=actionQuotes(b)[action];
  if(!quote) return 'Unknown action.';
  if(state.cash<quote.price) return 'Insufficient funds.';
  state.cash-=quote.price;
  if(action==='maintain'){b.condition=Math.min(100,b.condition+12);state.news=b.name+' maintenance is complete.';}
  else{b.stage=action;b.work={start:state.minute,end:state.minute+quote.days*DAY};state.news=b.name+' is temporarily closed.';}
  return '';
}
const saveKey=legacy=>legacy?'utarsim-v1':'utarsim-modern-v1';
export function loadState(storage,objects,legacy=true) {
  try {
    const data=JSON.parse(storage.getItem(saveKey(legacy)));
    if(data?.version===VERSION&&Array.isArray(data.objects)&&Array.isArray(data.cohorts)&&Number.isFinite(data.minute)&&Number.isFinite(data.cash)) return data;
  } catch { /* Storage may be unavailable. */ }
  return newState(objects);
}
export const saveState=(storage,state,legacy=true)=>storage.setItem(saveKey(legacy),JSON.stringify(state));
