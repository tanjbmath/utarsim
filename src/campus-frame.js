import { elevationSampler, extent } from './geography.js';
import { campusRoads } from './campus-roads.js';

// Aligned to the supplied view, in the existing metre projection.
export const campusFrame = {center:[-98,92], yaw:-.51, halfWidth:810, halfDepth:925};
const cosine = Math.cos(campusFrame.yaw), sine = Math.sin(campusFrame.yaw);

export function framePoint([x,z]) {
  const dx=x-campusFrame.center[0], dz=z-campusFrame.center[1];
  return [dx*cosine-dz*sine,dx*sine+dz*cosine];
}

export function worldPoint([u,v]) {
  return [campusFrame.center[0]+u*cosine+v*sine,campusFrame.center[1]-u*sine+v*cosine];
}

export function inCampus(point,margin=0) {
  const [u,v]=framePoint(point);
  return Math.abs(u)<=campusFrame.halfWidth-margin && Math.abs(v)<=campusFrame.halfDepth-margin;
}

export const campusOutline = [[-1,-1],[1,-1],[1,1],[-1,1]].map(([x,z])=>
  worldPoint([x*campusFrame.halfWidth,z*campusFrame.halfDepth]));

function trimRoad(road) {
  const result=[];
  let piece;
  for(let i=1;i<road.points.length;i++){
    const a=road.points[i-1], b=road.points[i], start=framePoint(a), end=framePoint(b);
    let entry=0, exit=1;
    for(const [axis,limit] of [campusFrame.halfWidth,campusFrame.halfDepth].entries()){
      const change=end[axis]-start[axis];
      if(change===0){
        if(Math.abs(start[axis])>limit)entry=Infinity;
        continue;
      }
      const limits=[(-limit-start[axis])/change,(limit-start[axis])/change];
      entry=Math.max(entry,Math.min(...limits));
      exit=Math.min(exit,Math.max(...limits));
    }
    if(entry>=exit){piece=null;continue;}
    const along=f=>[a[0]+(b[0]-a[0])*f,a[1]+(b[1]-a[1])*f];
    if(!piece||entry>0){
      piece={...road,points:[entry===0?a:along(entry)],nodes:[entry===0?road.nodes[i-1]:`edge-${road.id}-${i}-in`]};
      result.push(piece);
    }
    piece.points.push(exit===1?b:along(exit));
    piece.nodes.push(exit===1?road.nodes[i]:`edge-${road.id}-${i}-out`);
    if(exit<1)piece=null;
  }
  return result;
}

export function compactCampus(map,terrain,buildings) {
  const frame=extent(campusOutline);
  const [l,t,r,b]=frame;
  const intersects=ring=>{
    const [a,c,d,e]=extent(ring);
    return d>=l&&a<=r&&e>=t&&c<=b;
  };
  const sourceHeight=elevationSampler(terrain);
  const water=map.water.filter(a=>intersects(a.ring)).map(body=>{
    const samples=body.ring.map(point=>sourceHeight(...point)).sort((a,b)=>a-b);
    return {...body,level:samples[Math.floor(samples.length*(body.pool?.5:.18))]+(body.pool?.25:.28)};
  });
  const cropped={...map,compact:true,roads:map.roads.flatMap(trimRoad),buildings:[],
    areas:map.areas.filter(a=>a.kind!=='parking'&&intersects(a.ring)),
    boundaries:map.boundaries.filter(a=>intersects(a.ring)),water,
    points:map.points.filter(p=>inCampus(p.point))};
  const [left,top,right,bottom]=terrain.frame;
  const xStep=(right-left)/(terrain.cols-1), zStep=(bottom-top)/(terrain.rows-1);
  const i0=Math.floor((l-left)/xStep), i1=Math.ceil((r-left)/xStep);
  const j0=Math.floor((t-top)/zStep), j1=Math.ceil((b-top)/zStep);
  const cols=i1-i0+1, rows=j1-j0+1;
  return {
    map:{...cropped,...campusRoads(cropped,buildings,map.areas.filter(area=>area.kind.includes('parking')))},
    terrain:{frame:[left+i0*xStep,top+j0*zStep,left+i1*xStep,top+j1*zStep],cols,rows,
      heights:Array.from({length:rows*cols},(_,i)=>terrain.heights[(j0+Math.floor(i/cols))*terrain.cols+i0+i%cols])},
  };
}
