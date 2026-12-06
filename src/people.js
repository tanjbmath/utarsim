import { DAY, HOUR } from './simulation.js';

export const roles = {
  student:{label:'Student',color:0xefae56},
  lecturer:{label:'Lecturer',color:0x79cbed},
  administrator:{label:'Administrative staff',color:0xc9a4e7},
  service:{label:'Service worker',color:0x74d5a2},
  visitor:{label:'Visitor',color:0xed9d98}
};
const names=['Aina','Jia Yi','Arun','Mei Lin','Daniel','Farah','Wei Jian','Nadia','Sofia','Ravi','Amir','Chloe','Jun Hao','Maya','Sarah','Haziq','Ken','Priya','Alicia','Irfan'];
export function personName({role,index}){
  const offset=Object.keys(roles).indexOf(role)*3;
  const initial=String.fromCharCode(65+(index*7+offset)%26);
  return names[(index+offset)%names.length]+' '+initial+'.';
}
const minute=(hour,mins=0)=>hour*HOUR+mins;
const mix=index=>((index*421+179)%997)/997;
const choose=(items,index)=>items[index%items.length];
const students=state=>state.cohorts.reduce((n,c)=>n+c.size,0);
export const movementKey=state=>[
  students(state),state.faculty,state.policy.research,state.cycleFleet,...state.objects.filter(b=>b.stage==='operational').map(b=>b.id+':'+b.capacity)
].join('/');

export function movementPlan(state,navigation){
  const buildings=state.objects.filter(b=>b.stage==='operational');
  const of=type=>buildings.filter(b=>b.type===type);
  const named=code=>buildings.find(b=>b.code===code);
  const gates=of('gate'), housing=of('housing'), teaching=of('teaching');
  const pavilions=of('services').filter(b=>b.code!=='G'), library=named('G');
  const offices=of('administration'), workshops=of('workshop'), halls=of('hall');
  const trips=[];
  function person(role,index,agenda){
    let ready=0, current;
    const loan=role==='student'&&index<Math.floor(state.cycleFleet/17);
    let parkedAt=loan?agenda[0][0]:null;
    for(const [requestedOrigin,to,at,activity] of agenda){
      const from=current??requestedOrigin;
      if(!from||!to||from===to) continue;
      const cycleRoute=parkedAt===from?navigation.bicycleRoute(from,to):null;
      const riding=cycleRoute&&cycleRoute.bikeMetres>180;
      const route=riding?cycleRoute:navigation.route(from,to);
      if(!route||route.metres<5)continue;
      const start=Math.max(at,ready), speed=60+mix(index+5)*23;
      const end=start+(riding?route.effort.at(-1):route.metres)/speed;
      if(end>=DAY) break;
      const mode=riding?'Cycling':'Walking';
      if(riding)parkedAt=to;
      trips.push({id:role+'-'+index,role,index,from,to,mode,activity:riding?activity.replace('Walking','Cycling'):activity,route,start,end});
      current=to;
      ready=end+12;
    }
  }
  const studentCount=Math.min(168,Math.ceil(students(state)/17));
  const housed=housing.flatMap(home=>Array.from({length:Math.max(1,Math.ceil(home.capacity/45))},()=>home));
  for(let i=0;i<studentCount;i++){
    const home=(i%8>=5?choose(gates,i):choose(housed,i*13))??choose(gates,i);
    const lesson=choose(teaching,i), next=choose(teaching,i+2+Math.floor(i/4)%5);
    const cafe=choose(pavilions,i+Math.floor(i/5));
    const jitter=mix(i+1), study=i%3===0?library:next;
    person('student',i,[
      [home,lesson,minute(6,52)+jitter*84,'Walking to class'],
      [lesson,next,minute(9,38)+jitter*43,'Changing classes'],
      [next,cafe,minute(11,35)+jitter*51,'Heading to lunch'],
      [cafe,study,minute(12,51)+jitter*52,study===library?'Going to the library':'Returning to class'],
      [study,next,minute(14,34)+jitter*35,'Heading to an afternoon class'],
      [next,home,minute(16,8)+jitter*109,'Heading home']
    ]);
  }
  for(let i=0;i<Math.min(36,Math.ceil(state.faculty/7));i++){
    const gate=choose(gates,i), classroom=choose(teaching,i), office=choose(offices,i), cafe=choose(pavilions,i);
    const jitter=mix(i+40), researchDay=i%4<state.policy.research;
    const lab=choose([...of('research'),named('D'),named('N')].filter(Boolean),i);
    person('lecturer',i,[
      [gate,i%4===0?office:classroom,minute(7)+jitter*72,'Arriving for work'],
      [office,classroom,minute(8,43)+jitter*53,'Walking to teach'],
      [classroom,cafe,minute(12,1)+jitter*58,'Heading to lunch'],
      [cafe,researchDay&&lab?lab:classroom,minute(13,20)+jitter*41,researchDay&&lab?'Going to the research lab':'Returning to the faculty'],
      [classroom,gate,minute(16,46)+jitter*70,'Leaving campus']
    ]);
  }
  for(let i=0;i<Math.min(12,Math.ceil(state.faculty/20));i++){
    const gate=choose(gates,i), office=choose(offices,i), cafe=choose(pavilions,i), jitter=mix(i+80);
    person('administrator',i,[
      [gate,office,minute(7,9)+jitter*50,'Walking to the administration block'],
      [office,cafe,minute(12,9)+jitter*48,'Heading to lunch'],
      [cafe,office,minute(13,19)+jitter*33,'Returning to the office'],
      [office,gate,minute(17)+jitter*38,'Leaving campus']
    ]);
  }
  for(let i=0;i<Math.min(14,workshops.length*6);i++){
    const gate=choose(gates,i), shop=choose(workshops,i), stop=choose([...pavilions,...teaching],i);
    const jitter=mix(i+120);
    person('service',i,[
      [gate,shop,minute(6,58)+jitter*39,'Reporting to the workshop'],
      [shop,stop,minute(9,7)+jitter*98,'Walking to a maintenance call'],
      [stop,shop,minute(14,10)+jitter*74,'Returning to the workshop'],
      [shop,gate,minute(16,22)+jitter*60,'Leaving campus']
    ]);
  }
  for(let i=0;i<Math.min(12,Math.ceil(studentCount/13));i++){
    const gate=choose(gates,i), destination=choose([library,...halls,...pavilions].filter(Boolean),i);
    const jitter=mix(i+160);
    person('visitor',i,[
      [gate,destination,minute(9,8)+jitter*161,'Visiting a campus facility'],
      [destination,gate,minute(12,54)+jitter*114,'Walking back to the gate']
    ]);
  }
  return trips;
}

export function activeWalkers(trips,minuteOfSimulation){
  const time=minuteOfSimulation%DAY;
  return trips.filter(t=>time>=t.start&&time<t.end).map(t=>{
    const fraction=(time-t.start)/(t.end-t.start);
    let progress=fraction,mode=t.mode;
    if(t.mode==='Cycling'){
      const {effort,length,metres,rideable}=t.route,at=fraction*effort.at(-1);
      let lo=0,hi=effort.length-1;
      while(hi-lo>1){const mid=(lo+hi)>>1;if(effort[mid]<=at)lo=mid;else hi=mid;}
      const within=(at-effort[lo])/Math.max(.0001,effort[hi]-effort[lo]);
      progress=(length[lo]+within*(length[hi]-length[lo]))/metres;
      if(!rideable[lo])mode='Walking bicycle';
    }
    return {...t,mode,progress,minutes:Math.ceil(t.end-time)};
  });
}
