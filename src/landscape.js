import * as T from 'three';
import { distance, extent, inside, nearestOnSegment } from './geography.js';
import { parkVehicles, parkingLayout, vehicleGeometry } from './parking.js';
import { rectangle, siteDefinitions } from './campus.js';

const random=n=>{const x=Math.sin(n*41.73+4.61)*43758.5;return x-Math.floor(x);};
const bounded=area=>({...area,bounds:extent(area.ring)});
const contains=({ring,bounds:[l,t,r,b],holes=[]},p)=>p[0]>=l&&p[0]<=r&&p[1]>=t&&p[1]<=b&&inside(p,ring)&&!holes.some(h=>inside(p,h));
const leaves=[0x589660,0x74a959,0x68a271,0x8bb165,0x417f60,0x629c54];


// Original low-poly planting and parked-car scenery, clipped to mapped land use.
export function campusPlanting(layer,map,height,vehicles){
  const solid=[...map.buildings,...map.water,...map.areas.filter(a=>['pitch','parking'].includes(a.kind)),
    ...siteDefinitions.map(s=>({ring:rectangle(s.center,s.width+10,s.depth+10)}))].map(bounded);
  const roads=map.roads.flatMap(road=>road.points.slice(1).map((b,i)=>{
    const a=road.points[i],w=['primary','secondary','tertiary'].includes(road.type)?5.5:['residential','unclassified'].includes(road.type)?3.8:2;
    return {a,b,w,l:Math.min(a[0],b[0])-w,r:Math.max(a[0],b[0])+w,t:Math.min(a[1],b[1])-w,d:Math.max(a[1],b[1])+w};
  }));
  const buckets=new Map(),cellSize=40;
  for(const road of roads){
    for(let x=Math.floor(road.l/cellSize);x<=Math.floor(road.r/cellSize);x++)
      for(let z=Math.floor(road.t/cellSize);z<=Math.floor(road.d/cellSize);z++){
        const key=x+'/'+z;if(!buckets.has(key))buckets.set(key,[]);
        buckets.get(key).push(road);
      }
  }
  const onRoad=p=>(buckets.get(Math.floor(p[0]/cellSize)+'/'+Math.floor(p[1]/cellSize))??[]).some(s=>p[0]>=s.l&&p[0]<=s.r&&p[1]>=s.t&&p[1]<=s.d&&distance(nearestOnSegment(p,s.a,s.b),p)<s.w);
  const grove=new Map(), pieces={wood:[],leaf:[],shade:[]};
  function plant(x,z,id){
    const p=[x,z],cell=[Math.floor(x/8),Math.floor(z/8)],key=cell.join('/');
    if(solid.some(o=>contains(o,p))||onRoad(p))return;
    for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++){
      const other=grove.get([cell[0]+i,cell[1]+j].join('/'));
      if(other&&distance(p,other)<7)return;
    }
    grove.set(key,p);
    const y=height(x,z),h=5.6+random(id)*6.8,w=h*(.30+random(id+8)*.15);
    const tint=leaves[Math.floor(random(id+1)*leaves.length)];
    pieces.wood.push([x,y+h*.28,z,.42,h*.56,.42,0x846c4c,0]);
    pieces.shade.push([x+1.65,y+.38,z+1.25,w*1.31,.09,w*.93,0x507d56,0]);
    pieces.leaf.push([x,y+h*.73,z,w,h*.34,w*.85,tint,random(id+7)*6.28]);
    pieces.leaf.push([x+w*.42,y+h*.63,z-w*.27,w*.72,h*.23,w*.63,tint,random(id+9)*6.28]);
  }
  // Follow mapped campus streets and the lakeside walk instead of a random grid.
  const local=map.roads.filter(r=>r.points.some(([x,z])=>x>-650&&x<805&&z>-755&&z<320));
  local.forEach((road,index)=>{
    let walked=0,next=8+random(index)*12;
    for(let i=1;i<road.points.length;i++){
      const a=road.points[i-1],b=road.points[i],len=distance(a,b);
      while(next<walked+len){
        const t=(next-walked)/len,n=(next%3<1?1:-1)*(6+random(index+i)*3);
        plant(a[0]+(b[0]-a[0])*t-(b[1]-a[1])/len*n,a[1]+(b[1]-a[1])*t+(b[0]-a[0])/len*n,index*853+next);
        next+=13+random(next+index)*10;
      }
      walked+=len;
    }
  });
  for(const lake of map.water.filter(w=>w.name)){
    lake.ring.forEach(([x,z],i)=>{
      if(i%2===0)plant(x+Math.sin(i)*6,z+Math.cos(i)*6,i+101);
    });
  }
  const parkingLines=[],models=vehicles.map(vehicleGeometry);
  for(const lot of map.areas.filter(a=>a.kind==='parking')){
    const {spaces,lines}=parkingLayout(lot,onRoad);
    parkVehicles(layer,spaces,models,height);parkingLines.push(...lines);
  }
  const box=new T.BoxGeometry(1,1,1),canopy=new T.IcosahedronGeometry(1,0),oval=new T.IcosahedronGeometry(1,1);
  const tmp=new T.Object3D(),c=new T.Color();
  for(const [kind,items] of Object.entries(pieces)){
    const mesh=new T.InstancedMesh(kind==='leaf'?canopy:kind==='shade'?oval:box,
      kind==='shade'?new T.MeshBasicMaterial({transparent:true,opacity:.34,depthWrite:false}):new T.MeshLambertMaterial({flatShading:true}),items.length);
    for(const [i,[x,y,z,w,h,d,color,rotation]] of items.entries()){
      tmp.position.set(x,y,z);tmp.scale.set(w,h,d);tmp.rotation.y=rotation;tmp.updateMatrix();
      mesh.setMatrixAt(i,tmp.matrix);mesh.setColorAt(i,c.setHex(color));
    }
    mesh.castShadow=kind==='leaf'||kind==='wood';mesh.receiveShadow=kind!=='shade';
    layer.add(mesh);
  }
  return parkingLines;
}

export function lakeMaterial(pool){
  if(pool)return new T.MeshBasicMaterial({color:0x77ccca,side:T.DoubleSide});
  return new T.ShaderMaterial({
    side:T.DoubleSide,
    vertexShader:`varying vec2 lakePosition;
      void main(){lakePosition=position.xz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader:`varying vec2 lakePosition;
      void main(){
        vec2 p=lakePosition;
        float current=sin(p.x*.013+p.y*.009)*.22+sin(p.y*.032+p.x*.017)*.09;
        float wave=sin(p.y*1.9+sin(p.x*.12)*1.7+sin(p.y*.53))*sin(p.x*.41+p.y*.33);
        vec3 water=mix(vec3(.20,.55,.58),vec3(.39,.72,.67),.55+current);
        water+=smoothstep(.82,1.,wave)*.037;
        gl_FragColor=vec4(water,1.);
      }`
  });
}
