// Specialist cohorts use the same housing, teaching and service capacity as the general intake.
export const programmes={
  engineering:{name:'Sustainable engineering', units:['E','J'], facility:'Engineering faculty and workshop', minimumFaculty:110,
    fee:84000,days:8,operating:720,seats:240,demand:83,terms:4,premium:1.8},
  computing:{name:'Applied computing', units:['N','G'], facility:'ICT faculty and library',minimumFaculty:95,
    fee:62000,days:6,operating:595,seats:200,demand:73,terms:3,premium:1.4},
  postgraduate:{name:'Research masters', units:['N','D'],facility:'ICT and science laboratories',minimumFaculty:145,
    fee:115000,days:12,operating:920,seats:96,demand:41,terms:3,premium:3.2,publications:2}
};
export function readiness(state,definition){
  const open=state.objects.filter(b=>b.stage==='operational');
  if(definition.units.some(code=>!open.some(b=>b.code===code)))return definition.facility+' must be open.';
  if(state.faculty<definition.minimumFaculty)return 'Requires '+definition.minimumFaculty+' faculty across the university.';
  if(state.publications<(definition.publications??0))return 'Requires '+definition.publications+' faculty publications.';
  return '';
}
export function launchProgramme(state,id,day){
  const course=programmes[id];
  if(!course||state.programmes[id])return 'This programme is already committed or unavailable.';
  const reason=readiness(state,course);
  if(reason)return reason;
  if(state.cash<course.fee)return 'Insufficient funds to develop this programme.';
  state.cash-=course.fee;
  state.programmes[id]={phase:'developing',readyDay:day+course.days};
  return '';
}
export function teachOut(state,id){
  if(state.programmes[id]?.phase!=='open')return 'This programme is unavailable for teach-out.';
  state.programmes[id].phase='teach-out';
  return '';
}
export function updateProgrammes(state,day){
  for(const [id,course] of Object.entries(state.programmes)){
    if(course.phase==='developing'&&day>=course.readyDay&&!readiness(state,programmes[id])){
      course.phase='open';state.news=programmes[id].name+' is ready for its first intake.';
    }
    if(course.phase==='teach-out'&&!state.cohorts.some(c=>c.programme===id&&c.size>0))delete state.programmes[id];
  }
}
export function programmeBudget(state){
  let premium=0,cost=0;
  for(const [id,course] of Object.entries(state.programmes)){
    if(course.phase!=='developing')cost+=programmes[id].operating;
    const count=state.cohorts.filter(c=>c.programme===id).reduce((n,c)=>n+c.size,0);
    premium+=count*programmes[id].premium;
  }
  return {premium:Math.round(premium),cost};
}
export function admissions(state,generalDemand,capacity,yieldRate){
  let remaining=capacity;
  const streams=[];
  for(const [id,definition] of Object.entries(programmes)){
    const course=state.programmes[id];
    if(course?.phase!=='open')continue;
    const continuing=state.cohorts.filter(c=>c.programme===id&&c.graduation>state.nextIntake).reduce((sum,c)=>sum+c.size,0);
    const demand=Math.round(definition.demand*(generalDemand/650)*(id==='postgraduate'?Math.min(1.5,.8+state.publications*.03):1));
    const seats=readiness(state,definition)?0:Math.max(0,Math.min(remaining,definition.seats-continuing));
    const offered=Math.min(demand,Math.ceil(seats/yieldRate)),accepted=Math.min(seats,Math.floor(offered*yieldRate));
    streams.push({id,applicants:demand,offered,accepted});remaining-=accepted;
  }
  const offered=Math.min(generalDemand,Math.ceil(remaining/yieldRate));
  streams.push({id:'general',applicants:generalDemand,offered,accepted:Math.min(remaining,Math.floor(offered*yieldRate))});
  const sum=key=>streams.reduce((n,stream)=>n+stream[key],0);
  return {streams,applicants:sum('applicants'),offered:sum('offered'),canAdmit:sum('accepted')};
}
