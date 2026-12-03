import { distance, extent, inside, nearestOnSegment } from './geography.js';

const throughRoad=new Set(['tertiary','tertiary_link','unclassified','residential','cycleway','service']);
const path=new Set(['footway','path','steps']);

function hitsBox(a,b,[left,top,right,bottom]) {
  let first=0,last=1;
  for(const [axis,min,max] of [[0,left,right],[1,top,bottom]]){
    const delta=b[axis]-a[axis];
    if(delta===0){
      if(a[axis]<min||a[axis]>max)return false;
      continue;
    }
    const lo=(min-a[axis])/delta, hi=(max-a[axis])/delta;
    first=Math.max(first,Math.min(lo,hi));
    last=Math.min(last,Math.max(lo,hi));
  }
  return first<last;
}

export function campusRoads(map,buildings,parking=[]) {
  const water=map.water.map(body=>({...body,box:extent(body.ring)}));
  const footprints=buildings.map(building=>({...building,box:extent(building.ring)}));
  const obstacles=(a,b,except)=>footprints.some(({id,box})=>id!==except&&hitsBox(a,b,box));
  const dry=(a,b)=>{
    const count=Math.max(1,Math.ceil(distance(a,b)/3));
    for(let i=0;i<=count;i++){
      const point=a.map((value,j)=>value+(b[j]-value)*i/count);
      if(water.some(w=>point[0]>w.box[0]&&point[0]<w.box[2]&&point[1]>w.box[1]&&point[1]<w.box[3]&&
        inside(point,w.ring)&&!w.holes.some(hole=>inside(point,hole))))return false;
    }
    return true;
  };
  const roads=[];
  for(const way of map.roads){
    const length=way.points.slice(1).reduce((total,p,i)=>total+distance(p,way.points[i]),0);
    if(!throughRoad.has(way.type)&&!path.has(way.type))continue;
    if(way.type==='service'&&(length<24||parking.some(area=>way.points.every(point=>inside(point,area.ring)))))continue;
    if(way.foot==='no'||(['no','private'].includes(way.access)&&way.foot!=='yes'))continue;
    let piece;
    for(let i=1;i<way.points.length;i++){
      const a=way.points[i-1],b=way.points[i];
      if(obstacles(a,b)){piece=null;continue;}
      if(!piece){
        piece={...way,points:[a],nodes:[way.nodes[i-1]]};
        roads.push(piece);
      }
      piece.points.push(b);
      piece.nodes.push(way.nodes[i]);
    }
  }
  const adjacency=new Map();
  for(const {nodes} of roads)for(let i=1;i<nodes.length;i++){
    const a=nodes[i-1],b=nodes[i];
    if(!adjacency.has(a))adjacency.set(a,[]);
    if(!adjacency.has(b))adjacency.set(b,[]);
    adjacency.get(a).push(b);adjacency.get(b).push(a);
  }
  const seen=new Set();
  let connected=new Set();
  for(const start of adjacency.keys()){
    if(seen.has(start))continue;
    const group=new Set([start]);
    for(const node of group)for(const neighbour of adjacency.get(node))group.add(neighbour);
    for(const node of group)seen.add(node);
    if(group.size>connected.size)connected=group;
  }
  const segments=roads.filter(road=>connected.has(road.nodes[0])).flatMap(road=>
    road.points.slice(1).map((b,i)=>({road,i,a:road.points[i],b,connections:[]})));
  const entrances=new Map(), paths=[];
  for(const building of buildings){
    const [l,t,r,d]=extent(building.ring), [x,z]=building.center;
    const doors=[[x,t],[r,z],[x,d],[l,z]];
    let best;
    for(const segment of segments){
      if(distance(building.center,nearestOnSegment(building.center,segment.a,segment.b))>136)continue;
      for(const door of doors){
        const q=nearestOnSegment(door,segment.a,segment.b);
        const length=distance(door,q);
        const sameSide=(door[0]===l&&q[0]<=l)||(door[0]===r&&q[0]>=r)||(door[1]===t&&q[1]<=t)||(door[1]===d&&q[1]>=d);
        if(!sameSide||length>112||length>=(best?.length??Infinity)||obstacles(door,q,building.id)||!dry(door,q))continue;
        best={segment,door,q,length};
      }
    }
    if(!best)continue;
    const {segment,door,q}=best;
    const node=distance(q,segment.a)<.01?segment.road.nodes[segment.i]:distance(q,segment.b)<.01?
      segment.road.nodes[segment.i+1]:'campus-junction-'+building.id;
    if(typeof node==='string'&&node.startsWith('campus-junction-'))segment.connections.push({node,q});
    const entrance='entrance-'+building.id;
    connected.add(node);connected.add(entrance);
    entrances.set(building.id,{point:door,node:entrance});
    paths.push({id:entrance,type:'campus_walk',nodes:[entrance,node],points:[door,q]});
  }
  for(const segment of segments.reverse())if(segment.connections.length){
    const insert=segment.connections.sort((a,b)=>distance(segment.a,a.q)-distance(segment.a,b.q));
    segment.road.nodes.splice(segment.i+1,0,...insert.map(item=>item.node));
    segment.road.points.splice(segment.i+1,0,...insert.map(item=>item.q));
  }
  return {roads:[...roads,...paths],entrances,connectedNodes:connected};
}
