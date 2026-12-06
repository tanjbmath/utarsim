import { distance, extent, inside, midpoint, nearestOnSegment } from './geography.js';

const styles = {
  A:{wall:0xbabbbd,roof:0xc17e59,trim:0xe0e3df,glass:0x487d91,kind:'arc'},
  B:{wall:0xcbd0c5,roof:0x738f9a,trim:0xe4e9e1,glass:0x466671,kind:'fins'},
  C:{wall:0xbac7af,roof:0xab7250,trim:0xc4d5bf,glass:0x497772,kind:'pavilion'},
  D:{wall:0xc7c5b8,roof:0x688b8a,trim:0xe6e4d6,glass:0x526f76,panel:0xbc7542,kind:'lab'},
  E:{wall:0xc2c8b9,roof:0xb67454,trim:0xe4e5d2,glass:0x4a6f75,panel:0x73915f,kind:'lab'},
  F:{wall:0xd7d5c3,roof:0x728fa1,trim:0xe7e5d6,glass:0x74958b,kind:'fins'},
  G:{wall:0x8b9295,roof:0x677c7e,trim:0xe3d9c5,glass:0x477584,kind:'library'},
  H:{wall:0xbea88f,roof:0x8b7160,trim:0xe3ccb1,glass:0x47646b},
  I:{wall:0xbfc8c2,roof:0x80908b,trim:0xe1e5d9,glass:0x466673},
  J:{wall:0x9baaa6,roof:0x6f8383,trim:0xc6ceca,glass:0x3e595b,kind:'workshop'},
  J2:{wall:0xaab1a7,roof:0x687879,trim:0xc2cac1,glass:0x415d64,kind:'workshop'},
  K:{wall:0xd4c7a8,roof:0x83907c,trim:0xe3d9bc,glass:0x4c7371,kind:'pavilion'},
  L:{wall:0xc2c9ba,roof:0xb07158,trim:0xe2e9d6,glass:0x496e71,kind:'fins'},
  M:{wall:0xc6c9b5,roof:0x4a5c64,trim:0xd4d9c9,glass:0x416a74,panel:0x98564a,kind:'hall'},
  N:{wall:0xc0beb6,roof:0x87918d,trim:0xe9e4d9,glass:0x4b7478,panel:0x58788a,kind:'lab'},
  O:{wall:0xcfc4b1,roof:0x8a8278,trim:0xe8decd,glass:0x4f7077,kind:'fins'},
  SC:{wall:0xc2bea8,roof:0x708f83,trim:0xd8d4be,glass:0x52706d,kind:'sport'},
  MED:{wall:0xc3cec6,roof:0x879993,trim:0xe0e4db,glass:0x477b85,panel:0x4a817c,kind:'library'}
};
const housing={wall:0xe0bba0,roof:0xa66d57,trim:0xe6d5bc,glass:0x4c6670,kind:'housing'};
const gate={wall:0xe0dac7,roof:0x586e68,trim:0xe2dccb,glass:0x52777b,kind:'gate'};
export const architectureFor = item => styles[item.code] ?? (item.type==='housing'?housing:item.type==='gate'?gate:item.type==='research'?styles.N:item.type==='services'?styles.C:styles.B);
export const upgradeFinish={wall:0xbfcfca,trim:0x88a69e,glass:0x41838c};
export function buildingForm(item,level=item.level??1){
  const addedFloors=Math.max(0,level-1);
  const floorHeight=item.type==='sport'?2.6:item.type==='workshop'?3.1:3.65;
  const description=item.type==='sport'?'Adds a visible upper spectator level.':
    item.type==='hall'?'Adds a visible mezzanine level below the raised roof.':
    'Adds an upper storey with new windows and exterior trim.';
  return {addedFloors,floorHeight,height:item.height+addedFloors*floorHeight,description};
}

function edgesOf(ring){
  return ring.map((a,i)=>{
    const b=ring[(i+1)%ring.length], length=distance(a,b);
    if(length<.15)return null;
    const dx=(b[0]-a[0])/length,dz=(b[1]-a[1])/length,[x,z]=midpoint([a,b]);
    const sign=inside([x-dz*.3,z+dx*.3],ring)?-1:1;
    return {a,b,length,x,z,dx,dz,nx:-dz*sign,nz:dx*sign,angle:Math.atan2(-dz,dx)};
  }).filter(Boolean);
}
const nearestEdge = (edges,p) => !p?null:edges.reduce((best,edge)=>
  !best||distance(p,nearestOnSegment(p,edge.a,edge.b))<distance(p,nearestOnSegment(p,best.a,best.b))?edge:best,null);
export const entranceEdge=(item,door)=>nearestEdge(edgesOf(item.ring),door);
export function podiumHeight(item,terrain,door){
  const peak=Math.max(terrain(...item.center),...item.ring.map(p=>terrain(...p)));
  return Math.max(terrain(...(door??item.center)),peak-Math.min(3.2,item.height*.26))+.24;
}
const warmGlass=[0x59747d,0x638690,0x476a75];

export function exterior(item,base,h,door,terrain,{roofDetail=true}={}){
  const style=architectureFor(item), {kind,trim,glass,panel}=style, ring=item.ring;
  const edges=edgesOf(ring), primary=nearestEdge(edges,door)??edges[0];
  const parts=[], add=(x,y,z,w,hy,d,color,r=0)=>parts.push([x,y,z,w,hy,d,color,r]);
  const roofY=base+h;
  const at=(e,u,n,y,w,hy,d,c)=>add(e.x+e.dx*u+e.nx*n,y,e.z+e.dz*u+e.nz*n,w,hy,d,c,e.angle);
  const band=(e,y,height,color,depth=.6)=>at(e,0,depth*.28,y,e.length+.1,height,depth,color);
  const openHall=['hall','pavilion','sport'].includes(kind);
  const glazed=['library','arc','fins'].includes(kind);
  const existingHeight=Math.min(item.height,h), baseFloors=Math.max(1,Math.round(existingHeight/3.7));
  const addedFloors=Math.max(0,Math.round((h-existingHeight)/buildingForm(item).floorHeight));
  const floorHeights=[...Array(baseFloors).fill(existingHeight/baseFloors),...Array(addedFloors).fill((h-existingHeight)/Math.max(1,addedFloors))];
  for(const e of edges){
    if(e.length<1.7)continue;
    const below=base-terrain(e.x,e.z);
    if(below>2.8&&e.length>8){
      const bays=Math.floor(e.length/6.4);
      for(let k=0;k<bays;k++){
        const u=(k+.5)*e.length/bays-e.length*.5;
        at(e,u,.18,base-1.35,2.8,.86,.30,0x4f686e);
        at(e,u,.43,base-1.88,3.1,.17,.70,trim);
      }
    }
    const libraryFront=item.code==='G'&&e.x<item.center[0]-8&&e.length>20;
    band(e,roofY-.25,openHall?.64:.54,trim,openHall?2.3:1.1);
    if(kind!=='gate'&&kind!=='sport')band(e,base+.43,.8,0xa8a999,.38);
    if(libraryFront){
      at(e,0,1.14,roofY+.42,e.length+1.3,.86,3.26,trim);
      at(e,0,1.53,base+1.0,e.length*.96,.46,2.75,trim);
      for(const u of [-e.length*.47,e.length*.47]){
        at(e,u,1.24,base+h*.5,1.24,h+.48,2.85,trim);
      }
    }
    if(kind==='lab'&&e.length>18){
      for(let u=-e.length/2+3.4;u<e.length/2-1;u+=8.2){
        at(e,u,.87,base+h*.52,.38,h*.91,1.63,panel??trim);
      }
      for(let f=1;f<floorHeights.length;f++)at(e,0,1.12,base+f*existingHeight/baseFloors+.33,e.length,.19,2.20,trim);
    }
    const bays=Math.max(1,Math.round(e.length/(kind==='hall'?7.6:kind==='housing'?4.8:5.5)));
    const span=e.length/bays;
    let floorBase=base;
    for(let f=0;f<floorHeights.length;f++){
      const floorHeight=floorHeights[f], y=floorBase+floorHeight*.51;
      const upgraded=f>=baseFloors, floorTrim=upgraded?upgradeFinish.trim:trim;
      if(upgraded)band(e,floorBase+.13,.43,upgradeFinish.trim,.89);
      else if(f&&kind!=='arc')band(e,floorBase,.28,trim,.56);
      for(let b=0;b<bays;b++){
        const u=(b+.5)*span-e.length/2;
        const width=Math.min(span*.79,kind==='workshop'?4.8:kind==='housing'?3.1:4.65);
        const hy=Math.max(.9,floorHeight*(glazed?.68:openHall?.61:.51));
        const tint=upgraded?upgradeFinish.glass:b%5===1?warmGlass[(b+f)%warmGlass.length]:glass;
        at(e,u,.19,y,width+.19,hy+.22,.40,floorTrim);
        at(e,u,.39,y,width,hy,.12,tint);
        at(e,u+width*.11,.49,y,.105,hy,.12,trim);
        at(e,u,.41,y-hy*.55,width+.3,.16,.65,trim);
        if(kind==='library'||kind==='fins')at(e,u-width*.44,libraryFront?.82:.58,y,
          libraryFront?.42:.27,hy+.44,libraryFront?1.16:.5,trim);
        if(kind==='housing'&&(f>0||item.code==='WH')){
          at(e,u,.78,y-hy*.62,width+.46,.24,1.27,trim);
          at(e,u,1.38,y-hy*.49,width+.46,.72,.12,0x647973);
        }
        if(kind==='lab'&&panel&&b===Math.floor(bays*.24)&&f===baseFloors-1&&e.length>23)
          at(e,u,.48,y+.05,width+.42,hy+.3,.21,panel);
      }
      floorBase+=floorHeight;
    }
    if(openHall||kind==='lab'||kind==='arc'){
      const columns=Math.max(1,Math.floor(e.length/12));
      for(let i=0;i<=columns;i++){
        const u=e.length*(i+.25)/(columns+.5)-e.length/2;
        const n=openHall?1.36:.67, size=openHall?.45:.33;
        at(e,u,n,base+h*.5,size,h-.2,size,panel&&kind==='hall'?panel:trim);
      }
    }
  }
  if(door&&primary){
    const e=primary, entryU=(door[0]-e.x)*e.dx+(door[1]-e.z)*e.dz;
    const width=Math.min(e.length*.82,kind==='hall'?13:kind==='gate'?3.2:8.4);
    const canopy=Math.min(5.2,Math.max(1.5,width*.57)), height=Math.min(h-.55,kind==='hall'?4.65:3.14);
    const pos=(n)=>[door[0]+e.nx*n,door[1]+e.nz*n];
    at(e,entryU,.61,base+height*.39,width*.79,height*.78,.43,0x294e55);
    at(e,entryU,canopy*.41,base+height,width+.85,.44,canopy,trim);
    at(e,entryU,canopy*.89,base+height+.31,width+.64,.28,.21,style.roof);
    for(const sign of [-1,1]){
      const u=entryU+sign*width*.42;
      at(e,u,canopy*.79,base+height*.5,.34,height,.42,trim);
    }
    const grade=terrain(...pos(3)),difference=Math.max(.15,base-grade);
    const steps=Math.min(18,Math.max(3,Math.ceil(difference/.18)));
    for(let i=0;i<steps;i++){
      const n=.62+i*.36,ground=terrain(...pos(n)),top=Math.max(ground+.09,base+.13-difference*i/steps);
      at(e,entryU,n,(top+ground)*.5,width+.55,Math.max(.12,top-ground),.42,0xc6bdab);
    }
    if(kind!=='gate'&&width>5){
      const total=steps*.36;
      for(const sign of [-1,1]){
        const u=entryU+sign*(width*.5+.25);
        at(e,u,total*.47+.45,base+.37,.23,.77,total+.56,trim);
      }
      const panes=Math.max(2,Math.floor(width/1.9));
      for(let i=0;i<panes;i++){
        const u=entryU+((i+.5)/panes-.5)*(width*.71);
        at(e,u,.91,base+height*.40,width*.70/panes-.09,height*.73,.09,0x507d84);
      }
      at(e,entryU,canopy*.50,base+height+.28,width+.84,.20,canopy,0x657c78);
    }
  }
  if(roofDetail&&roofFinish(item)!=='clay'&&!['arc','hall','pavilion','gate','sport'].includes(kind)){
    const [l,t,r,b]=extent(ring), [x,z]=item.center;
    const long=Math.max(r-l,b-t), narrow=Math.min(r-l,b-t);
    const size=Math.min(9,narrow*.15), yaw=edges.reduce((a,e)=>e.length>a.length?e:a,edges[0]).angle;
    for(let i=0;i<Math.min(6,Math.ceil(long/24));i++){
      const along=(i-Math.floor(long/48))*size*1.6;
      const px=x+Math.cos(yaw)*along,pz=z-Math.sin(yaw)*along;
      if(size<1.3||!inside([px,pz],ring)||![[1,1],[-1,1],[1,-1],[-1,-1]].every(([u,v])=>inside([px+u*size*.62,pz+v*size*.62],ring)))continue;
      add(px,roofY+.58,pz,size,1.16,size*.62,0x9ba9a4,yaw);
      add(px,roofY+1.19,pz,size*.78,.14,size*.52,0x60736e,yaw);
      for(let j=-1;j<=1;j++)add(px+j*size*.22,roofY+1.28,pz,size*.10,.09,size*.43,0xc3cec2,yaw);
    }
  }
  return parts;
}

export function roofFinish(item){
  return item.type==='housing'||['A','C','E','H','K','L'].includes(item.code)||item.type==='services'&&item.code==='NEW'?'clay':'metal';
}

export function roofProfile(item){
  const {kind}=architectureFor(item);
  if(kind==='hall') return [[1.06,0],[.91,1.45],[.67,2.1],[.58,5.2],[.31,7.4],[.23,11.7],[.09,15.5]];
  if(kind==='arc') return [[1.05,.0],[.94,.72],[.70,2.05],[.38,2.67],[.13,2.85]];
  if(kind==='pavilion') return [[1.06,.0],[.51,1.24],[.32,1.38]];
  if(kind==='workshop') return [[1.035,.0],[.59,.78],[.26,1.3]];
  return null;
}

export function upgradeFrame(item,base,nextFloorHeight){
  const parts=[];
  for(const {x,z,dx,dz,length,angle} of edgesOf(item.ring)){
    if(length<1)continue;
    const uprights=Math.max(1,Math.ceil(length/6));
    for(let i=0;i<uprights;i++){
      const u=length*(i/uprights-.5);
      parts.push([x+dx*u,base+nextFloorHeight*.5,z+dz*u,.43,nextFloorHeight,.43,0x72969a,angle]);
    }
    parts.push([x,base+nextFloorHeight-.18,z,length,.36,.43,0x587d82,angle]);
    parts.push([x,base+.14,z,length,.28,.51,0xb6b9a9,angle]);
  }
  return parts;
}
