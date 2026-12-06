import { options, rectangle, placement, accessLink, restoreAccessLinks } from './campus.js';

import { admissions, programmeBudget, programmes, updateProgrammes } from './programmes.js';

export const VERSION=2;
export const HOUR=60;
export const DAY=24*HOUR;
export const HOUSING_SHARE=.62;
export const INTAKE_DAYS=42;
const price={tuition:9.6,bed:2.1,salary:41};
const intakes=[640,695,735,720];
const bounded=(n,a,b)=>Math.max(a,Math.min(b,n));

// All amounts and performance thresholds are fictional gameplay parameters.
export const policies = {
  cycling:{label:'Bicycle loans', levels:['Off','170 bicycles','340 bicycles'], description:'Lease bicycles for student travel on mapped streets and cycleways. Fleet changes take effect at midnight for RM 0, 510 or 1,020 per day.'},
  fees:{label:'Tuition', levels:['Accessible','Standard','Premium'], description:'Higher fees raise tuition income and reduce application and offer acceptance rates.'},
  welfare:{label:'Staff support', levels:['Essential','Balanced','Enhanced'], description:'Professional development and benefits cost RM 0, 8 or 18 per lecturer each day. Morale adjusts over time.'},
  research:{label:'Research time', levels:['Teaching first','Balanced','Research first'], description:'Allocate 0%, 8% or 18% of faculty time to funded research. Dedicated time reduces teaching capacity.'},
  aid:{label:'Student aid', levels:['Basic','Targeted','Expanded'], description:'Spend RM 0, 0.75 or 1.65 per enrolled student each day to improve access and acceptance.'}
};
const baseline = () => ({
  programmes:{},cycleFleet:0,policy:{fees:1,welfare:1,research:1,aid:1,cycling:0}, morale:72, prestige:48,
  researchProgress:0, publications:0, graduates:0, withdrawals:0, hiring:null
});
export const prestigeStages = [
  {at:0,name:'Regional university'}, {at:58,name:'University of choice'},
  {at:71,name:'Nationally recognised'}, {at:82,name:'Internationally recognised'},
  {at:90,name:'World-class university'}
];
export function setPolicy(state,key,value){
  if(!Object.hasOwn(policies,key)||!Number.isInteger(value)||value<0||value>2)return false;
  state.policy[key]=value;
  return true;
}
export const recruitment = {fee:24000, days:4, faculty:8};
export function recruit(state){
  if(state.hiring)return 'A recruitment round is already in progress.';
  if(state.cash<recruitment.fee)return 'Insufficient funds for recruitment.';
  state.cash-=recruitment.fee;
  state.hiring={day:dayOf(state)+recruitment.days};
  return '';
}
export const newState=objects=>({
  ...baseline(),version:VERSION,minute:7*HOUR+35,cash:1850000,faculty:172,cohorts:[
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
  const policy=state.policy;
  const researchShare=[0,.08,.18][policy.research];
  const staffing=Math.floor(state.faculty*24*(1-researchShare));
  const support=services*3;
  const supported=Math.min(teaching,staffing,support,Math.floor(beds/HOUSING_SHARE));
  const conditions=active.length?active.reduce((sum,b)=>sum+b.condition,0)/active.length:0;
  const workload=students/Math.max(1,staffing);
  const aidRate=[0,.75,1.65][policy.aid], tuitionRate=price.tuition*[.85,1,1.17][policy.fees];
  const satisfaction=Math.round(bounded(35+conditions*.55+(state.morale-72)*.15+(policy.aid-1)*3-(policy.fees-1)*4
    -30*Math.max(0,housingDemand-beds)/Math.max(1,housingDemand)
    -63*Math.max(0,students-Math.min(teaching,staffing,support))/Math.max(1,students),10,98));
  const quality=bounded(36+conditions*.26+state.morale*.33-40*Math.max(0,workload-.85),15,98);
  const employability=bounded(quality*.75+Math.min(12,state.publications)*.6+17,20,98);
  const labs=active.filter(b=>['D','N'].includes(b.code)||b.type==='research');
  const labCapacity=labs.reduce((n,b)=>n+(b.type==='research'?b.capacity:8)*b.condition/100,0);
  const researchRate=Math.min(labCapacity,state.faculty*researchShare)*state.morale/72*.33;
  const components={teaching:quality,research:bounded(26+Math.sqrt(state.publications)*11,0,98),
    careers:employability,experience:satisfaction,recognition:bounded(25+Math.sqrt(state.graduates)*.5+state.publications*1.1,0,98),welfare:state.morale};
  const targetPrestige=Object.values(components).reduce((n,v,i)=>n+v*[.25,.25,.20,.15,.10,.05][i],0);
  const generalDemand=Math.round(intakes[state.intakeIndex%intakes.length]*(.65+satisfaction*.0045)
    *(.9+state.prestige/480)*(1+(policy.aid-1)*.055-(policy.fees-1)*.10));
  const forecastContinuing=state.cohorts.filter(c=>c.graduation>state.nextIntake).reduce((sum,c)=>sum+c.size,0);
  const available=Math.max(0,supported-forecastContinuing);
  const yieldRate=bounded(.95+(policy.aid-1)*.025-(policy.fees-1)*.05+(quality-80)*.001,.72,.99);
  const {streams,applicants,offered,canAdmit}=admissions(state,generalDemand,available,yieldRate);
  const specialist=programmeBudget(state);
  const tuition=Math.round(students*tuitionRate)+specialist.premium, lodging=Math.round(occupancy*price.bed);
  const income=tuition+lodging, salaries=state.faculty*price.salary;
  const upkeep=active.reduce((sum,b)=>sum+b.upkeep,0);
  const aid=Math.round(students*aidRate), welfare=state.faculty*[0,8,18][policy.welfare];
  const servicesCost=Math.round(students*1.4), researchCost=Math.round(state.faculty*researchShare*65);
  const cyclingCost=state.cycleFleet*3;
  const cost=cyclingCost+salaries+upkeep+aid+welfare+servicesCost+researchCost+specialist.cost;
  const bottleneck=[[teaching,'Teaching seats'],[Math.floor(beds/HOUSING_SHARE),'Hostel beds'],[staffing,'Qualified staff'],[support,'Student services']].sort((a,b)=>a[0]-b[0])[0][1];
  const stage=prestigeStages.filter(stage=>state.prestige>=stage.at&&(stage.at<90||Math.min(...Object.values(components))>=70)).at(-1);
  return {students,teaching,beds,housingDemand,occupancy,staffing,services,satisfaction,applicants,offered,available,canAdmit,bottleneck,
    income,cost,net:income-cost,cyclingCost,streams,programmeCost:specialist.cost,tuition,lodging,salaries,upkeep,aid,welfare,servicesCost,researchCost,
    quality,employability,workload,researchRate,targetPrestige,stage,components};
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
      state.cycleFleet=[0,170,340][state.policy.cycling];
      const moraleTarget=bounded(73+(state.policy.welfare-1)*17-50*Math.max(0,m.workload-.82),15,95);
      state.morale+=(moraleTarget-state.morale)*.065;
      if(state.morale<46&&day%7===0)state.faculty=Math.max(1,state.faculty-Math.ceil(state.faculty*.012));
      if(state.hiring&&state.hiring.day<=day){
        state.faculty+=recruitment.faculty;state.hiring=null;
        state.news='Eight new lecturers have joined the faculty.';
      }
      state.prestige+=(m.targetPrestige-state.prestige)*.022;
      state.researchProgress+=m.researchRate;
      if(state.researchProgress>=100){
        state.publications+=Math.floor(state.researchProgress/100);state.researchProgress%=100;
        state.news='A faculty research project has reached publication.';
      }
      const finishing=state.cohorts.filter(c=>c.graduation<=day).reduce((sum,c)=>sum+c.size,0);
      const completed=Math.round(finishing*bounded(.73+m.quality*.0018+m.satisfaction*.0008,.65,.99));
      state.graduates+=completed;state.withdrawals+=finishing-completed;
      state.cohorts=state.cohorts.filter(c=>c.graduation>day);
      if(day%INTAKE_DAYS===0)for(const cohort of state.cohorts){
        const leaving=Math.round(cohort.size*bounded((78-m.satisfaction)*.0015,0,.065));
        cohort.size-=leaving;state.withdrawals+=leaving;
      }
      for(const b of state.objects) if(b.stage==='operational') b.condition=Math.max(45,b.condition-.12);
      updateProgrammes(state,day);
      if(day===state.nextIntake){
        const next=metrics(state);
        for(const stream of next.streams){
          if(stream.accepted>0)state.cohorts.push({size:stream.accepted,programme:stream.id,graduation:day+INTAKE_DAYS*(programmes[stream.id]?.terms??4)});
        }
        state.lastIntake={day,accepted:next.canAdmit,offered:next.offered,applicants:next.applicants};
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
  state.cash-=option.cost;
  const item={...option,id:'new-'+state.nextId++,type,center:p,ring:rectangle(p,option.width,option.depth),
    accessLink:accessLink(map,state.objects,type,p),condition:100,level:1,stage:'construction',work:{start:state.minute,end:state.minute+option.days*DAY},reference:'New development'};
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
export function loadState(storage,objects,map) {
  try {
    const data=JSON.parse(storage.getItem('utarsim-v1'));
    if([1,VERSION].includes(data?.version)&&Array.isArray(data.objects)&&Array.isArray(data.cohorts)&&Number.isFinite(data.minute)&&Number.isFinite(data.cash)) {
      const defaults=baseline();
      if(map)restoreAccessLinks(map,data.objects);
      return {...defaults,...data,policy:{...defaults.policy,...data.policy},version:VERSION};
    }
  } catch { /* Storage may be unavailable. */ }
  return newState(objects);
}
export const saveState=(storage,state)=>storage.setItem('utarsim-v1',JSON.stringify(state));
