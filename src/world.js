import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { distance, elevationSampler, extent, inside, midpoint, nearestOnSegment, project } from './geography.js';
import { options, expansionSites, rectangle, plannedWalkway } from './campus.js';
import { campusFrame, campusOutline, framePoint, inCampus, worldPoint } from './campus-frame.js';
import { visualStage } from './simulation.js';
import { navigation, onRoute } from './walking.js';
import { architectureFor, buildingForm, exterior, roofProfile, upgradeFinish, upgradeFrame } from './architecture.js';
import { activeWalkers, movementPlan, movementKey, roles } from './people.js';
import { citizenFactory, fitAsset, loadEpochsArt, scenery, structureAsset } from './epochs-art.js';

const roadWidths={primary:13,secondary:10,tertiary:12,tertiary_link:10,unclassified:8,residential:6,service:4,track:2.8,footway:2,path:2,pedestrian:3.5,steps:2,cycleway:2.4,campus_walk:4};
const footTypes=new Set(['footway','path','pedestrian','steps','cycleway','campus_walk']);
const palette={grass:0x8ba350,wood:0x628049,park:0x91a34e,parking:0x888b79,pitch:0x719852,beach:0xd2be8c,wetland:0x829d63,garden:0x91ae65};
const seed=n=>{const k=Math.sin(n*91.73+98.65)*43758.5453;return k-Math.floor(k);};
const asset=p=>import.meta.env.BASE_URL+'models/'+p;
const unitBox=new T.BoxGeometry(1,1,1);
const material=color=>new T.MeshLambertMaterial({color,side:T.DoubleSide});
const mWall=new Map();
const shadowPlane=new T.PlaneGeometry(1,1).rotateX(-Math.PI/2);
const shadowImage=new Uint8Array(32*32*4);
for(let i=0;i<32*32;i++){
  const radius=Math.hypot((i%32-15.5)/15.5,(Math.floor(i/32)-15.5)/15.5);
  shadowImage.set([50,67,41,Math.round(Math.max(0,1-radius)**1.6*90)],i*4);
}
const shadowTexture=new T.DataTexture(shadowImage,32,32);
shadowTexture.colorSpace=T.SRGBColorSpace;
shadowTexture.magFilter=T.LinearFilter;
shadowTexture.needsUpdate=true;
const contactMaterial=new T.MeshBasicMaterial({map:shadowTexture,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1});
function mat(color){ if(!mWall.has(color))mWall.set(color,material(color));return mWall.get(color); }
function box(group,x,y,z,w,h,d,color,rotation=0){
  const mesh=new T.Mesh(unitBox,mat(color));
  mesh.position.set(x,y,z);mesh.scale.set(w,h,d);mesh.rotation.y=rotation;
  mesh.castShadow=true;mesh.receiveShadow=true;
  group.add(mesh);
  return mesh;
}
function groupedBoxes(parent,parts){
  const matrix=new T.Object3D();
  const categories=Map.groupBy(parts,p=>p[6]);
  for(const [color,records] of categories){
    const mesh=new T.InstancedMesh(unitBox,mat(color),records.length);
    mesh.receiveShadow=true;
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
  const vertices=[];
  for(let i=0;i<ring.length;i++){
    const [x,z]=ring[i],[a,b]=ring[(i+1)%ring.length];
    vertices.push(x,bottom,z,a,top,b,a,bottom,b,x,bottom,z,x,top,z,a,top,b);
  }
  const geometry=new T.BufferGeometry();geometry.setAttribute('position',new T.Float32BufferAttribute(vertices,3));geometry.computeVertexNormals();
  return geometry;
}
function solid(parent,ring,base,height,color,roof){
  const walls=new T.Mesh(wallGeometry(ring,base,base+height),mat(color));
  const lid=new T.Mesh(polygon(ring,[],()=>base+height),mat(roof));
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
function addVertices(group,vertices,color){
  if(!vertices.length) return;
  const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(vertices,3));g.computeVertexNormals();
  group.add(new T.Mesh(g,mat(color)));
}
function waterIndex(map,source){
  return map.water.map(w=>{
    if(Number.isFinite(w.level))return {...w,box:extent(w.ring)};
    const samples=w.ring.map(q=>source(...q)).sort((a,b)=>a-b);
    const level=samples[Math.floor(samples.length*(w.pool?.5:.18))]+(w.pool?.25:.28);
    return {...w,level,box:extent(w.ring)};
  });
}
const includesPoint=(w,[x,z])=>x>=w.box[0]&&x<=w.box[2]&&z>=w.box[1]&&z<=w.box[3]&&inside([x,z],w.ring)&&!w.holes.some(h=>inside([x,z],h));
function terrainMesh(elev,bodies){
  const {cols,rows,frame:[l,t,r,b],heights}=elev;
  const positions=[],colors=[],indices=[];
  const flat=new T.Color(0x87a454), wet=new T.Color(0x789a4c), hill=new T.Color(0x547944), summit=new T.Color(0x749255);
  for(let j=0;j<rows;j++)for(let i=0;i<cols;i++){
    const x=l+(r-l)*i/(cols-1),z=t+(b-t)*j/(rows-1),k=i+j*cols,y=heights[k];
    const water=bodies.find(w=>includesPoint(w,[x,z]));
    positions.push(x,water?Math.min(y,water.level-1.6):y,z);
    const green=y<38?flat.clone().lerp(wet,.42+.26*seed(k)):hill.clone().lerp(summit,Math.min(1,(y-38)/250));
    green.multiplyScalar(.94+.08*seed(k+9)+.04*Math.sin(x*.012+z*.018));colors.push(green.r,green.g,green.b);
    if(i<cols-1&&j<rows-1)indices.push(k,k+cols,k+1,k+1,k+cols,k+cols+1);
  }
  const g=new T.BufferGeometry();
  g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('color',new T.Float32BufferAttribute(colors,3));
  g.setIndex(indices);g.computeVertexNormals();
  const land=new T.Mesh(g,new T.MeshLambertMaterial({vertexColors:true,side:T.DoubleSide,flatShading:true}));
  land.receiveShadow=true;
  return land;
}
function campusEdge(height,waters){
  const points=[];
  for(let side=0;side<campusOutline.length;side++){
    const a=campusOutline[side],b=campusOutline[(side+1)%4], count=Math.ceil(distance(a,b)/12);
    for(let i=0;i<count;i++){
      const p=a.map((value,k)=>value+(b[k]-value)*i/count);
      const water=waters.find(item=>includesPoint(item,p));
      points.push([p,water?.level??height(...p)]);
    }
  }
  const vertices=[];
  for(let i=0;i<points.length;i++){
    const [[x,z],top]=points[i], [[a,b],end]=points[(i+1)%points.length];
    vertices.push(x,top,z,a,end,b,a,-11,b,x,top,z,a,-11,b,x,-11,z);
  }
  const group=new T.Group();
  addVertices(group,vertices,0x627a58);
  return group;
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
  addVertices(group,surfaces[0],roof);
  addVertices(group,surfaces[1],new T.Color(roof).lerp(new T.Color(trim),.28).getHex());
  const top=rings.at(-1);
  group.add(new T.Mesh(polygon(top.map(([x,,z])=>[x,z]),[],()=>top[0][1]),mat(roof)));
}
function modelBuilding(item,stage,height,door,art){
  const group=new T.Group();group.userData.id=item.id;
  const ring=item.ring, base=Math.max(height(...item.center),...ring.map(p=>height(...p)))+.22;
  const bottom=Math.min(...ring.map(p=>height(...p)))-.25;
  const {wall,roof,trim}=architectureFor(item);
  const [l,t,r,b]=extent(ring),[cx,cz]=item.center,w=r-l,d=b-t;
  const work=stage!=='operational';
  const form=buildingForm(item);
  const isUpgrade=stage.startsWith('upgrade-');
  const targetHeight=isUpgrade?form.height+form.floorHeight:form.height;
  if(art){
    const cleared=['site','demolition'].includes(stage);
    const underConstruction=['foundation','frame','finishing'].includes(stage);
    const onTop=stage==='upgrade-fitout'?form.addedFloors+1:form.addedFloors;
    const rotation=door&&Math.abs(door[0]-cx)>Math.abs(door[1]-cz)?Math.sign(door[0]-cx)*Math.PI/2:door?.[1]<cz?Math.PI:0;
    const sideways=Math.abs(rotation)===Math.PI/2;
    if(!cleared){
      const shadow=new T.Mesh(shadowPlane,contactMaterial);
      shadow.position.set(cx+w*.13,height(cx+w*.13,cz-d*.15)+.49,cz-d*.15);
      shadow.scale.set(w*1.8,1,d*1.8);
      group.add(shadow);
    }
    solid(group,ring,bottom,base-bottom,0xb2a080,cleared?0xab855b:0xd1bd98);
    if(!cleared){
      const model=structureAsset(item,stage,art);
      const scale=stage==='foundation'?.12:stage==='frame'?.68:stage==='finishing'?.92:1;
      group.add(fitAsset(model,cx,base,cz,(sideways?d:w)*.96,item.height*scale,(sideways?w:d)*.96,rotation));
      if(!underConstruction&&door&&item.type!=='gate'){
        const canopy=new T.Group();
        canopy.position.set(door[0],base,door[1]);
        canopy.rotation.y=rotation;
        const accent=({teaching:0x5c8994,housing:0xc5856e,medical:0xb47165})[item.type]??0x829269;
        const width=Math.min(13,w*.27,d*.35);
        box(canopy,0,3.1,1.1,width,.45,4.4,accent);
        box(canopy,0,2.79,1.2,width*.9,.16,3.7,0xffdeb0);
        for(const offset of [-.44,.44])box(canopy,width*offset,1.4,2.85,.26,2.8,.26,0x627d78);
        group.add(canopy);
      }
      if(!underConstruction&&onTop){
        const finish=rectangle(item.center,w*.65,d*.65);
        solid(group,finish,base+item.height*.80,form.floorHeight*onTop+item.height*.20,0xbfa98a,0x647a70);
        const glazingY=base+item.height+form.floorHeight*(onTop-.5);
        const windows=[];
        for(let floor=0;floor<onTop;floor++){
          for(const offset of [-.21,-.07,.07,.21]){
            for(const z of [cz-d*.329,cz+d*.329])windows.push([cx+w*offset,glazingY-floor*form.floorHeight,z,w*.09,form.floorHeight*.52,.5,0x538993]);
            for(const x of [cx-w*.329,cx+w*.329])windows.push([x,glazingY-floor*form.floorHeight,cz+d*offset,.5,form.floorHeight*.52,d*.09,0x538993]);
          }
        }
        groupedBoxes(group,windows);
      }
      if(stage==='upgrade-frame')groupedBoxes(group,upgradeFrame(item,base+form.height,form.floorHeight));
    }
  } else
  if(stage==='site'||stage==='foundation'||stage==='demolition'){
    solid(group,ring,bottom,Math.max(.45,base-bottom+(stage==='site'?-.1:.6)),0xaa977d,stage==='site'?0xa98462:0xcbb9a5);
    if(stage==='foundation'||stage==='demolition'){
      for(const u of [-.25,0,.25])box(group,cx+w*u,base+.54,cz,1,.75,d*.65,0xc9c1ad);
    }
  } else {
    const h=stage==='frame'?item.height*.72:stage==='upgrade-fitout'?targetHeight:form.height;
    solid(group,ring,bottom,base-bottom,h>6?0xbab19a:wall,0xaca68f);
    solid(group,ring,base,Math.min(item.height,h),stage==='frame'?0xb7aea1:wall,stage==='frame'?0xaf9e8c:roof);
    if(h>item.height)solid(group,ring,base+item.height,h-item.height,upgradeFinish.wall,roof);
    if(stage!=='frame'){
      const framing=stage==='upgrade-frame';
      groupedBoxes(group,exterior(item,base,h,door,height,{roofDetail:!framing}));
      if(framing)groupedBoxes(group,upgradeFrame(item,base+h,form.floorHeight));
      else shapedRoof(group,item,base+h,roof,trim);
    }
  }
  if(work){
    const parts=[];
    const scaffold=isUpgrade||['frame','finishing','renovation'].includes(stage);
    const scaffoldHeight=stage==='upgrade-prep'?form.height+1:targetHeight;
    if(art&&scaffold)group.add(fitAsset(art.scaffold,cx,base,cz,w+6,scaffoldHeight,d+6));
    for(const x of [l-2,r+2]){
      for(let j=0;j<=Math.ceil(d/4);j++){
        const z=t-2+(d+4)*j/Math.ceil(d/4);
        parts.push([x,base+1,z,.3,2,.3,0xad6a36],[x,base+.68,z,.37,1.25,1.7,0xe1a542]);
        if(scaffold&&!art){
          parts.push([x,base+scaffoldHeight*.5,z,.22,scaffoldHeight,.22,0xdab85c]);
        }
      }
      if(scaffold&&!art)for(let y=2;y<scaffoldHeight;y+=3)parts.push([x,base+y,cz,1.9,.19,d+4,0xbe9a4c]);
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
function scenicHouses(scene,map,height,assets,skip){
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
  const batches=new Map();
  const push=(color,g)=>{if(!batches.has(color))batches.set(color,[]);batches.get(color).push(g.index?g.toNonIndexed():g);};
  for(const item of buildings.filter(b=>!chosen.has(b.id))){
    const [x,z]=midpoint(item.ring), top=height(x,z)+.5;
    const h=Number(item.height)||Math.max(5,(Number(item['building:levels'])||2)*3.2);
    push(0xd5c7ae,wallGeometry(item.ring,top-4,top+h));push(0xab836b,polygon(item.ring,[],()=>top+h));
  }
  for(const [color,gs] of batches)scene.add(new T.Mesh(mergeGeometries(gs),mat(color)));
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
    if(expansionSites(map).some(s=>inside([x,z],rectangle(s.center,s.width+15,s.depth+15))))continue;
    if(y<65 && roads.some(([a,b])=>Math.abs(x-(a[0]+b[0])/2)<Math.abs(a[0]-b[0])/2+7&&Math.abs(z-(a[1]+b[1])/2)<Math.abs(a[1]-b[1])/2+7))continue;
    points.push([x,y,z,8+seed(i)*13]);
  }
  trees.forEach((tree,j)=>{
    const subset=points.filter((_,i)=>i%trees.length===j), transform=new T.Object3D();
    const mesh=new T.InstancedMesh(tree.geometry,tree.material,subset.length);
    subset.forEach(([x,y,z,h],i)=>{
      transform.position.set(x,y-.22,z);transform.scale.setScalar(h/tree.height);transform.rotation.y=i*2.399;transform.updateMatrix();mesh.setMatrixAt(i,transform.matrix);
    });
    scene.add(mesh);
  });
}
function epochsLandscaping(scene,map,height,waters,art,objects){
  const obstacles=[...objects,...map.areas.filter(area=>['parking','pitch'].includes(area.kind)),
    ...expansionSites(map).map(s=>({ring:rectangle(s.center,s.width+16,s.depth+16)}))]
    .map(item=>({...item,holes:[],box:extent(item.ring)}));
  const segments=map.roads.flatMap(road=>road.points.slice(1).map((b,i)=>{
    const a=road.points[i], width=(roadWidths[road.type]??7)/2+7;
    return {a,b,width,box:extent([a,b])};
  }));
  const plantings=new Map(scenery.map(name=>[name,[]]));
  for(let i=0;i<3250;i++){
    const p=worldPoint([(seed(i+1)*2-1)*campusFrame.halfWidth,(seed(i+592)*2-1)*campusFrame.halfDepth]);
    const [x,z]=p, y=height(x,z);
    const grove=(Math.sin(x/102+z/83)+Math.cos(z/72-x/113))*.24+.5;
    const random=seed(i+125);
    if(random>.18+grove*.80||!inCampus(p,12)||waters.some(w=>includesPoint(w,p))||obstacles.some(a=>includesPoint(a,p)))continue;
    if(segments.some(({a,b,width,box:[l,t,r,d]})=>x>=l-width&&x<=r+width&&z>=t-width&&z<=d+width&&
      distance(p,nearestOnSegment(p,a,b))<width))continue;
    const variant=seed(i+422);
    const name=variant<.36?'treeLarge':variant<.55?'treeSmall':variant<.68?'pine':variant<.84?'bush':variant<.95?'flowers':'rock';
    const high=variant<.68;
    plantings.get(name).push([x,y,z,high?9+seed(i+61)*12:2+seed(i+61)*3,i*2.399]);
  }
  const transform=new T.Object3D();
  const trees=plantings.get('treeLarge').concat(plantings.get('treeSmall'),plantings.get('pine'));
  const shadows=new T.InstancedMesh(shadowPlane,contactMaterial,trees.length);
  trees.forEach(([x,y,z,h],i)=>{
    transform.position.set(x+h*.18,y+.39,z-h*.16);
    transform.rotation.set(0,-.65,0);
    transform.scale.set(h*1.3,1,h*.8);
    transform.updateMatrix();shadows.setMatrixAt(i,transform.matrix);
  });
  scene.add(shadows);
  for(const [name,points] of plantings){
    const asset=art[name], size=asset.bounds.getSize(new T.Vector3()), center=asset.bounds.getCenter(new T.Vector3());
    asset.scene.updateMatrixWorld(true);
    asset.scene.traverse(part=>{
      if(!part.isMesh)return;
      const geometry=part.geometry.clone().applyMatrix4(part.matrixWorld).translate(-center.x,-asset.bounds.min.y,-center.z);
      const batch=new T.InstancedMesh(geometry,part.material,points.length);
      batch.castShadow=['treeLarge','treeSmall','pine'].includes(name);
      points.forEach(([x,y,z,h,rotation],i)=>{
        transform.position.set(x,y-.18,z);transform.rotation.y=rotation;
        transform.scale.setScalar(h/size.y);transform.updateMatrix();
        batch.setMatrixAt(i,transform.matrix);
      });
      scene.add(batch);
    });
  }
}
export async function makeWorld(canvas,map,terrain,initial,onSelect){
  const height=elevationSampler(terrain), waters=waterIndex(map,height);
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
  renderer.outputColorSpace=T.SRGBColorSpace;
  if(map.compact)renderer.clippingPlanes=campusOutline.map(([x,z],i)=>{
    const [nextX,nextZ]=campusOutline[(i+1)%4];
    const normal=new T.Vector3(z-nextZ,0,nextX-x).normalize();
    return new T.Plane().setFromNormalAndCoplanarPoint(normal,new T.Vector3(x,0,z).addScaledVector(normal,-.02));
  });
  const scene=new T.Scene();
  scene.background=new T.Color(0xadc6c1);scene.fog=new T.FogExp2(0xc7d8bd,.00009);
  scene.add(new T.HemisphereLight(0xfff4cf,0x668157,2.05));
  const sun=new T.DirectionalLight(0xffe0a0,2.05);
  sun.position.set(-520,1250,370);
  scene.add(sun);
  const camera=new T.OrthographicCamera(-900,900,550,-550,.2,11500);
  const controls=new OrbitControls(camera,canvas);
  let renderDirty=true, renderedMinute=-1, renderedZoom=-1, following=null;
  controls.addEventListener('change',()=>{renderDirty=true;});
  controls.enableDamping=true;controls.dampingFactor=.12;controls.minZoom=map.compact?.7:.28;controls.maxZoom=19;controls.maxPolarAngle=Math.PI*.44;controls.minPolarAngle=.04;
  controls.mouseButtons={LEFT:T.MOUSE.PAN,MIDDLE:T.MOUSE.DOLLY,RIGHT:T.MOUSE.ROTATE};
  controls.touches={ONE:T.TOUCH.PAN,TWO:T.TOUCH.DOLLY_PAN};
  controls.screenSpacePanning=false;
  controls.listenToKeyEvents(canvas);
  canvas.addEventListener('keydown',e=>{if(e.key.startsWith('Arrow'))following=null;});
  const campus=map.compact?campusFrame.center:[245,-108];
  const defaultCamera=map.compact?new T.Vector3(Math.sin(campusFrame.yaw)*970,800,Math.cos(campusFrame.yaw)*970):new T.Vector3(-560,920,1000);
  const homeZoom=()=>map.compact?Math.min(1.08,Math.max(.7,canvas.clientWidth/Math.max(1,canvas.clientHeight)*.72)):1.05;
  function focus(point=campus,zoom=homeZoom(),reset=false){
    following=null;
    const next=new T.Vector3(point[0],height(...point)+4,point[1]);
    const delta=reset?defaultCamera:camera.position.clone().sub(controls.target);
    controls.target.copy(next);camera.position.copy(next).add(delta);camera.zoom=zoom;camera.updateProjectionMatrix();controls.update();
  }
  function streetView(point,zoom){
    focus(point,zoom);
    const offset=camera.position.clone().sub(controls.target);
    offset.y=Math.hypot(offset.x,offset.z)*Math.tan(Math.PI/7);
    camera.position.copy(controls.target).add(offset);controls.update();
  }
  focus(campus,homeZoom(),true);
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight, aspect=w/Math.max(1,h);
    const size=map.compact?Math.max(642,490/aspect):690;
    camera.left=-size*aspect;camera.right=size*aspect;camera.top=size;camera.bottom=-size;
    camera.updateProjectionMatrix();renderer.setSize(w,h,false);
    renderDirty=true;
  }
  new ResizeObserver(resize).observe(canvas);resize();
  const land=terrainMesh(terrain,waters);scene.add(land);
  if(map.compact)scene.add(campusEdge(height,waters));
  const layers={ground:new T.Group(),water:new T.Group(),roads:new T.Group(),reserves:new T.Group(),buildings:new T.Group(),trails:new T.Group(),people:new T.Group()};
  Object.values(layers).forEach(o=>scene.add(o));
  const waterTime={value:0};
  const lakeMaterial=new T.MeshBasicMaterial({color:0x509497,side:T.DoubleSide});
  if(map.compact)lakeMaterial.onBeforeCompile=shader=>{
    shader.uniforms.campusTime=waterTime;
    shader.vertexShader='varying vec2 lakePosition;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nlakePosition = position.xz;');
    shader.fragmentShader='uniform float campusTime; varying vec2 lakePosition;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
      float waves=sin(lakePosition.x*.15+lakePosition.y*.67-campusTime*.52
        +1.2*sin(lakePosition.x*.11-lakePosition.y*.024));
      float glints=smoothstep(.94,1.0,waves)*smoothstep(.2,.98,sin(lakePosition.x*.21+lakePosition.y*.055+campusTime*.13));
      diffuseColor.rgb*=.92+.08*sin(lakePosition.y*.035+lakePosition.x*.016);
      diffuseColor.rgb+=glints*.033;
    `);
  };
  for(const water of waters){
    const {ring,holes,level}=water;
    layers.water.add(new T.Mesh(polygon(ring,holes,()=>level),water.pool?new T.MeshBasicMaterial({color:0x75cbd0,side:T.DoubleSide}):lakeMaterial));
    const shores=[];
    ribbon([...ring,ring[0]],4.4,()=>level,.10,shores);
    addVertices(layers.water,shores,water.pool?0xcacbb1:0x9ab68a);
  }
  const groundBatches=new Map();
  for(const a of map.areas){
    const color=palette[a.kind]??(a.kind.includes('parking')?palette.parking:null);
    if(!color)continue;
    if(!groundBatches.has(color))groundBatches.set(color,[]);
    groundBatches.get(color).push(polygonSurface(a.ring,height,.17));
  }
  for(const [color,geometries] of groundBatches)layers.ground.add(new T.Mesh(mergeGeometries(geometries),mat(color)));
  const roadFill=[],footFill=[],entranceFill=[],roadEdge=[],marks=[];
  for(const road of map.compact?map.roads:[...map.roads,plannedWalkway]){
    const width=roadWidths[road.type]??7;
    if(road.type==='campus_walk')ribbon(road.points,width,height,.39,entranceFill);
    else if(footTypes.has(road.type))ribbon(road.points,width,height,.32,footFill);
    else{
      ribbon(road.points,width+2.8,height,.23,roadEdge);
      ribbon(road.points,width,height,.30,roadFill);
      if(width>=8)for(let i=1;i<road.points.length;i++){
        const a=road.points[i-1],b=road.points[i],length=distance(a,b);
        for(let s=3;s<length-2;s+=9){
          const point=t=>a.map((v,k)=>v+(b[k]-v)*t/length);
          ribbon([point(s),point(s+2.4)],.25,height,.37,marks);
        }
      }
    }
  }
  addVertices(layers.roads,roadEdge,0xbfb08a);addVertices(layers.roads,roadFill,0x858572);
  addVertices(layers.roads,footFill,0xd7bb78);addVertices(layers.roads,marks,0xe7daba);
  addVertices(layers.roads,entranceFill,0xe6c78a);
  const grounds=[];
  for(const a of map.areas.filter(p=>p.kind==='parking'||p.kind==='pitch')){
    const [l,t,r,b]=extent(a.ring);
    if(a.kind==='parking'){
      for(let x=l+4;x<r-1;x+=3.8) if(inside([x,t+3],a.ring)&&inside([x,t+8],a.ring))ribbon([[x,t+3],[x,t+8]],.2,height,.32,grounds);
    } else if(r-l>20&&b-t>12){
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
  for(const site of expansionSites(map)){
    const ring=rectangle(site.center,site.width,site.depth);
    const overlay=new T.Mesh(polygonSurface(ring,height,.37),new T.MeshBasicMaterial({color:0x9fe1a2,transparent:true,opacity:.19,side:T.DoubleSide,depthWrite:false}));
    layers.reserves.add(overlay);
    const outline=[];ribbon([...ring,ring[0]],1.3,height,.40,outline);addVertices(layers.reserves,outline,0x479c70);
  }
  layers.reserves.visible=false;
  const art=await loadEpochsArt();
  if(map.compact){
    epochsLandscaping(scene,map,height,waters,art,initial);
  }else{
    const loader=new GLTFLoader();
    const [trees,tall,houseA,houseB,houseC,fountain]=await Promise.all([
      'grass-trees.glb','grass-trees-tall.glb','building-small-a.glb','building-small-b.glb','building-small-c.glb',
      'pavement-fountain.glb'].map(p=>loader.loadAsync(asset(p))));
    scenicHouses(scene,map,height,[houseA,houseB,houseC],new Set(initial.flatMap(item=>[Number(item.id),item.sourceBuilding])));
    landscaping(scene,map,height,waters,[trees,tall]);
    for(const p of [project(101.14114,4.33581),project(101.14393,4.33970)]){
      const prop=fountain.scene.clone();
      const size=new T.Box3().setFromObject(prop).getSize(new T.Vector3());
      prop.scale.setScalar(7/Math.max(size.x,size.z));prop.position.set(p[0],height(...p)+.15,p[1]);scene.add(prop);
    }
  }
  const navigationObstacles=initial.filter(item=>item.stage!=='demolished');
  let nav=navigation(map,navigationObstacles);
  const meshes=new Map(), avatars=new Map();
  const citizens=citizenFactory(art), pool=[];
  function avatar(walker){
    if(avatars.has(walker.id))return avatars.get(walker.id);
    let model=pool.pop();
    if(!model){
      model=citizens.create();
      layers.people.add(model.mesh);
    }
    citizens.dress(model,walker);
    model.mesh.visible=true;
    avatars.set(walker.id,model);
    return model;
  }
  const markers=new T.InstancedMesh(new T.SphereGeometry(1,10,7),new T.MeshBasicMaterial({color:0xffffff}),240);
  markers.frustumCulled=false;
  layers.people.add(markers);
  const ghost=new T.Group();scene.add(ghost);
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
    const nextObstacles=state.objects.filter(item=>item.stage!=='demolished');
    if(map.compact&&(nextObstacles.length!==navigationObstacles.length||nextObstacles.some((item,i)=>item!==navigationObstacles[i]))){
      navigationObstacles.splice(0,navigationObstacles.length,...nextObstacles);
      nav=navigation(map,navigationObstacles);
      lastRouteKey='';
    }
    for(const item of state.objects){
      const stage=visualStage(state,item), signature=stage+'/'+item.level;
      if(meshes.get(item.id)?.signature===signature)continue;
      renderDirty=true;
      const old=meshes.get(item.id)?.mesh;
      if(old){old.removeFromParent();old.traverse(m=>{if(m.geometry&&m.geometry!==unitBox&&m.geometry!==shadowPlane&&!sharedGeometry.has(m.geometry))m.geometry.dispose();});}
      if(stage==='demolished'){meshes.set(item.id,{signature});continue;}
      const mesh=modelBuilding(item,stage,height,nav.entrance(item),map.compact?art:null);layers.buildings.add(mesh);
      if(map.compact&&item.stage==='operational'&&!map.entrances.has(item.id)){
        const approach=nav.approach(item), vertices=[];
        if(approach)ribbon(approach,4,height,.39,vertices);
        addVertices(mesh,vertices,0xe6c78a);
      }
      meshes.set(item.id,{signature,mesh});
    }
  }
  const sharedGeometry=new Set();
  for(const entry of Object.values(art))entry.scene.traverse(o=>{if(o.geometry)sharedGeometry.add(o.geometry);});
  let lastRouteKey='', trips=[], walkers=[], selectedWalker=null;
  const transform=new T.Object3D(), clipPosition=new T.Vector3(), markerColor=new T.Color();
  const followTarget=new T.Vector3();
  function centreWalker({x,z}){
    followTarget.set(x,height(x,z)+1.25,z);
    camera.position.addScaledVector(controls.target,-1).add(followTarget);
    controls.target.copy(followTarget);controls.update();
    camera.updateMatrixWorld();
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
      clipPosition.set(walker.x,height(walker.x,walker.z)+1.8,walker.z).project(camera);
      walker.inCamera=Math.abs(clipPosition.x)<1.07&&Math.abs(clipPosition.y)<1.07;
    }
    const tracked=walkers.find(walker=>walker.id===selectedWalker?.id);
    if(selectedWalker&&(!tracked||tracked.route!==selectedWalker.route)){
      selectedWalker=tracked??null;paintRoute(tracked);
    }
    const close=walkers.filter(walker=>walker.inCamera).sort((a,b)=>
      distance([a.x,a.z],[controls.target.x,controls.target.z])-distance([b.x,b.z],[controls.target.x,controls.target.z])
    ).slice(0,canvas.clientWidth<620?40:64);
    const detail=new Set(close.map(walker=>walker.id));
    for(const [id,model] of avatars)if(!detail.has(id)){
      model.mesh.visible=false;pool.push(model);avatars.delete(id);
    }
    for(const walker of close){
      const {mesh,mixer,duration}=avatar(walker);
      mesh.position.set(walker.x,height(walker.x,walker.z)+.28,walker.z);
      mesh.rotation.y=walker.rotation;
      mesh.scale.setScalar(T.MathUtils.clamp(3.0/camera.zoom,1,3.3));
      mixer.setTime((walker.progress*walker.route.metres*.62+walker.index*.09)%duration);
    }
    const visible=walkers.filter(walker=>walker.inCamera&&!detail.has(walker.id));
    markers.count=visible.length;
    visible.forEach((walker,i)=>{
      const selected=walker.id===selectedWalker?.id;
      const size=selected?radius*1.45:radius;
      transform.position.set(walker.x,height(walker.x,walker.z)+.75,walker.z);
      transform.scale.set(size,Math.max(.25,size*.55),size);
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
    ray.setFromCamera(pointer,camera);
    const point=ray.intersectObject(land)[0]?.point;
    return point&&(!map.compact||inCampus([point.x,point.z]))?[point.x,point.z]:null;
  }
  let down=null;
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
      const p=labelPoint([walker.x,walker.z],1.7*T.MathUtils.clamp(3/camera.zoom,1,3.3)), gap=distance([p.x,p.y],mouse);
      if(gap<nearest){nearest=gap;agent=walker;}
    }
    const picked=ray.intersectObjects(layers.buildings.children,true)[0]?.object;
    let owner=picked;
    while(owner&&owner.userData.id===undefined)owner=owner.parent;
    onSelect(point,owner?.userData.id,agent);
  });
  function labelPoint(point,y){
    const p=new T.Vector3(point[0],height(...point)+y,point[1]).project(camera);
    return {x:(p.x+1)*canvas.clientWidth/2,y:(1-p.y)*canvas.clientHeight/2,visible:(!map.compact||inCampus(point))&&p.z>-1&&p.z<1&&Math.abs(p.x)<1&&Math.abs(p.y)<1};
  }
  return {height,focus,home:()=>focus(campus,homeZoom(),true),hit,labelPoint,sync,camera,controls,state:()=>currentState,
    walkers:()=>walkers,
    trackWalker(walker){
      following=null;selectedWalker=walker??null;paintRoute(walker);
    },
    followingWalker:()=>following?.id,
    startFollowing(walker){
      streetView([walker.x,walker.z],Math.max(14,camera.zoom));
      following=walker;centreWalker(walker);
    },
    stopFollowing(){following=null;},
    rotate(amount){
      const offset=camera.position.clone().sub(controls.target);
      offset.applyAxisAngle(new T.Vector3(0,1,0),amount);
      camera.position.copy(controls.target).add(offset);controls.update();
    },
    streetView,
    north:()=>{const delta=camera.position.clone().sub(controls.target);const east=Math.hypot(delta.x,delta.z);
      camera.position.copy(controls.target).add(new T.Vector3(0,delta.y,Math.max(2,east)));controls.update();},
    setBuild(show){layers.reserves.visible=show;if(!show)clearOutline(ghost);renderDirty=true;},
    ghost(type,p,valid){if(type&&p)outline(ghost,rectangle(p,options[type].width,options[type].depth),valid?0x75edb2:0xff8460,2.2);else clearOutline(ghost);},
    highlight(item){if(selected===item?.id)return;selected=item?.id;if(item)outline(selection,item.ring,0xffd970,2.3);else clearOutline(selection);},
    render(state){
      controls.update();
      if(map.compact){
        const [u,v]=framePoint([controls.target.x,controls.target.z]);
        const target=worldPoint([T.MathUtils.clamp(u,-campusFrame.halfWidth,campusFrame.halfWidth),
          T.MathUtils.clamp(v,-campusFrame.halfDepth,campusFrame.halfDepth)]);
        camera.position.x+=target[0]-controls.target.x;camera.position.z+=target[1]-controls.target.z;
        controls.target.x=target[0];controls.target.z=target[1];
      }
      if(!renderDirty&&renderedMinute===state.minute&&renderedZoom===camera.zoom)return;
      camera.updateMatrixWorld();
      waterTime.value=state.minute;
      updateAgents(state);renderer.render(scene,camera);
      renderDirty=false;renderedMinute=state.minute;renderedZoom=camera.zoom;
    },
    info:()=>renderer.info.render
  };
}
