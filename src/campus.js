import { project, midpoint, inside, extent, distance, nearestOnSegment } from './geography.js';

const catalog = [
  [403039202,'A','Heritage Hall','teaching',170,'Foundation teaching, admissions and UTAR Gallery.'],
  [403039199,'B','Learning Complex I','teaching',350,'Tutorial rooms and lecture spaces.'],
  [403039194,'C','Student Pavilion I','services',520,'Cafeteria, student affairs, wellness and gym.'],
  [225248501,'D','Faculty of Science','teaching',385,'Teaching laboratories, lecture theatres and faculty offices.'],
  [403035174,'E','Faculty of Engineering & Green Technology','teaching',420,'Engineering labs, lecture theatres and offices.'],
  [403035172,'F','University Administration Block','administration',175,'Finance, registrar, university leadership and HR.'],
  [403035173,'G','UTAR Library','services',460,'Library collections, study space and café.'],
  [403033920,'H','Faculty of Business and Finance','teaching',440,'Business and finance teaching and staff offices.'],
  [403033921,'I','Lecture Complex I','teaching',285,'Lecture rooms and shared classrooms.'],
  [403033919,'J','Engineering Workshop','workshop',85,'Teaching workshop and practical training rooms.'],
  [403049574,'K','Student Pavilion II','services',260,'Cafeteria and staff lounge.'],
  [403049587,'L','Lecture Complex II','teaching',330,'Shared lecture and tutorial rooms.'],
  [403049582,'M','Dewan Tun Dr Ling Liong Sik','hall',900,'Main university auditorium and ceremony venue.'],
  [503895365,'N','Faculty of ICT & IPSR Labs','teaching',340,'Computing teaching and research laboratories.'],
  [403049575,'O','Faculty of Arts & Social Science / ICS','teaching',340,'Arts, social science and Chinese studies.'],
  [403049579,'SC','Sports Complex','sport',300,'Playing fields, courts and spectator facilities.'],
  [1067475795,'MED','UTAR Hospital','medical',140,'Medical centre and training landmark west of the campus.'],
  [691377824,'UNI','UniSuites Kampar','housing',420,'Student accommodation in Kampar New Town.'],
  [503895362,'J2','Engineering Workshop Annex','workshop',45,'Workshop support and practical facilities.']
];
const lodging = [
  [702659940,'WV','Westlake Villas','housing',430,'Student apartments near Jalan Batu Sinar.'],
  [702659939,'WC','Kampus West City','housing',330,'Student condominium on the southwest approach.'],
  [547215594,'LC','Lake Campus Condominium','housing',220,'Student accommodation near the east side of West Lake.']
];
export const siteDefinitions = [
  ['north','North campus reserve',101.13995,4.34366,290,175],
  ['west','Northwest campus reserve',101.13390,4.34330,170,130],
  ['south','Westlake reserve',101.13205,4.33070,190,135],
  ['villas','Villas reserve',101.13100,4.32644,160,145]
].map(([id,name,lon,lat,width,depth])=>({id,name,center:project(lon,lat),width,depth}));
export const options = {
  services:{name:'Student Commons',code:'NEW',width:32,depth:24,height:9,capacity:180,cost:315000,upkeep:190,days:4,description:'Dining and student support for 540 more enrolled students.'},
  research:{name:'Research Institute',code:'NEW',width:39,depth:26,height:14,capacity:14,cost:490000,upkeep:330,days:6,description:'Fourteen research workstations for faculty with funded research time.'},
  housing:{name:'Student Residence',code:'NEW',width:34,depth:22,height:17,capacity:380,cost:420000,upkeep:220,days:5,description:'An additional residence for students who need accommodation.'},
  teaching:{name:'Teaching Centre',code:'NEW',width:43,depth:27,height:13,capacity:360,cost:550000,upkeep:285,days:6,description:'Additional teaching space for future intakes.'}
};
export const rectangle = ([x,z],width,depth) => [[x-width/2,z-depth/2],[x+width/2,z-depth/2],[x+width/2,z+depth/2],[x-width/2,z+depth/2]];
// Game-only sidewalk connecting the condo access roads to the mapped arterial.
export const plannedWalkway = {nodes:[5283864604,2283315243],points:[[-1072.3,1220.2],[-1084.8,1182.2]],type:'footway'};
const footprintCenter=ring=>{const [a,b,c,d]=extent(ring);return [(a+c)/2,(b+d)/2];};
export function campusObjects(map) {
  const out = [];
  function add([id,code,name,type,capacity,description],ring,levels) {
    if(!ring) throw new Error('Missing campus geometry: '+id);
    const center=footprintCenter(ring);
    out.push({id:String(id),code,name,type,capacity,description,ring,center,
      height:Math.max(5,levels*3.7),upkeep:Math.round(25+capacity*.38),condition:78+Number(id)%19});
  }
  for(const row of catalog){
    const feature=map.buildings.find(b=>b.id===row[0]);
    add(row,feature?.ring, Number(feature?.['building:levels'])||3);
  }
  for(const row of lodging){
    const area=map.boundaries.find(b=>b.id===row[0]);
    const p=footprintCenter(area.ring);
    const actual=map.buildings.filter(b=>inside(midpoint(b.ring),area.ring)).sort((a,b)=>{
      const size=f=>{const [l,t,r,d]=extent(f.ring);return (r-l)*(d-t);};
      return size(b)-size(a);
    })[0];
    add(row,actual?.ring||rectangle(p,45,21),Number(actual?.['building:levels'])||7);
    out.at(-1).reference=actual?'Mapped footprint':'Approximate building within mapped complex';
    if(actual) out.at(-1).sourceBuilding=actual.id;
  }
  const westlake=project(101.13587,4.32985);
  const homes=map.buildings.filter(b=>['house','terrace','residential'].includes(b.type)&&distance(midpoint(b.ring),westlake)<340)
    .sort((a,b)=>distance(midpoint(a.ring),westlake)-distance(midpoint(b.ring),westlake));
  add([-1,'WH','Westlake Homes','housing',512,'Danish House student accommodation district in Bandar Barat.'],
    homes[0]?.ring||rectangle(westlake,34,19),2);
  out.at(-1).condition=89;
  out.at(-1).sourceBuilding=homes[0]?.id;
  out.at(-1).reference='Representative district building';
  const gates=[
    ['east','EG','East Gate',map.points.find(p=>p.id===4054228777).point],
    ['south','SG','South Gate',project(101.13518,4.33538)]
  ];
  for(const [id,code,name,center] of gates) out.push({id,code,name,center,ring:rectangle(center,8,5),type:'gate',height:4,capacity:0,upkeep:28,condition:94,description:'Campus access and security checkpoint.',reference:'Stylised checkpoint'});
  return out;
}

export const campusBoundary=map=>map.boundaries.find(area=>area.id===403049605)?.ring??[];
export function accessLink(map,buildings,type,p){
  const {width,depth}=options[type],candidates=[];
  for(const road of [...map.roads,plannedWalkway]){
    if(road.bridge||road.foot==='no'||(['private','no'].includes(road.access)&&road.foot!=='yes')||['primary','primary_link','steps'].includes(road.type))continue;
    for(let i=1;i<road.points.length;i++){
      const q=nearestOnSegment(p,road.points[i-1],road.points[i]);
      const door=[Math.max(p[0]-width/2,Math.min(q[0],p[0]+width/2)),Math.max(p[1]-depth/2,Math.min(q[1],p[1]+depth/2))];
      candidates.push({road:q,door,nodes:road.nodes.slice(i-1,i+1),roadType:road.type,length:distance(q,door)});
    }
  }
  const cleared=new Set(buildings.filter(b=>b.stage==='demolished').map(b=>Number(b.sourceBuilding??b.id)));
  const blockers=[...map.water,...map.areas.filter(a=>['wetland','pitch','sports_centre'].includes(a.kind)),
    ...map.buildings.filter(b=>!cleared.has(b.id)),...buildings.filter(b=>b.stage!=='demolished')];
  for(const c of candidates.sort((a,b)=>a.length-b.length)){
    const dx=(c.door[0]-c.road[0])/Math.max(.01,c.length),dz=(c.door[1]-c.road[1])/Math.max(.01,c.length);
    const corridor=[-1,0,1].map(k=>[c.road,c.door].map(([x,z])=>[x-dz*k*1.6,z+dx*k*1.6]));
    if(!blockers.some(b=>corridor.some(([a,d])=>segmentsCrossBox(a,d,b.ring,inside))))return c;
  }
  return null;
}
export function restoreAccessLinks(map,buildings){
  for(const item of buildings){
    if(item.code!=='NEW'||!Object.hasOwn(options,item.type)||item.stage==='demolished')continue;
    const link=item.accessLink;
    if(!link){
      item.accessLink=accessLink(map,buildings.filter(other=>other!==item),item.type,item.center);
    }else if(!link.roadType){
      const [a,b]=link.nodes;
      const source=[...map.roads,plannedWalkway].find(road=>road.nodes.some((n,i)=>n===a&&road.nodes[i+1]===b));
      if(source)link.roadType=source.type;
    }
  }
}
export function placement(map, height, buildings, type, p, cash) {
  const target=options[type];
  if(!target) return 'Choose a building first.';
  const ring=rectangle(p,target.width+6,target.depth+6);
  const [l,t,r,b]=extent(ring);
  const inReserve=siteDefinitions.some(({center:[x,z],width,depth})=>l>=x-width/2&&r<=x+width/2&&t>=z-depth/2&&b<=z+depth/2);
  const reclaimed=buildings.some(item=>item.stage==='demolished'&&inside(p,item.ring)&&ring.every(q=>inside(q,item.ring)));
  const boundary=campusBoundary(map);
  const onCampus=ring.every(q=>inside(q,boundary))&&!boundary.some((a,i)=>ring.some((c,j)=>segmentsCross(a,boundary[(i+1)%boundary.length],c,ring[(j+1)%4])));
  if(!onCampus&&!inReserve&&!reclaimed)return 'The entire building must fit on campus, in a reserve or on a cleared site.';
  const probes=[p,...ring,...ring.map((a,i)=>midpoint([a,ring[(i+1)%ring.length]]))];
  const intersects=other=>{
    const [x,z,right,base]=extent(other);
    return right>l&&x<r&&base>t&&z<b &&
      (probes.some(q=>inside(q,other))||other.some(q=>inside(q,ring))||
       other.some((a,i)=>ring.some((c,j)=>segmentsCross(a,other[(i+1)%other.length],c,ring[(j+1)%ring.length]))));
  };
  if(map.water.some(a=>intersects(a.ring))) return 'Protected shoreline or water.';
  if(map.areas.some(a=>['pitch','parking','garden','park','wetland','sports_centre'].includes(a.kind)&&intersects(a.ring))) return 'A mapped facility or green space occupies this land.';
  const cleared = new Set(buildings.filter(item=>item.stage==='demolished').map(item=>Number(item.sourceBuilding??item.id)));
  if(buildings.some(a=>a.stage!=='demolished'&&intersects(a.ring))||map.buildings.some(a=>!cleared.has(a.id)&&intersects(a.ring))) return 'Another building occupies this land.';
  const ground=probes.map(q=>height(...q));
  if(Math.max(...ground)-Math.min(...ground)>4.5) return 'The ground is too steep for this building.';
  if(buildings.some(b=>b.stage!=='demolished'&&b.accessLink&&segmentsCrossBox(b.accessLink.road,b.accessLink.door,ring,inside)))return 'Keep the building access road clear.';
  for(const road of [...map.roads,plannedWalkway]){
    for(let i=1;i<road.points.length;i++){
      const a=road.points[i-1], b=road.points[i];
      if(segmentsCrossBox(a,b,ring,inside)) return 'Keep the existing road or path clear.';

    }
  }
  if(!accessLink(map,buildings,type,p))return 'No clear access route reaches this footprint.';
  if(cash<target.cost) return 'The university cannot afford this building.';
  return '';
}
function segmentsCross(a,b,c,d) {
  const cross=(p,q,r)=>(q[0]-p[0])*(r[1]-p[1])-(q[1]-p[1])*(r[0]-p[0]);
  return cross(a,b,c)*cross(a,b,d)<0&&cross(c,d,a)*cross(c,d,b)<0;
}
function segmentsCrossBox(a,b,ring,contains) {
  return contains(a,ring)||contains(b,ring)||ring.some((c,i)=>segmentsCross(a,b,c,ring[(i+1)%ring.length]));
}
