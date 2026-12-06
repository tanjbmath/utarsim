import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { campusPlanting, lakeMaterial } from './landscape.js';
import { loadCampusMaterials, planarUV, roofAxis } from './materials.js';
import { streetSurfaces, streetFinish } from './streets.js';
import { blockCharacters } from './characters.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { distance, elevationSampler, extent, inside, midpoint, project } from './geography.js';
import { options, siteDefinitions, rectangle, plannedWalkway, campusBoundary } from './campus.js';
import { progress, visualStage } from './simulation.js';
import { navigation, onRoute } from './walking.js';
import { architectureFor, buildingForm, entranceEdge, exterior, podiumHeight, roofFinish, roofProfile, upgradeFinish, upgradeFrame } from './architecture.js';
import { activeWalkers, movementPlan, movementKey, roles } from './people.js';

const palette={grass:0x98b768,wood:0x537e4c,park:0x8aaf61,parking:0x85908b,pitch:0x77a15e,beach:0xd2be8c,wetland:0x829d63,garden:0x91ae65};
const seed=n=>{const k=Math.sin(n*91.73+98.65)*43758.5453;return k-Math.floor(k);};
const asset=p=>import.meta.env.BASE_URL+'models/'+p;
const unitBox=new T.BoxGeometry(1,1,1);
const material=color=>new T.MeshLambertMaterial({color,side:T.DoubleSide});
const mWall=new Map();
function mat(color){ if(!mWall.has(color))mWall.set(color,material(color));return mWall.get(color); }
function box(group,x,y,z,w,h,d,color,rotation=0){
  const mesh=new T.Mesh(unitBox,mat(color));
  mesh.position.set(x,y,z);mesh.scale.set(w,h,d);mesh.rotation.y=rotation;
  group.add(mesh);
  return mesh;
}
function groupedBoxes(parent,parts){
  const matrix=new T.Object3D();
  const categories=Map.groupBy(parts,p=>p[6]);
  for(const [color,records] of categories){
    const mesh=new T.InstancedMesh(unitBox,mat(color),records.length);
    records.forEach(([x,y,z,w,h,d,,r=0],i)=>{
      matrix.position.set(x,y,z);matrix.scale.set(w,h,d);matrix.rotation.y=r;matrix.updateMatrix();mesh.setMatrixAt(i,matrix.matrix);
    });
    parent.add(mesh);
  }
}
function polygon(ring,holes=[],y=()=>0) {
  const outer=ring.map(([x,z])=>new T.Vector2(x,z));
  const cuts=holes.map(h=>h.map(([x,z])=>new T.Vector2(x,z)));
  const faces=T.ShapeUtils.triangulateShape(outer,cuts);
  const vertices=outer.concat(...cuts).flatMap(({x,y:z})=>[x,y(x,z),z]);
  const geometry=new T.BufferGeometry();
  geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));
  geometry.setIndex(faces.flatMap(([a,b,c])=>[a,c,b]));geometry.computeVertexNormals();
  return geometry;
}
function polygonSurface(ring,height,offset=.16,maxEdge=24){
  const geometry=polygon(ring);
  const pos=geometry.attributes.position,index=geometry.index, vertices=[];
  function triangle(a,b,c,depth=0){
    if(depth>=5||Math.max(distance(a,b),distance(b,c),distance(c,a))<=maxEdge){
      for(const [x,z] of [a,b,c]) vertices.push(x,height(x,z)+offset,z);
      return;
    }
    const ab=midpoint([a,b]),bc=midpoint([b,c]),ca=midpoint([c,a]);
    triangle(a,ab,ca,depth+1);triangle(ab,b,bc,depth+1);triangle(ca,bc,c,depth+1);triangle(ab,bc,ca,depth+1);
  }
  const get=i=>[pos.getX(i),pos.getZ(i)];
  for(let i=0;i<index.count;i+=3) triangle(get(index.getX(i)),get(index.getX(i+1)),get(index.getX(i+2)));
  geometry.dispose();
  const result=new T.BufferGeometry();result.setAttribute('position',new T.Float32BufferAttribute(vertices,3));result.computeVertexNormals();
  return result;
}
function wallGeometry(ring,bottom,top){
  const vertices=[],uv=[];let offset=0;
  for(let i=0;i<ring.length;i++){
    const [x,z]=ring[i],[a,b]=ring[(i+1)%ring.length];
    vertices.push(x,bottom,z,a,top,b,a,bottom,b,x,bottom,z,x,top,z,a,top,b);
    const next=offset+Math.hypot(a-x,b-z);
    uv.push(offset,bottom,next,top,next,bottom,offset,bottom,offset,top,next,top);offset=next;
  }
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geometry.computeVertexNormals();
  geometry.setAttribute('uv',new T.Float32BufferAttribute(uv,2));return geometry;
}
function solid(parent,ring,base,height,color,roof){
  const walls=new T.Mesh(wallGeometry(ring,base,base+height),color.isMaterial?color:mat(color));
  const lid=new T.Mesh(planarUV(polygon(ring,[],()=>base+height),roofAxis(ring)),roof.isMaterial?roof:mat(roof));
  walls.castShadow=lid.castShadow=walls.receiveShadow=lid.receiveShadow=true;
  parent.add(walls,lid);
}
function ribbon(points,width,height,offset,vertices){
  for(let i=1;i<points.length;i++){
    const a=points[i-1],b=points[i], size=distance(a,b);
    if(size<.01)continue;
    const nx=-(b[1]-a[1])/size*width/2,nz=(b[0]-a[0])/size*width/2;
    const steps=Math.ceil(size/11);
    for(let j=0;j<steps;j++){
      const xy=t=>[a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t];
      const p=xy(j/steps),q=xy((j+1)/steps);
      const vs=[[p[0]+nx,p[1]+nz],[p[0]-nx,p[1]-nz],[q[0]+nx,q[1]+nz],[q[0]-nx,q[1]-nz]];
      for(const k of [0,2,1,1,2,3]){
        const [x,z]=vs[k];vertices.push(x,height(x,z)+offset,z);
      }
    }
  }
}
function addVertices(group,vertices,color,angle=0){
  if(!vertices.length) return;
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));g.computeVertexNormals();
  const surface=new T.Mesh(color.isMaterial?planarUV(g,angle):g,color.isMaterial?color:mat(color));
  surface.receiveShadow=true;group.add(surface);return surface;
}
function waterIndex(map,source){
  return map.water.map(w=>{
    const samples=w.ring.map(q=>source(...q)).sort((a,b)=>a-b);
    const level=samples[Math.floor(samples.length*(w.pool?.5:.18))]+(w.pool?.25:.28);
    return {...w,level,box:extent(w.ring)};
  });
}
const includesPoint=(w,[x,z])=>x>=w.box[0]&&x<=w.box[2]&&z>=w.box[1]&&z<=w.box[3]&&inside([x,z],w.ring)&&!w.holes.some(h=>inside([x,z],h));
function terrainMesh(elev,bodies){
  const {cols,rows,frame:[l,t,r,b],heights}=elev;
  const positions=[],colors=[],indices=[];
  const flat=new T.Color(0x93bc73), wet=new T.Color(0x7fb379), hill=new T.Color(0x527f63), summit=new T.Color(0x72956a);
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const x=l+(r-l)*i/(cols-1),z=t+(b-t)*j/(rows-1),k=i+j*cols,y=heights[k];
    const water=bodies.find(w=>includesPoint(w,[x,z]));
    positions.push(x,water?Math.min(y,water.level-1.6):y,z);
    const green=y<38?flat.clone().lerp(wet,.42+.26*seed(k)):hill.clone().lerp(summit,Math.min(1,(y-38)/250));
    green.multiplyScalar(.97+.06*seed(k+9));colors.push(green.r,green.g,green.b);
    if(i<cols-1&&j<rows-1)indices.push(k,k+cols,k+1,k+1,k+cols,k+cols+1);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setIndex(indices);g.computeVertexNormals();
  return new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide}));
}
function shapedRoof(group,item,y,roof,trim){
  const profile=roofProfile(item);
  if(!profile||!inside(item.center,item.ring))return;
  const [cx,cz]=item.center, surfaces=[[],[]];
  const rings=profile.map(([s,rise])=>item.ring.map(([x,z])=>[cx+(x-cx)*s,y+.06+rise,cz+(z-cz)*s]));
  for(let j=1;j<rings.length;j++)for(let i=0;i<item.ring.length;i++){
    const k=(i+1)%item.ring.length, a=rings[j-1][i],b=rings[j-1][k],c=rings[j][i],d=rings[j][k];
    const accent=(item.code==='M'&&j%2===0)||(item.code==='A'&&j===1);
    surfaces[Number(accent)].push(...a,...c,...b,...b,...c,...d);
  }
  const axis=roofAxis(item.ring);
  const main=addVertices(group,surfaces[0],roof,axis);if(main)main.castShadow=true;
  addVertices(group,surfaces[1],trim);
  const top=rings.at(-1);
  const lid=new T.Mesh(planarUV(polygon(top.map(([x,,z])=>[x,z]),[],()=>top[0][1]),axis),roof);
  lid.castShadow=lid.receiveShadow=true;group.add(lid);
}
// Distance from the eaves gives even concave footprint wings their own ridges.
function pitchedRoof(group,item,deck,finish){
  const rise=(x,z)=>{
    let inset=Infinity;
    for(let i=0;i<item.ring.length;i++){
      const a=item.ring[i],b=item.ring[(i+1)%item.ring.length];
      const dx=b[0]-a[0],dz=b[1]-a[1];
      const f=T.MathUtils.clamp(((x-a[0])*dx+(z-a[1])*dz)/(dx*dx+dz*dz||1),0,1);
      inset=Math.min(inset,Math.hypot(x-a[0]-f*dx,z-a[1]-f*dz));
    }
    return deck+.16+Math.min(4.5,inset*.30);
  };
  const shell=new T.Mesh(planarUV(polygonSurface(item.ring,rise,0,4),roofAxis(item.ring)),finish);
  shell.castShadow=shell.receiveShadow=true;group.add(shell);
}
function entranceSign(parent,item,door,base,templates){
  if(!door||item.type==='gate')return;
  const edge=entranceEdge(item,door);
  if(!edge||edge.length<4)return;
  const key=item.code+'/'+item.name;
  let signMaterial=templates.get(key);
  if(!signMaterial){
    const canvas=document.createElement('canvas');canvas.width=768;canvas.height=120;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#223c38';ctx.fillRect(0,0,768,120);
    ctx.fillStyle='#b5dfb5';ctx.fillRect(0,0,10,120);
    ctx.fillStyle='#f5f3de';ctx.font='bold 29px system-ui';
    ctx.fillText(item.code==='NEW'?'KAMPAR  /  CAMPUS':'KAMPAR  /  BLOCK '+item.code,27,39);
    ctx.font='600 42px system-ui';ctx.fillText(item.name,27,93,714);
    const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;
    signMaterial=new T.MeshLambertMaterial({map:texture});templates.set(key,signMaterial);
  }
  const w=Math.min(edge.length*.72,8.6),h=w*120/768;
  const mesh=new T.Mesh(new T.PlaneGeometry(w,h),signMaterial);
  const canopy=Math.min(5.2,Math.max(1.5,Math.min(edge.length*.82,item.code==='M'?13:8.4)*.57));
  mesh.position.set(door[0]+edge.nx*canopy,base+Math.min(item.height-.55,item.code==='M'?4.65:3.14)+.45,door[1]+edge.nz*canopy);
  mesh.rotation.y=Math.atan2(edge.nx,edge.nz);parent.add(mesh);
}
function modelBuilding(item,stage,height,door,materials,signs){
  const group=new T.Group();group.userData.id=item.id;
  const ring=item.ring, base=podiumHeight(item,height,door);
  const bottom=Math.min(...ring.map(p=>height(...p)))-.25;
  const {wall,trim,kind}=architectureFor(item);
  const roof=roofFinish(item)==='clay'?materials.clay:materials.metal;
  const facade=['arc','lab','pavilion','housing','fins'].includes(kind)?materials.brick:wall;
  const [l,t,r,b]=extent(ring),[cx,cz]=item.center,w=r-l,d=b-t;
  const work=stage!=='operational';
  if(!['demolition','site','foundation'].includes(stage)){
    const offset=Math.min(11,item.height*.52);
    const shade=ring.map(([x,z])=>[x+offset,z+offset*.7]);
    const shadow=new T.Mesh(polygonSurface(shade,height,.39),new T.MeshBasicMaterial({color:0x345951,transparent:true,opacity:.23,depthWrite:false,side:T.DoubleSide}));
    group.add(shadow);
  }
  const form=buildingForm(item);
  const isUpgrade=stage.startsWith('upgrade-');
  const targetHeight=isUpgrade?form.height+form.floorHeight:form.height;
  if(stage==='site'||stage==='foundation'||stage==='demolition'){
    solid(group,ring,bottom,Math.max(.45,base-bottom+(stage==='site'?-.1:.6)),0xaa977d,stage==='site'?0xa98462:0xcbb9a5);
    if(stage==='foundation'||stage==='demolition'){
      for(const u of [-.25,0,.25])box(group,cx+w*u,base+.54,cz,1,.75,d*.65,0xc9c1ad);
    }
  } else {
    const h=stage==='frame'?item.height*.72:stage==='upgrade-fitout'?targetHeight:form.height;
    solid(group,ring,bottom,base-bottom,h>6?0xbab19a:wall,0xaca68f);
    solid(group,ring,base,Math.min(item.height,h),stage==='frame'?0xb7aea1:facade,stage==='frame'?0xaf9e8c:roof);
    if(h>item.height)solid(group,ring,base+item.height,h-item.height,upgradeFinish.wall,roof);
    if(stage!=='frame'){
      const framing=stage==='upgrade-frame';
      if(signs)entranceSign(group,item,door,base,signs);
      groupedBoxes(group,exterior(item,base,h,door,height,{roofDetail:!framing}));
      if(framing)groupedBoxes(group,upgradeFrame(item,base+h,form.floorHeight));
      else if(roofProfile(item))shapedRoof(group,item,base+h,roof,trim);
      else if(roofFinish(item)==='clay')pitchedRoof(group,item,base+h,roof);
    }
  }
  if(work){
    const parts=[];
    const scaffold=isUpgrade||['frame','finishing','renovation'].includes(stage);
    const scaffoldHeight=stage==='upgrade-prep'?form.height+1:targetHeight;
    for(const x of [l-2,r+2]){
      for(let j=0;j<=Math.ceil(d/4);j++){
        const z=t-2+(d+4)*j/Math.ceil(d/4);
        parts.push([x,base+1,z,.3,2,.3,0xad6a36],[x,base+.68,z,.37,1.25,1.7,0xe1a542]);
        if(scaffold){
          parts.push([x,base+scaffoldHeight*.5,z,.22,scaffoldHeight,.22,0xdab85c]);
        }
      }
      if(scaffold)for(let y=2;y<scaffoldHeight;y+=3)parts.push([x,base+y,cz,1.9,.19,d+4,0xbe9a4c]);
    }
    for(const z of [t-2,b+2])parts.push([cx,base+.6,z,w+4,1.2,.28,0xdca64c]);
    groupedBoxes(group,parts);
    if(stage==='frame'&&w>25){
      box(group,r+5,base+item.height*.66,t+2,1.1,item.height*1.32,1.1,0xe5a439);
      box(group,r+5-w*.29,base+item.height*1.27,t+2,w*.75,.65,.8,0xe5a439);
    }
  }
  return group;
}
function scenicHouses(scene,map,height,assets,skip,materials){
  const buildings=map.buildings.filter(x=>!skip.has(x.id));
  const houses=buildings.filter(b=>['house','terrace','residential'].includes(b.type)&&!b['building:levels']&&!b.name&&(extent(b.ring)[2]-extent(b.ring)[0])<31);
  const chosen=new Set(houses.map(h=>h.id));
  const meshes=assets.map(model=>{let result; model.scene.traverse(o=>{if(o.isMesh)result=o;});return result;});
  meshes.forEach((model,i)=>{
    const group=houses.filter((_,j)=>j%meshes.length===i);
    const bounds=new T.Box3().setFromObject(model), size=bounds.getSize(new T.Vector3());
    const origin=bounds.getCenter(new T.Vector3());
    const geometry=model.geometry.clone();geometry.translate(-origin.x,-bounds.min.y,-origin.z);
    const instance=new T.InstancedMesh(geometry,model.material,group.length), transform=new T.Object3D();
    group.forEach((item,index)=>{
      const [l,t,r,b]=extent(item.ring),[x,z]=midpoint(item.ring);
      transform.position.set(x,height(x,z)+.2,z);transform.rotation.y=0;
      transform.scale.set((r-l)/size.x,7.0/size.y,(b-t)/size.z);transform.updateMatrix();
      instance.setMatrixAt(index,transform.matrix);
    });
    scene.add(instance);
  });
  const batches=new Map(),facades=[];
  const push=(color,g)=>{if(!batches.has(color))batches.set(color,[]);batches.get(color).push(g.index?g.toNonIndexed():g);};
  for(const item of buildings.filter(b=>!chosen.has(b.id))){
    const [x,z]=midpoint(item.ring), top=height(x,z)+.5;
    const h=Number(item.height)||Math.max(5,(Number(item['building:levels'])||2)*3.2);
    if(x>-650&&x<850&&z>-800&&z<400&&!['roof','carport','shed'].includes(item.type)){
      const levels=Math.max(1,Math.round(h/3.6));
      item.ring.forEach((a,i)=>{
        const b=item.ring[(i+1)%item.ring.length],len=distance(a,b);
        if(len<4)return;
        const dx=(b[0]-a[0])/len,dz=(b[1]-a[1])/len,yaw=Math.atan2(-dz,dx);
        const [mx,mz]=midpoint([a,b]),sign=inside([mx-dz*.15,mz+dx*.15],item.ring)?-1:1;
        const nx=-dz*sign,nz=dx*sign,bays=Math.max(1,Math.round(len/5.2));
        facades.push([mx,top+h-.12,mz,len+.12,.26,.6,0xe5d9c1,yaw]);
        for(let j=0;j<bays;j++)for(let level=0;level<levels;level++){
          const u=(j+.5)/bays,px=a[0]+dx*len*u,pz=a[1]+dz*len*u,py=top+h*(level+.54)/levels;
          const w=Math.min(3.5,len/bays*.66),wh=Math.min(1.8,h/levels*.58);
          facades.push([px+nx*.10,py,pz+nz*.10,w+.24,wh+.22,.24,0xe1d5bd,yaw],
            [px+nx*.25,py,pz+nz*.25,w,wh,.08,0x557982,yaw],
            [px+nx*.31,py,pz+nz*.31,.13,wh,.10,0xd0c6ad,yaw]);
        }
      });
    }
    push(0xd5c7ae,wallGeometry(item.ring,top-4,top+h));push(0xab836b,planarUV(polygon(item.ring,[],()=>top+h),roofAxis(item.ring)));
  }
  groupedBoxes(scene,facades);
  for(const [color,gs] of batches){
    const mesh=new T.Mesh(mergeGeometries(gs),color===0xab836b?materials.clay:materials.brick);
    mesh.castShadow=mesh.receiveShadow=true;scene.add(mesh);
  }
}
function landscaping(scene,map,elevation,water,models){
  const trees=models.map(model=>{
    let mesh;model.scene.traverse(o=>{if(o.isMesh)mesh=o;});
    const g=mesh.geometry.index?mesh.geometry.toNonIndexed():mesh.geometry.clone();
    const p=g.attributes.position, attributes=Object.entries(g.attributes);
    const ys=Array.from({length:p.count},(_,i)=>p.getY(i));
    const minimum=Math.min(...ys),maximum=Math.max(...ys), cut=minimum+.075;
    const values=Object.fromEntries(attributes.map(([k])=>[k,[]]));
    for(let i=0;i<p.count;i+=3){
      if(Math.max(ys[i],ys[i+1],ys[i+2])<cut)continue;
      for(const [name,a] of attributes)for(let j=0;j<3;j++) for(let k=0;k<a.itemSize;k++) values[name].push(a.array[(i+j)*a.itemSize+k]);
    }
    const out=new T.BufferGeometry();
    for(const [name,a] of attributes)out.setAttribute(name,new T.Float32BufferAttribute(values[name],a.itemSize));
    out.computeBoundingBox();
    const center=out.boundingBox.getCenter(new T.Vector3());
    out.translate(-center.x,-out.boundingBox.min.y,-center.z);
    return {geometry:out,material:mesh.material,height:maximum-minimum};
  });
  const obstacles=[...map.buildings,...map.areas.filter(a=>['pitch','parking'].includes(a.kind))].map(o=>({...o,box:extent(o.ring)}));
  const roads=map.roads.flatMap(r=>r.points.slice(1).map((p,i)=>[r.points[i],p]));
  const points=[];
  for(let i=0;i<4900;i++){
    const x=-1200+seed(i+17)*4250,z=-1320+seed(i+196)*2970,y=elevation(x,z);
    if((y<35&&seed(i+12)<.49)||water.some(w=>includesPoint(w,[x,z]))||obstacles.some(o=>includesPoint({...o,holes:[]},[x,z])))continue;
    if(siteDefinitions.some(s=>inside([x,z],rectangle(s.center,s.width+15,s.depth+15))))continue;
    if(y<65 && roads.some(([a,b])=>Math.abs(x-(a[0]+b[0])/2)<Math.abs(a[0]-b[0])/2+7&&Math.abs(z-(a[1]+b[1])/2)<Math.abs(a[1]-b[1])/2+7))continue;
    points.push([x,y,z,8+seed(i)*13]);
  }
  trees.forEach((tree,j)=>{
    const subset=points.filter((_,i)=>i%trees.length===j), transform=new T.Object3D();
    const tiles=Map.groupBy(subset,([x,,z])=>Math.floor(x/240)+'/'+Math.floor(z/240));
    for(const cluster of tiles.values()){
      const mesh=new T.InstancedMesh(tree.geometry,tree.material,cluster.length);
      cluster.forEach(([x,y,z,h],i)=>{
        transform.position.set(x,y-.22,z);transform.scale.setScalar(h/tree.height);transform.rotation.y=i*2.399;
        transform.updateMatrix();mesh.setMatrixAt(i,transform.matrix);
      });
      mesh.computeBoundingSphere();scene.add(mesh);
    }
  });
}
// Take one complete CC0 post from the paired road tile, excluding its base road.
function placeLamps(layer,tile,sites,height){
  let source;tile.scene.traverse(node=>{if(node.isMesh)source=node;});
  const raw=source.geometry,geo=raw.index?raw.toNonIndexed():raw.clone();
  const p=geo.attributes.position,indices=[];
  for(let i=0;i<p.count;i+=3){
    const ids=[i,i+1,i+2];
    if(ids.every(j=>p.getX(j)<0)&&ids.some(j=>p.getY(j)>.055))indices.push(...ids);
  }
  geo.setIndex(indices);geo.translate(.40,-.05,0);
  const posts=new T.InstancedMesh(geo,source.material,sites.length),tmp=new T.Object3D();
  sites.forEach(({x,z,angle},i)=>{
    tmp.position.set(x,height(x,z)+.26,z);tmp.rotation.y=angle;tmp.scale.setScalar(12);
    tmp.updateMatrix();posts.setMatrixAt(i,tmp.matrix);
  });
  posts.castShadow=posts.receiveShadow=true;layer.add(posts);
}
export async function makeWorld(canvas,map,terrain,initial,onSelect){
  const height=elevationSampler(terrain), waters=waterIndex(map,height);
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));
  renderer.outputColorSpace=T.SRGBColorSpace;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=T.PCFShadowMap;renderer.shadowMap.autoUpdate=false;
  const materials=await loadCampusMaterials(renderer);
  const scene=new T.Scene();
  scene.background=new T.Color(0xbccddb);scene.fog=new T.FogExp2(0xc9dedc,.000095);
  const skyLight=new T.HemisphereLight(0xfff5df,0x8ab6ad,1.57);
  scene.add(skyLight);
  const sun=new T.DirectionalLight(0xffecbe,2.18);sun.target.position.set(90,28,-90);
  sun.position.copy(sun.target.position).add(new T.Vector3(-670,830,-460));scene.add(sun,sun.target);
  sun.castShadow=true;sun.shadow.mapSize.setScalar(innerWidth<=550?1024:2048);
  Object.assign(sun.shadow.camera,{left:-1060,right:1060,top:940,bottom:-940,near:5,far:2450});
  sun.shadow.normalBias=.16;sun.shadow.bias=-.00012;sun.shadow.camera.updateProjectionMatrix();
  const camera=new T.OrthographicCamera(-900,900,550,-550,.2,11500);
  const streetCamera=new T.PerspectiveCamera(51,1,.2,11500);
  let atStreet=false;
  const activeCamera=()=>atStreet?streetCamera:camera;
  const lookDirection=new T.Vector3();
  const controls=new OrbitControls(camera,canvas);
  function syncCamera(){
    camera.updateMatrixWorld();
    if(!atStreet)return;
    lookDirection.copy(camera.position).sub(controls.target).normalize();
    streetCamera.position.copy(controls.target).addScaledVector(lookDirection,760/camera.zoom);
    streetCamera.lookAt(controls.target);streetCamera.updateMatrixWorld();
  }
  let renderDirty=true, renderedMinute=-1, renderedZoom=-1, following=null;
  controls.addEventListener('change',()=>{renderDirty=true;});
  controls.enableDamping=true;controls.dampingFactor=.12;controls.minZoom=.28;controls.maxZoom=60;controls.maxPolarAngle=Math.PI*.44;controls.minPolarAngle=.04;
  controls.mouseButtons={LEFT:T.MOUSE.PAN,MIDDLE:T.MOUSE.DOLLY,RIGHT:T.MOUSE.ROTATE};
  controls.touches={ONE:T.TOUCH.PAN,TWO:T.TOUCH.DOLLY_PAN};
  controls.screenSpacePanning=false;
  controls.listenToKeyEvents(canvas);
  canvas.addEventListener('keydown',e=>{if(e.key.startsWith('Arrow'))following=null;});
  const campus=[374,-182];
  const defaultCamera=new T.Vector3(-680,640,960);
  function focus(point=campus,zoom=1,reset=false){
    following=null;atStreet=false;renderDirty=true;
    const next=new T.Vector3(point[0],height(...point)+4,point[1]);
    const delta=reset?defaultCamera:camera.position.clone().sub(controls.target);
    controls.target.copy(next);camera.position.copy(next).add(delta);camera.zoom=zoom;camera.updateProjectionMatrix();controls.update();
  }
  function streetView(point,zoom){
    focus(point,zoom);atStreet=true;
    const offset=camera.position.clone().sub(controls.target);
    offset.y=Math.hypot(offset.x,offset.z)*Math.tan(Math.PI/7);
    camera.position.copy(controls.target).add(offset);controls.update();
  }
  focus(campus,3.1,true);
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight, aspect=w/Math.max(1,h);
    streetCamera.aspect=aspect;streetCamera.updateProjectionMatrix();
    camera.left=-690*aspect;camera.right=690*aspect;camera.top=690;camera.bottom=-690;
    camera.updateProjectionMatrix();renderer.setSize(w,h,false);
    renderDirty=true;
  }
  new ResizeObserver(resize).observe(canvas);resize();
  const land=terrainMesh(terrain,waters);land.receiveShadow=true;scene.add(land);
  const layers={ground:new T.Group(),water:new T.Group(),roads:new T.Group(),reserves:new T.Group(),buildings:new T.Group(),trails:new T.Group(),people:new T.Group()};
  Object.values(layers).forEach(o=>scene.add(o));
  for(const water of waters){
    const {ring,holes,level}=water;
    layers.water.add(new T.Mesh(polygon(ring,holes,()=>level),lakeMaterial(water.pool)));
    const shores=[];
    ribbon([...ring,ring[0]],2.8,()=>level,.10,shores);
    addVertices(layers.water,shores,water.pool?0xcacbb1:0x84b4a0);
  }
  // Shallow wavelets give the lake surface texture at both city and street scale.
  const glints=[];
  for(const water of waters.filter(w=>!w.pool)){
    const [l,t,r,b]=water.box;
    const count=Math.min(3900,Math.ceil((r-l)*(b-t)/230));
    for(let i=0;i<count;i++){
      const x=l+seed(i+301)*(r-l),z=t+seed(i+782)*(b-t),length=1.5+seed(i+82)*8;
      if(!includesPoint(water,[x,z])||!includesPoint(water,[x+length,z]))continue;
      const y=water.level+.11;
      glints.push(x,y,z,x+length*.52,y,z-.45,x+length,y,z);
    }
  }
  addVertices(layers.water,glints,0x8bc6bc);
  const groundBatches=new Map();
  for(const a of map.areas){
    const color=palette[a.kind]??(a.kind.includes('parking')?palette.parking:null);
    if(!color)continue;
    if(!groundBatches.has(color))groundBatches.set(color,[]);
    groundBatches.get(color).push(polygonSurface(a.ring,height,.17));
  }
  for(const [color,geometries] of groundBatches){
    const geo=mergeGeometries(geometries),parking=color===palette.parking;
    const ground=new T.Mesh(parking?planarUV(geo):geo,parking?materials.asphalt:mat(color));
    ground.receiveShadow=true;layers.ground.add(ground);
  }
  const streets=streetSurfaces([...map.roads,plannedWalkway],height);
  const streetMaterials={curbs:0xbbbab0,asphalt:materials.asphalt,pavers:materials.pavers,
    cycle:0x6e9f8d,sand:0xd3c6a2,white:0xdfdecb,crossings:0xf5efdb};
  for(const [key,finish] of Object.entries(streetMaterials)){
    addVertices(layers.roads,streets[key],finish);
  }
  const grounds=[];
  for(const a of map.areas.filter(p=>p.kind==='pitch')){
    const [l,t,r,b]=extent(a.ring);
    if(r-l>20&&b-t>12){
      const ring=rectangle(midpoint(a.ring),(r-l)*.65,(b-t)*.58);
      if(ring.every(p=>inside(p,a.ring)))ribbon([...ring,ring[0]],.38,height,.34,grounds);
    }
  }
  addVertices(layers.ground,grounds,0xe7dfc3);
  const streetFurniture=[];
  for(const item of map.points){
    const [x,z]=item.point,y=height(x,z);
    if(item.amenity==='bench'){
      streetFurniture.push([x,y+.57,z,2.3,.22,.67,0xb36f43],[x,y+.93,z-.30,2.3,.6,.11,0xa26841]);
      for(const dx of [-.77,.77])streetFurniture.push([x+dx,y+.3,z,.13,.6,.47,0x63756c]);
    }
    if(item.amenity==='bicycle_parking')for(let i=-2;i<=2;i++){
      streetFurniture.push([x+i*.85,y+.42,z,.11,.84,.90,0x8c9990]);
    }
    if(item.highway==='bus_stop'){
      streetFurniture.push([x,y+1.27,z,.14,2.54,.14,0x495f55],[x,y+2.53,z,.59,.45,.14,0x3c8170]);
    }
  }
  groupedBoxes(layers.ground,streetFurniture);
  for(const ring of [campusBoundary(map),...siteDefinitions.map(site=>rectangle(site.center,site.width,site.depth))].filter(r=>r.length)){
    const overlay=new T.Mesh(polygonSurface(ring,height,.37),new T.MeshBasicMaterial({color:0x9fe1a2,transparent:true,opacity:.19,side:T.DoubleSide,depthWrite:false}));
    layers.reserves.add(overlay);
    const outline=[];ribbon([...ring,ring[0]],1.3,height,.40,outline);addVertices(layers.reserves,outline,0x479c70);
  }
  layers.reserves.visible=false;
  const loader=new GLTFLoader();
  const [trees,tall,houseA,houseB,houseC,fountain,lampTile,sedan,suv]=await Promise.all([
    'grass-trees.glb','grass-trees-tall.glb','building-small-a.glb','building-small-b.glb','building-small-c.glb',
    'pavement-fountain.glb','road-straight-lightposts.glb','vehicles/sedan.glb','vehicles/suv.glb'].map(p=>loader.loadAsync(asset(p))));
  scenicHouses(scene,map,height,[houseA,houseB,houseC],new Set(initial.flatMap(item=>[Number(item.id),item.sourceBuilding])),materials);
  landscaping(scene,map,height,waters,[trees,tall]);
  const parkingPaint=[];
  for(const line of campusPlanting(layers.ground,map,height,[sedan,suv]))ribbon(line,.12,height,.30,parkingPaint);
  addVertices(layers.ground,parkingPaint,0xdbd8c8);
  placeLamps(layers.ground,lampTile,streets.lamps,height);
  for(const p of [project(101.14114,4.33581),project(101.14393,4.33970)]){
    const prop=fountain.scene.clone();
    const size=new T.Box3().setFromObject(prop).getSize(new T.Vector3());
    prop.scale.setScalar(7/Math.max(size.x,size.z));prop.position.set(p[0],height(...p)+.15,p[1]);scene.add(prop);
  }
  const nav=navigation(map), meshes=new Map(),signs=new Map();
  const paintCharacters=blockCharacters(layers.people);
  const markers=new T.InstancedMesh(new T.SphereGeometry(1,10,7),new T.MeshBasicMaterial({color:0xffffff}),240);
  markers.frustumCulled=false;
  layers.people.add(markers);
  const ghost=new T.Group(),previews=new Map();scene.add(ghost);
  let preview=null;
  function hidePreview(){
    if(preview)preview.group.visible=false;
    preview=null;clearOutline(ghost);
  }
  function showPreview(type,p,valid){
    if(!type||!p){hidePreview();return;}
    if(!previews.has(type)){
      const spec=options[type],ring=rectangle([0,0],spec.width,spec.depth);
      const item={...spec,type,center:[0,0],ring,level:1};
      const group=modelBuilding(item,'operational',()=>0,[0,spec.depth/2],materials);
      const tints=new Map();
      group.traverse(mesh=>{
        if(!mesh.isMesh)return;
        if(mesh.material.transparent){mesh.visible=false;return;}
        mesh.castShadow=mesh.receiveShadow=false;
        if(!tints.has(mesh.material)){
          const base=mesh.material;
          const paint=new T.MeshLambertMaterial({map:base.map??null,transparent:true,opacity:.54,
            depthWrite:false,side:T.DoubleSide});
          paint.forceSinglePass=true;tints.set(base,paint);
        }
        mesh.material=tints.get(mesh.material);
      });
      scene.add(group);previews.set(type,{group,tints,lastValid:null});
    }
    const entry=previews.get(type);
    if(preview&&preview!==entry)preview.group.visible=false;
    preview=entry;entry.group.visible=true;
    if(valid!==entry.lastValid){
      const tint=new T.Color(valid?0x78dfaa:0xee755c);
      for(const [base,paint] of entry.tints)paint.color.copy(base.color).lerp(tint,.62);
      entry.lastValid=valid;
    }
    const ring=rectangle(p,options[type].width,options[type].depth);
    entry.group.position.set(p[0],podiumHeight({ring,center:p,height:options[type].height},height,null)-.24,p[1]);
    outline(ghost,ring,valid?0x75edb2:0xff8460,2.2);
  }
  const selection=new T.Group();scene.add(selection);
  let currentState, selected;
  function clearOutline(group){
    for(const item of group.children)item.geometry.dispose();
    group.clear();renderDirty=true;
  }
  function outline(group,ring,color,width){
    clearOutline(group);
    const vertices=[];ribbon([...ring,ring[0]],width,height,.65,vertices);addVertices(group,vertices,color);
  }
  function sync(state){
    currentState=state;
    for(const item of state.objects){
      const stage=visualStage(state,item), signature=stage+'/'+item.level;
      if(meshes.get(item.id)?.signature===signature)continue;
      renderDirty=true;renderer.shadowMap.needsUpdate=true;
      const old=meshes.get(item.id)?.mesh;
      if(old){old.removeFromParent();old.traverse(m=>{if(m.isInstancedMesh)m.dispose();if(m.material?.transparent)m.material.dispose();if(m.geometry&&m.geometry!==unitBox)m.geometry.dispose();});}
      if(stage==='demolished'){meshes.set(item.id,{signature});continue;}
      const mesh=modelBuilding(item,stage,height,nav.entrance(item),materials,signs);layers.buildings.add(mesh);
      let road,crew,barrier;
      if(item.accessLink){
        const {road:start,door}=item.accessLink;
        const points=Array.from({length:41},(_,i)=>start.map((v,j)=>v+(door[j]-v)*i/40));
        const paving=[];ribbon(points,3.2,height,.46,paving);
        road=addVertices(mesh,paving,streetMaterials[streetFinish(item.accessLink.roadType)]);
        if(item.stage==='construction'){
          barrier=new T.Group();mesh.add(barrier);
          for(const x of [-1.7,1.7]){
            box(barrier,x,.08,0,.6,.15,.6,0x413c34);
            box(barrier,x,.48,0,.28,.85,.28,0xf28c34);
            box(barrier,x,.60,0,.30,.16,.30,0xfaf1ce);
          }
        }
      }
      if(item.work)crew=blockCharacters(mesh,4);
      meshes.set(item.id,{signature,mesh,road,crew,barrier});
    }
  }
  let lastRouteKey='', trips=[], walkers=[], selectedWalker=null;
  const transform=new T.Object3D(), clipPosition=new T.Vector3(), markerColor=new T.Color();
  const followTarget=new T.Vector3();
  function centreWalker({x,z}){
    followTarget.set(x,height(x,z)+1.25,z);
    camera.position.addScaledVector(controls.target,-1).add(followTarget);
    controls.target.copy(followTarget);controls.update();
    syncCamera();
  }
  function paintRoute(walker){
    const layer=layers.trails;
    clearOutline(layer);
    if(!walker)return;
    const trail=[];
    ribbon(walker.route.points,1.55,height,.65,trail);
    addVertices(layer,trail,roles[walker.role].color);
  }
  function updateAgents(state){
    const key=movementKey(state);
    if(lastRouteKey!==key){
      lastRouteKey=key;
      trips=movementPlan(state,nav);
    }
    const radius=Math.max(.56,3.2/camera.zoom);
    walkers=activeWalkers(trips,state.minute).map(walker=>{
      const [x,z,rotation]=onRoute(walker.route,walker.progress);
      return {...walker,x,z,rotation};
    });
    if(following){
      const current=walkers.find(w=>w.id===following.id&&w.route===following.route);
      if(current)centreWalker(current);
      else following=null;
    }
    for(const walker of walkers){
      clipPosition.set(walker.x,height(walker.x,walker.z)+1.8,walker.z).project(activeCamera());
      walker.inCamera=Math.abs(clipPosition.x)<1.07&&Math.abs(clipPosition.y)<1.07;
    }
    const tracked=walkers.find(walker=>walker.id===selectedWalker?.id);
    if(selectedWalker&&(!tracked||tracked.route!==selectedWalker.route)){
      selectedWalker=tracked??null;paintRoute(tracked);
    }
    const close=camera.zoom>=1.5?walkers.filter(walker=>walker.inCamera).sort((a,b)=>
      Math.hypot(a.x-controls.target.x,a.z-controls.target.z)-Math.hypot(b.x-controls.target.x,b.z-controls.target.z)
    ).slice(0,42):[];
    const detail=new Set(close.map(walker=>walker.id));
    paintCharacters(close,height,Math.max(1,Math.min(3.4,9/camera.zoom)));
    const visible=walkers.filter(walker=>walker.inCamera);
    markers.count=visible.length;
    visible.forEach((walker,i)=>{
      const model=detail.has(walker.id), selected=walker.id===selectedWalker?.id;
      const size=selected?radius*1.45:model?Math.max(radius,.80):radius;
      transform.position.set(walker.x,height(walker.x,walker.z)+(model?.31:.75),walker.z);
      transform.scale.set(size,model?.13:Math.max(.25,size*.55),size);
      transform.updateMatrix();markers.setMatrixAt(i,transform.matrix);
      markers.setColorAt(i,markerColor.setHex(selected?0xffefa3:roles[walker.role].color));
    });
    markers.instanceMatrix.needsUpdate=true;
    if(markers.instanceColor)markers.instanceColor.needsUpdate=true;
  }
  const ray=new T.Raycaster(), pointer=new T.Vector2();
  function hit(event){
    const bounds=canvas.getBoundingClientRect();
    pointer.set((event.clientX-bounds.left)/bounds.width*2-1,-(event.clientY-bounds.top)/bounds.height*2+1);
    ray.setFromCamera(pointer,activeCamera());
    const point=ray.intersectObject(land)[0]?.point;
    return point?[point.x,point.z]:null;
  }
  let down=null;
  function rotate(amount){
      const offset=camera.position.clone().sub(controls.target);
      offset.applyAxisAngle(new T.Vector3(0,1,0),amount);
      camera.position.copy(controls.target).add(offset);controls.update();
    }
  // OrbitControls handles pan and pinch. Track the line between the two
  // contacts separately so a twist can rotate during the same gesture.
  const contacts=new Map();
  function touchAngle(){
    if(contacts.size!==2)return null;
    const [a,b]=contacts.values(),dx=b.clientX-a.clientX,dy=b.clientY-a.clientY;
    return Math.hypot(dx,dy)<12?null:Math.atan2(dy,dx);
  }
  canvas.addEventListener('pointerdown',e=>{
    if(e.pointerType==='touch')contacts.set(e.pointerId,e);
  });
  canvas.addEventListener('pointermove',e=>{
    if(!contacts.has(e.pointerId))return;
    const before=touchAngle();contacts.set(e.pointerId,e);
    const after=touchAngle();
    if(before!==null&&after!==null&&before!==after)rotate(Math.atan2(Math.sin(after-before),Math.cos(after-before)));
  });
  for(const event of ['pointerup','pointercancel','lostpointercapture']){
    canvas.addEventListener(event,e=>contacts.delete(e.pointerId));
  }
  const pointerIds=new Set();
  canvas.addEventListener('pointerdown',e=>{
    pointerIds.add(e.pointerId);
    if(pointerIds.size>1){down=null;following=null;return;}
    if(e.button===0)down={point:[e.clientX,e.clientY],id:e.pointerId,moved:false};
  });
  canvas.addEventListener('pointermove',e=>{
    if(down?.id===e.pointerId&&distance(down.point,[e.clientX,e.clientY])>6) {
      down.moved=true;
      following=null;
      canvas.classList.add('panning');
    }
  });
  canvas.addEventListener('pointercancel',e=>{pointerIds.delete(e.pointerId);down=null;canvas.classList.remove('panning');});
  canvas.addEventListener('pointerup',e=>{
    pointerIds.delete(e.pointerId);
    canvas.classList.remove('panning');
    const press=down;down=null;
    if(press?.id!==e.pointerId||press.moved||e.button!==0)return;
    const point=hit(e);
    if(!point)return;
    const rect=canvas.getBoundingClientRect();
    const mouse=[e.clientX-rect.left,e.clientY-rect.top];
    let agent, nearest=10;
    for(const walker of walkers.filter(w=>w.inCamera)){
      const p=labelPoint([walker.x,walker.z],camera.zoom>=2.4?1.1:.75), gap=distance([p.x,p.y],mouse);
      if(gap<nearest){nearest=gap;agent=walker;}
    }
    const picked=ray.intersectObjects(layers.buildings.children,true)[0]?.object;
    let owner=picked;
    while(owner&&owner.userData.id===undefined)owner=owner.parent;
    onSelect(point,owner?.userData.id,agent);
  });
  function labelPoint(point,y){
    const p=new T.Vector3(point[0],height(...point)+y,point[1]).project(activeCamera());
    return {x:(p.x+1)*canvas.clientWidth/2,y:(1-p.y)*canvas.clientHeight/2,visible:p.z>-1&&p.z<1&&Math.abs(p.x)<1&&Math.abs(p.y)<1};
  }
  return {height,focus,hit,labelPoint,sync,camera,controls,nav,isStreet:()=>atStreet,state:()=>currentState,
    walkers:()=>walkers,
    trackWalker(walker){
      following=null;selectedWalker=walker??null;paintRoute(walker);
    },
    followingWalker:()=>following?.id,
    startFollowing(walker){
      streetView([walker.x,walker.z],Math.max(43,camera.zoom));
      following=walker;centreWalker(walker);
    },
    stopFollowing(){following=null;},
    rotate,
    streetView,
    streetEntrance(item){
      const door=nav.entrance(item)??item.center;
      const edge=entranceEdge(item,door),nx=edge?.nx??0,nz=edge?.nz??1;
      const y=podiumHeight(item,height,door)+Math.min(4.5,buildingForm(item).height*.36);
      const other=map.buildings.filter(b=>String(b.id)!==item.id&&b.id!==item.sourceBuilding);
      let dx=nx,dz=nz,range=16;
      choose:for(const metres of [34,26,19,14]){
        for(const angle of [.28,-.28,0,.68,-.68,1.05,-1.05]){
          const ax=nx*Math.cos(angle)-nz*Math.sin(angle),az=nx*Math.sin(angle)+nz*Math.cos(angle);
          const clear=[.18,.4,.7,1].every(t=>{
            const q=[door[0]+ax*metres*t,door[1]+az*metres*t];
            return !inside(q,item.ring)&&!other.some(b=>inside(q,b.ring));
          });
          if(clear){dx=ax;dz=az;range=metres;break choose;}
        }
      }
      following=null;atStreet=true;renderDirty=true;
      controls.target.set(door[0],y,door[1]);
      camera.position.copy(controls.target).add(new T.Vector3(dx,.22,dz).normalize().multiplyScalar(1000));
      camera.zoom=760/range;camera.updateProjectionMatrix();controls.update();syncCamera();
    },
    north:()=>{const delta=camera.position.clone().sub(controls.target);const east=Math.hypot(delta.x,delta.z);
      camera.position.copy(controls.target).add(new T.Vector3(0,delta.y,Math.max(2,east)));controls.update();},
    setBuild(show){layers.reserves.visible=show;if(!show)hidePreview();renderDirty=true;},
    ghost:showPreview,
    highlight(item){if(selected===item?.id)return;selected=item?.id;if(item)outline(selection,item.ring,0xffd970,2.3);else clearOutline(selection);},
    render(state){
      controls.update();
      if(!renderDirty&&renderedMinute===state.minute&&renderedZoom===camera.zoom)return;
      syncCamera();
      updateAgents(state);
      for(const item of state.objects){
        const record=meshes.get(item.id);
        if(!record?.crew&&!record?.road)continue;
        const fraction=progress(state,item),paved=item.stage==='construction'?Math.min(1,fraction/.70):1;
        if(record.road)record.road.geometry.setDrawRange(0,6*Math.floor(record.road.geometry.attributes.position.count*paved/6));
        if(record.barrier){
          const {road,door}=item.accessLink,dx=door[0]-road[0],dz=door[1]-road[1];
          const x=road[0]+paved*dx,z=road[1]+paved*dz;
          record.barrier.position.set(x,height(x,z)+.47,z);
          record.barrier.rotation.y=Math.atan2(dx,dz);record.barrier.visible=paved<1;
        }
        if(!record.crew)continue;
        const link=item.accessLink,crew=[];
        for(let i=0;i<4;i++){
          const edge=item.ring[Math.floor(item.ring.length*i/4)],end=item.ring[(Math.floor(item.ring.length*i/4)+1)%item.ring.length];
          let x=(edge[0]+end[0])/2,z=(edge[1]+end[1])/2;
          const dx=x-item.center[0],dz=z-item.center[1],len=Math.hypot(dx,dz)||1;
          x+=dx/len*1.8;z+=dz/len*1.8;
          const roadwork=link&&item.stage==='construction'&&i<2&&paved<1;
          if(roadwork){const t=Math.max(0,paved-.035*i);x=link.road[0]+(link.door[0]-link.road[0])*t+i;z=link.road[1]+(link.door[1]-link.road[1])*t;}
          else if(link&&item.stage==='construction'&&fraction<.08){
            const t=fraction/.08;
            x=link.road[0]*(1-t)+x*t;z=link.road[1]*(1-t)+z*t;
          }
          crew.push({x,z,index:i,role:'crew',rotation:Math.atan2(-dx,-dz),progress:state.minute*.2,route:{metres:1}});
        }
        record.crew(crew,height,Math.max(1,Math.min(3.4,9/camera.zoom)));
      }
      const hour=state.minute%1440/60;
      const daylight=T.MathUtils.smoothstep(hour,5.7,7.5)*(1-T.MathUtils.smoothstep(hour,17.7,19.6));
      skyLight.intensity=.68+daylight*.89;
      sun.intensity=.42+daylight*1.76;
      scene.fog.color.setRGB(.36+.22*daylight,.46+.27*daylight,.56+.16*daylight);
      renderer.render(scene,activeCamera());
      renderDirty=false;renderedMinute=state.minute;renderedZoom=camera.zoom;return true;
    },
    info:()=>renderer.info.render
  };
}
