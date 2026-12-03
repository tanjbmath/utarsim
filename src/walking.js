import { distance, nearestOnSegment, extent, inside } from './geography.js';
import { plannedWalkway } from './campus.js';

export function navigation(map,buildings=[]) {
  const graph=new Map(), segments=[];
  const node=(id,p)=>{
    if(!graph.has(id)) graph.set(id,{p,edges:[]});
    return graph.get(id);
  };
  for(const road of map.compact?map.roads:[...map.roads,plannedWalkway]) {
    if(road.foot==='no'||(['private','no'].includes(road.access)&&road.foot!=='yes')||['primary','primary_link'].includes(road.type)) continue;
    for(let i=1;i<road.nodes.length;i++){
      const a=road.nodes[i-1], b=road.nodes[i], p=road.points[i-1], q=road.points[i];
      const cost=distance(p,q), bias=['campus_walk','footway','path','pedestrian','steps'].includes(road.type)?1:1.25;
      if(cost===0) continue;
      node(a,p).edges.push([b,cost*bias]);node(b,q).edges.push([a,cost*bias]);segments.push({a,b,p,q});
    }
  }
  const water=map.water.map(a=>({...a,box:extent(a.ring)}));
  const traversable=(a,b)=>[.25,.5,.75].every(f=>{
    const p=[a[0]*(1-f)+b[0]*f,a[1]*(1-f)+b[1]*f];
    return !water.some(({ring,holes,box:[l,t,r,d]})=>p[0]>l&&p[0]<r&&p[1]>t&&p[1]<d&&inside(p,ring)&&!holes.some(h=>inside(p,h)));
  });
  const access=new Map();
  const projects=(object)=>{
    if(access.has(object.id))return access.get(object.id);
    const entrance=map.entrances?.get(object.id);
    if(entrance){
      const {node,point}=entrance;
      const result=[{a:node,b:node,projection:point,door:point,cost:0}];
      access.set(object.id,result);
      return result;
    }
    const max=110;
    const candidates=[];
    for(const s of segments){
      if(map.compact&&!map.connectedNodes.has(s.a))continue;
      const q=nearestOnSegment(object.center,s.p,s.q);
      if(distance(q,object.center)>max) continue;
      let best=Infinity, door;
      for(let i=0;i<object.ring.length;i++){
        const p=nearestOnSegment(q,object.ring[i],object.ring[(i+1)%object.ring.length]), d=distance(p,q);
        if(d<best){best=d;door=p;}
      }
      const clear=map.compact?buildings.every(building=>building.id===object.id||
        ![.1,.25,.5,.75,.9].some(f=>inside([door[0]*(1-f)+q[0]*f,door[1]*(1-f)+q[1]*f],building.ring))):true;
      if(best<max&&clear&&traversable(door,q)) candidates.push({...s,projection:q,door,cost:best});
    }
    const nearest=candidates.sort((a,b)=>a.cost-b.cost).slice(0,map.compact?1:14);
    access.set(object.id,nearest);
    return nearest;
  };
  const cached=new Map();
  function route(from,to) {
    const key=from.id+'>'+to.id;
    if(cached.has(key)) return cached.get(key);
    const sources=projects(from), ends=projects(to), pathCost=new Map(), previous=new Map(), starters=new Map();
    if(!sources.length||!ends.length) {cached.set(key,null);return null;}
    const heap=[];
    const insert=(id,cost)=>{
      let i=heap.length;
      heap.push([id,cost]);
      while(i>0){const p=(i-1)>>1;if(heap[p][1]<=cost)break;heap[i]=heap[p];i=p;}
      heap[i]=[id,cost];
    };
    const pop=()=>{
      const top=heap[0], tail=heap.pop();
      if(heap.length){
        let i=0;
        while(i*2+1<heap.length){
          const a=i*2+1,b=a+1,c=b<heap.length&&heap[b][1]<heap[a][1]?b:a;
          if(heap[c][1]>=tail[1])break;
          heap[i]=heap[c];i=c;
        }
        heap[i]=tail;
      }
      return top;
    };
    const relax=(id,cost,prev,start)=>{
      if(cost>=(pathCost.get(id)??Infinity)) return;
      pathCost.set(id,cost);
      if(prev!==undefined) previous.set(id,prev);else previous.delete(id);
      if(start)starters.set(id,start);
      insert(id,cost);
    };
    const finish=new Map();
    for(const p of ends) for(const id of [p.a,p.b]){
      const cost=distance(graph.get(id).p,p.projection)+p.cost*2.2;
      if(cost<(finish.get(id)?.cost??Infinity))finish.set(id,{cost,p});
    }
    for(const p of sources) for(const id of [p.a,p.b])
      relax(id,distance(graph.get(id).p,p.projection)+p.cost*2.2,undefined,p);
    let best, cost=Infinity;
    while(heap.length){
      const [id,d]=pop();
      if(d!==pathCost.get(id))continue;
      if(d>cost)break;
      if(finish.has(id)&&d+finish.get(id).cost<cost){best=id;cost=d+finish.get(id).cost;}
      for(const [next,weight] of graph.get(id).edges)relax(next,d+weight,id);
    }
    if(best===undefined){cached.set(key,null);return null;}
    const end=finish.get(best).p;
    const points=[end.door,end.projection];
    let id=best;
    for(;;){
      points.push(graph.get(id).p);
      if(!previous.has(id))break;
      id=previous.get(id);
    }
    const start=starters.get(id);
    points.push(start.projection,start.door);
    points.reverse();
    const distinct=points.filter((p,i)=>i===0||distance(p,points[i-1])>.001);
    const length=[0];
    for(let i=1;i<distinct.length;i++)length.push(length.at(-1)+distance(distinct[i-1],distinct[i]));
    const result=distinct.length>1?{points:distinct,length,metres:length.at(-1)}:null;
    cached.set(key,result);
    return result;
  }
  return {route, entrance:object=>projects(object)[0]?.door,
    approach:object=>projects(object).map(({door,projection})=>[door,projection])[0]};
}

export function onRoute(route, progress) {
  const target=route.metres*Math.max(0,Math.min(1,progress));
  let a=0,b=route.length.length-1;
  while(b-a>1){const m=(a+b)>>1;if(route.length[m]<target)a=m;else b=m;}
  const t=(target-route.length[a])/Math.max(.0001,route.length[b]-route.length[a]);
  const p=route.points[a],q=route.points[b];
  return [p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t,Math.atan2(q[0]-p[0],q[1]-p[1])];
}
