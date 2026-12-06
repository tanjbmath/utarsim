import { distance } from './geography.js';

export const roadWidths={primary:13,secondary:10,tertiary:9,tertiary_link:6.6,unclassified:7,residential:6,service:4,track:2.8,footway:1.7,path:1.6,pedestrian:3.5,steps:2,cycleway:2.4};
const footTypes=new Set(['footway','path','pedestrian','steps','cycleway']);
export function streetFinish(type){
  if(type==='cycleway')return 'cycle';
  if(type==='path')return 'sand';
  return footTypes.has(type)?'pavers':'asphalt';
}
const unit=(x,z)=>{const l=Math.hypot(x,z)||1;return [x/l,z/l];};
function sections(points){
  return points.map((p,i)=>{
    const a=points[Math.max(0,i-1)],b=points[Math.min(points.length-1,i+1)];
    const first=i?unit(p[0]-a[0],p[1]-a[1]):unit(b[0]-p[0],b[1]-p[1]);
    const last=i<points.length-1?unit(b[0]-p[0],b[1]-p[1]):first;
    const n=unit(-first[1]-last[1],first[0]+last[0]);
    const dot=Math.max(.5,-last[1]*n[0]+last[0]*n[1]);
    return {p,n:n.map(v=>v/dot)};
  });
}
function quad(out,a,b,c,d){out.push(...a,...b,...c,...c,...b,...d);}
const interpolate=(a,b,f)=>a.map((v,i)=>v+(b[i]-v)*f);

// Shared cross sections join adjacent strips on bends. Terrain is sampled
// at both edges to keep the road on the same grade as the map and travellers.
function band(out,a,b,lo,hi,height,lift){
  const world=(s,offset)=>{const x=s.p[0]+s.n[0]*offset,z=s.p[1]+s.n[1]*offset;return [x,height(x,z)+lift,z];};
  const steps=Math.max(1,Math.ceil(distance(a.p,b.p)/9));
  let left=world(a,lo),right=world(a,hi);
  for(let j=1;j<=steps;j++){
    const f=j/steps,at={p:interpolate(a.p,b.p,f),n:interpolate(a.n,b.n,f)};
    const l=world(at,lo),r=world(at,hi);
    quad(out,left,right,l,r);left=l;right=r;
  }
}
function segment(a,b,f){return {p:interpolate(a.p,b.p,f),n:interpolate(a.n,b.n,f)};}
export function streetSurfaces(roads,height){
  const result={asphalt:[],pavers:[],curbs:[],sand:[],cycle:[],white:[],crossings:[],lamps:[]};
  const nodes=new Map(),junctions=new Set();
  for(const road of roads){
    road.nodes.forEach((id,i)=>{
      if(!nodes.has(id))nodes.set(id,{road:0,walk:false});
      const n=nodes.get(id);
      if(footTypes.has(road.type))n.walk=true;
      else n.road+=i>0&&i<road.nodes.length-1?2:1;
    });
  }
  const crossed=new Set(),lamps=new Map();
  for(const road of roads){
    const width=roadWidths[road.type]??7,half=width/2,foot=footTypes.has(road.type),points=sections(road.points);
    let chain=0,nextLamp=19;
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i],len=distance(a.p,b.p);
      if(len<.01)continue;
      const idA=road.nodes[i-1],idB=road.nodes[i];
      if(foot){
        const surface=result[streetFinish(road.type)];
        band(surface,a,b,-half,half,height,.34);
      }else{
        band(result.curbs,a,b,-half-.7,half+.7,height,.245);
        band(result.asphalt,a,b,-half,half,height,.33);
        const start=nodes.get(idA).road>2?Math.min(half+1,len*.5):0;
        const end=nodes.get(idB).road>2?Math.max(len*.5,len-half-1):len;
        if(width>=6&&end>start){
          const s=segment(a,b,start/len),e=segment(a,b,end/len);
          for(const sign of [-1,1])band(result.white,s,e,sign*(half-.40)-.075,sign*(half-.40)+.075,height,.385);
          for(let d=Math.ceil((chain+start)/10)*10-chain;d+2.8<=end;d+=10)
            band(result.white,segment(a,b,d/len),segment(a,b,(d+2.8)/len),-.105,.105,height,.39);
        }
        for(const [id,at] of [[idA,a],[idB,b]]){
          if(nodes.get(id).road>2&&!junctions.has(id)){
            junctions.add(id);const [x,z]=at.p;
            for(let k=0;k<10;k++){
              const angle=k*Math.PI/5,other=(k+1)*Math.PI/5;
              const vertex=u=>{const px=x+Math.cos(u)*half,pz=z+Math.sin(u)*half;return [px,height(px,pz)+.355,pz];};
              result.asphalt.push(x,height(x,z)+.355,z,...vertex(other),...vertex(angle));
            }
          }
        }
        // A marked crossing is only drawn where a mapped walking way shares a street node.
        for(const [id,where] of [[idA,0],[idB,1]]){
          if(width<4||!nodes.get(id).walk||crossed.has(id)||len<6)continue;
          crossed.add(id);
          const f=where?Math.max(0,1-2/len):Math.min(1,2/len);
          const s=segment(a,b,Math.max(0,f-1.5/len)),e=segment(a,b,Math.min(1,f+1.5/len));
          for(let v=-half+.38;v+.45<half-.2;v+=.90)band(result.crossings,s,e,v,v+.45,height,.43);
        }
        while(nextLamp<=chain+len){
          const on=segment(a,b,(nextLamp-chain)/len);
          const x=on.p[0]+on.n[0]*(half+1.20),z=on.p[1]+on.n[1]*(half+1.20);
          const key=Math.floor(x/23)+'/'+Math.floor(z/23);
          if(width>=6&&x>-570&&x<790&&z>-740&&z<330&&!lamps.has(key)){
            lamps.set(key,true);result.lamps.push({x,z,angle:Math.atan2(on.n[1],-on.n[0])});
          }
          nextLamp+=42;
        }
      }
      chain+=len;
    }
  }
  return result;
}
