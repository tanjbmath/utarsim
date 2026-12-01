import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { distance, elevationSampler, extent, inside, midpoint, project } from './geography.js';
import { options, siteDefinitions, rectangle, plannedWalkway } from './campus.js';
import { HOUR, metrics, visualStage } from './simulation.js';
import { navigation, onRoute } from './walking.js';

const colors={teaching:0xe8d3aa,services:0xe5c6b7,administration:0xf1d9ab,workshop:0xc8d8d3,hall:0xe6b582,
  sport:0xe0d7b7,medical:0xe0e3d1,housing:0xf1c6a4,gate:0xf6e7c4};
const roadWidths={primary:13,secondary:10,tertiary:9,unclassified:7,residential:6,service:4,track:2.8,footway:1.7,path:1.6,pedestrian:3.5,steps:2,cycleway:2.4};
const footTypes=new Set(['footway','path','pedestrian','steps','cycleway']);
const palette={grass:0x98b768,wood:0x537e4c,park:0x8aaf61,parking:0x85908b,pitch:0x77a15e,beach:0xd2be8c,wetland:0x829d63,garden:0x91ae65};
const levels=['site','foundation','frame','finishing'];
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
    const samples=w.ring.map(q=>source(...q)).sort((a,b)=>a-b);
    const level=samples[Math.floor(samples.length*(w.pool?.5:.18))]+(w.pool?.25:.28);
    return {...w,level,box:extent(w.ring)};
  });
}
const includesPoint=(w,[x,z])=>x>=w.box[0]&&x<=w.box[2]&&z>=w.box[1]&&z<=w.box[3]&&inside([x,z],w.ring)&&!w.holes.some(h=>inside([x,z],h));
function terrainMesh(elev,bodies){
  const {cols,rows,frame:[l,t,r,b],heights}=elev;
  const positions=[],colors=[],indices=[];
  const flat=new T.Color(0x9caf72), wet=new T.Color(0x8daf67), hill=new T.Color(0x577b52), summit=new T.Color(0x72956a);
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
function facade(group,item,base,activeHeight){
  const parts=[], trim=item.type==='housing'?0xc47757:0xe3e2cf;
  const window=item.type==='housing'?0x52777d:0x426e77;
  const ring=item.ring, floors=Math.max(1,Math.floor(activeHeight/3.7));
  for(let i=0;i<ring.length;i++){
    const a=ring[i], b=ring[(i+1)%ring.length], length=distance(a,b);
    if(length<2.2)continue;
    const [dx,dz]=[(b[0]-a[0])/length,(b[1]-a[1])/length];
    const ang=Math.atan2(-dz,dx);
    const [x,z]=midpoint([a,b]);
    parts.push([x,base+activeHeight+.14,z,length,.38,.48,trim,ang]);
    const panels=Math.floor(length/(item.type==='hall'?7:4.4));
    for(let f=0;f<floors;f++)for(let j=0;j<panels;j++){
      const step=(j+.5)*length/panels, y=base+1.85+f*3.55;
      if(y+1>base+activeHeight) continue;
      parts.push([a[0]+dx*step,y,a[1]+dz*step,Math.min(3.1,length/panels*.67),1.52,.32,window,ang]);
    }
  }
  const [l,t,r,b]=extent(ring),[x,z]=item.center;
  if(item.type==='hall'||item.code==='A') {
    const size=Math.min(r-l,b-t);
    if(inside([x,z],ring)){
      box(group,x,base+activeHeight+size*.12,z,size*.62,size*.24,size*.62,item.type==='hall'?0xad674a:0x963f37);
      box(group,x,base+activeHeight+size*.247,z,size*.67,.7,size*.67,0xc58f61);
    }
  }
  if(item.type==='medical'&&inside(item.center,ring)){
    box(group,x,base+activeHeight+.23,z,12,.4,4,0xc0514c);box(group,x,base+activeHeight+.25,z,4,.4,12,0xc0514c);
  }
  groupedBoxes(group,parts);
}
function modelBuilding(item,stage,height,door){
  const group=new T.Group();group.userData.id=item.id;
  const ring=item.ring, base=Math.max(height(...item.center),...ring.map(p=>height(...p)))+.22;
  const bottom=Math.min(...ring.map(p=>height(...p)))-.25;
  const wall=colors[item.type]??0xe3c6ad;
  const roof=item.type==='housing'?0xae674d:item.type==='workshop'?0x6b8587:0x9a8b73;
  const [l,t,r,b]=extent(ring),[cx,cz]=item.center,w=r-l,d=b-t;
  const work=stage!=='operational';
  if(stage==='site'||stage==='foundation'||stage==='demolition'){
    solid(group,ring,bottom,Math.max(.45,base-bottom+(stage==='site'?-.1:.6)),0xaa977d,stage==='site'?0xa98462:0xcbb9a5);
    if(stage==='foundation'||stage==='demolition'){
      for(const u of [-.25,0,.25])box(group,cx+w*u,base+.54,cz,1,.75,d*.65,0xc9c1ad);
    }
  } else {
    const h=stage==='frame'?item.height*.72:item.height;
    solid(group,ring,bottom,base-bottom,h>6?0xbab19a:wall,0xaca68f);
    solid(group,ring,base,h,stage==='frame'?0xb7aea1:wall,stage==='frame'?0xaf9e8c:roof);
    if(stage!=='frame') facade(group,item,base,h);
    if(door&&stage!=='frame'){
      const [x,z]=door;
      const edge=ring.map((a,i)=>[a,ring[(i+1)%ring.length]]).sort((a,b)=>distance(midpoint(a),door)-distance(midpoint(b),door))[0];
      const yaw=Math.atan2(-(edge[1][1]-edge[0][1]),edge[1][0]-edge[0][0]);
      box(group,x,base+1.22,z,Math.min(5.8,w*.36),2.55,.6,0x284b51,yaw);
      box(group,x,base+2.9,z,Math.min(7.2,w*.52),.45,3.0,0xddbe76,yaw);
    }
  }
  if(work){
    const parts=[];
    for(const x of [l-2,r+2]){
      for(let j=0;j<=Math.ceil(d/4);j++){
        const z=t-2+(d+4)*j/Math.ceil(d/4);
        parts.push([x,base+1,z,.3,2,.3,0xad6a36],[x,base+.68,z,.37,1.25,1.7,0xe1a542]);
        if(['frame','finishing','renovation','upgrade'].includes(stage)){
          parts.push([x,base+item.height*.5,z,.22,item.height,.22,0xdab85c]);
        }
      }
      if(['frame','finishing','renovation','upgrade'].includes(stage))for(let y=2;y<item.height;y+=3)parts.push([x,base+y,cz,1.9,.19,d+4,0xbe9a4c]);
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
    if(siteDefinitions.some(s=>inside([x,z],rectangle(s.center,s.width+15,s.depth+15))))continue;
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
export async function makeWorld(canvas,map,terrain,initial,onSelect){
  const height=elevationSampler(terrain), waters=waterIndex(map,height);
  const renderer=new T.WebGLRenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.65));
  renderer.outputColorSpace=T.SRGBColorSpace;
  const scene=new T.Scene();
  scene.background=new T.Color(0xbccddb);scene.fog=new T.FogExp2(0xc0d1db,.00019);
  scene.add(new T.HemisphereLight(0xf7f5dc,0x789088,2.35));
  const sun=new T.DirectionalLight(0xffe1ae,1.9);sun.position.set(-700,1100,-550);scene.add(sun);
  const camera=new T.OrthographicCamera(-900,900,550,-550,.2,11500);
  const controls=new OrbitControls(camera,canvas);
  let renderDirty=true, renderedMinute=-1, renderedZoom=-1;
  controls.addEventListener('change',()=>{renderDirty=true;});
  controls.enableDamping=true;controls.dampingFactor=.12;controls.minZoom=.28;controls.maxZoom=19;controls.maxPolarAngle=Math.PI*.44;controls.minPolarAngle=.04;
  controls.mouseButtons={LEFT:T.MOUSE.ROTATE,MIDDLE:T.MOUSE.DOLLY,RIGHT:T.MOUSE.PAN};
  const campus=[245,-108];
  const defaultCamera=new T.Vector3(-560,920,1000);
  function focus(point=campus,zoom=1,reset=false){
    const next=new T.Vector3(point[0],height(...point)+4,point[1]);
    const delta=reset?defaultCamera:camera.position.clone().sub(controls.target);
    controls.target.copy(next);camera.position.copy(next).add(delta);camera.zoom=zoom;camera.updateProjectionMatrix();controls.update();
  }
  focus(campus,1.05,true);
  function resize(){
    const w=canvas.clientWidth,h=canvas.clientHeight, aspect=w/Math.max(1,h);
    camera.left=-690*aspect;camera.right=690*aspect;camera.top=690;camera.bottom=-690;
    camera.updateProjectionMatrix();renderer.setSize(w,h,false);
    renderDirty=true;
  }
  new ResizeObserver(resize).observe(canvas);resize();
  const land=terrainMesh(terrain,waters);scene.add(land);
  const layers={ground:new T.Group(),water:new T.Group(),roads:new T.Group(),reserves:new T.Group(),buildings:new T.Group(),trails:new T.Group(),people:new T.Group()};
  Object.values(layers).forEach(o=>scene.add(o));
  for(const water of waters){
    const {ring,holes,level}=water;
    layers.water.add(new T.Mesh(polygon(ring,holes,()=>level),new T.MeshBasicMaterial({color:water.pool?0x75cbd0:0x498f93,side:T.DoubleSide})));
    const shores=[];
    ribbon([...ring,ring[0]],2.8,()=>level,.10,shores);
    addVertices(layers.water,shores,water.pool?0xcacbb1:0x84b4a0);
  }
  const groundBatches=new Map();
  for(const a of map.areas){
    const color=palette[a.kind]??(a.kind.includes('parking')?palette.parking:null);
    if(!color)continue;
    if(!groundBatches.has(color))groundBatches.set(color,[]);
    groundBatches.get(color).push(polygonSurface(a.ring,height,.17));
  }
  for(const [color,geometries] of groundBatches)layers.ground.add(new T.Mesh(mergeGeometries(geometries),mat(color)));
  const roadFill=[],footFill=[],roadEdge=[],marks=[];
  for(const road of [...map.roads,plannedWalkway]){
    const width=roadWidths[road.type]??7;
    if(footTypes.has(road.type))ribbon(road.points,width,height,.32,footFill);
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
  addVertices(layers.roads,roadEdge,0xc6c5b2);addVertices(layers.roads,roadFill,0x717e7b);
  addVertices(layers.roads,footFill,0xe0d3a7);addVertices(layers.roads,marks,0xe7daba);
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
  for(const site of siteDefinitions){
    const ring=rectangle(site.center,site.width,site.depth);
    const overlay=new T.Mesh(polygonSurface(ring,height,.37),new T.MeshBasicMaterial({color:0x9fe1a2,transparent:true,opacity:.19,side:T.DoubleSide,depthWrite:false}));
    layers.reserves.add(overlay);
    const outline=[];ribbon([...ring,ring[0]],1.3,height,.40,outline);addVertices(layers.reserves,outline,0x479c70);
  }
  layers.reserves.visible=false;
  const loader=new GLTFLoader();
  const [trees,tall,houseA,houseB,houseC,person,fountain]=await Promise.all([
    'grass-trees.glb','grass-trees-tall.glb','building-small-a.glb','building-small-b.glb','building-small-c.glb',
    'people/character.glb','pavement-fountain.glb'].map(p=>loader.loadAsync(asset(p))));
  scenicHouses(scene,map,height,[houseA,houseB,houseC],new Set(initial.flatMap(item=>[Number(item.id),item.sourceBuilding])));
  landscaping(scene,map,height,waters,[trees,tall]);
  for(const p of [project(101.14114,4.33581),project(101.14393,4.33970)]){
    const prop=fountain.scene.clone();
    const size=new T.Box3().setFromObject(prop).getSize(new T.Vector3());
    prop.scale.setScalar(7/Math.max(size.x,size.z));prop.position.set(p[0],height(...p)+.15,p[1]);scene.add(prop);
  }
  const nav=navigation(map), meshes=new Map(), agents=[];
  const walk=person.animations.find(a=>a.name==='walk');
  for(let i=0;i<44;i++){
    const object=person.scene.clone();
    const scale=new T.Box3().setFromObject(object).getSize(new T.Vector3());
    object.scale.setScalar(2.5/scale.y);
    const mixer=new T.AnimationMixer(object);
    mixer.clipAction(walk).play();object.visible=false;object.userData.agent=i;layers.people.add(object);
    agents.push({object,mixer});
  }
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
    for(const item of state.objects){
      const stage=visualStage(state,item), signature=stage+'/'+item.level;
      if(meshes.get(item.id)?.signature===signature)continue;
      renderDirty=true;
      const old=meshes.get(item.id)?.mesh;
      if(old){old.removeFromParent();old.traverse(m=>{if(m.geometry&&m.geometry!==unitBox)m.geometry.dispose();});}
      if(stage==='demolished'){meshes.set(item.id,{signature});continue;}
      const mesh=modelBuilding(item,stage,height,nav.entrance(item));layers.buildings.add(mesh);
      meshes.set(item.id,{signature,mesh});
    }
  }
  let lastRouteKey='', trips=[];
  function updateAgents(state){
    const dayMinute=state.minute%(24*HOUR), time=dayMinute/HOUR;
    const active=state.objects.filter(b=>b.stage==='operational');
    const key=active.map(x=>x.id).join();
    if(lastRouteKey!==key){
      lastRouteKey=key;
      const homes=active.filter(b=>b.type==='housing');
      const classes=active.filter(b=>b.type==='teaching');
      const cafes=active.filter(b=>b.type==='services');
      trips=homes.flatMap((home,i)=>classes.slice(0,7).flatMap((lesson,j)=>{
        const cafe=cafes[(i+j)%cafes.length];
        return [[home,lesson,7.2+(j%4)*.38,'Walking to class'],
          ...(cafe?[[lesson,cafe,11.8+(j%5)*.22,'Heading to lunch'],[cafe,lesson,13.2+(j%5)*.18,'Returning to class']]:[]),
          [lesson,home,16.6+(j%6)*.28,'Heading home']];
      })).map(([from,to,start,activity])=>({from,to,start,activity,route:nav.route(from,to)})).filter(trip=>trip.route?.metres>5);
    }
    const demand=Math.min(1,metrics(state).students/2500);
    const scheduled=trips.filter(({route,start})=>time>=start&&time<start+route.metres/2900+.13);
    agents.forEach((a,i)=>{
      const trip=scheduled[i];
      const show=Boolean(trip)&&i<Math.ceil(scheduled.length*demand);
      a.object.visible=show;
      if(!show)return;
      const elapsed=(time-trip.start)/(trip.route.metres/2900+.13);
      const [x,z,rotation]=onRoute(trip.route,elapsed);
      a.object.position.set(x,height(x,z)+.4,z);a.object.rotation.y=rotation+Math.PI;
      a.mixer.setTime((elapsed*trip.route.metres/1.3)%walk.duration);
      a.details={id:'agent-'+i,activity:trip.activity,destination:trip.to.name,from:trip.from.name,minutes:Math.max(1,Math.ceil((1-elapsed)*trip.route.metres/49))};
    });
  }
  const ray=new T.Raycaster(), pointer=new T.Vector2();
  function hit(event){
    const bounds=canvas.getBoundingClientRect();
    pointer.set((event.clientX-bounds.left)/bounds.width*2-1,-(event.clientY-bounds.top)/bounds.height*2+1);
    ray.setFromCamera(pointer,camera);
    const point=ray.intersectObject(land)[0]?.point;
    return point?[point.x,point.z]:null;
  }
  let down;canvas.addEventListener('pointerdown',e=>{down=[e.clientX,e.clientY,e.button];});
  canvas.addEventListener('pointerup',e=>{
    if(!down||down[2]!==0||distance(down,[e.clientX,e.clientY])>5)return;
    const point=hit(e);
    if(!point)return;
    const objects=[...layers.buildings.children,...agents.filter(a=>a.object.visible).map(a=>a.object)];
    const picked=ray.intersectObjects(objects,true)[0]?.object;
    let owner=picked;
    while(owner&&owner.userData.id===undefined&&owner.userData.agent===undefined)owner=owner.parent;
    onSelect(point,owner?.userData.id,owner?.userData.agent!==undefined?agents[owner.userData.agent].details:null);
  });
  function labelPoint(point,y){
    const p=new T.Vector3(point[0],height(...point)+y,point[1]).project(camera);
    return {x:(p.x+1)*canvas.clientWidth/2,y:(1-p.y)*canvas.clientHeight/2,visible:p.z>-1&&p.z<1&&Math.abs(p.x)<1&&Math.abs(p.y)<1};
  }
  return {height,focus,hit,labelPoint,sync,agents,camera,controls,nav,state:()=>currentState,
    north:()=>{const delta=camera.position.clone().sub(controls.target);const east=Math.hypot(delta.x,delta.z);
      camera.position.copy(controls.target).add(new T.Vector3(0,delta.y,Math.max(2,east)));controls.update();},
    setBuild(show){layers.reserves.visible=show;if(!show)clearOutline(ghost);renderDirty=true;},
    ghost(type,p,valid){if(type&&p)outline(ghost,rectangle(p,options[type].width,options[type].depth),valid?0x75edb2:0xff8460,2.2);else clearOutline(ghost);},
    highlight(item){if(selected===item?.id)return;selected=item?.id;if(item)outline(selection,item.ring,0xffd970,2.3);else clearOutline(selection);},
    render(state){
      controls.update();
      if(!renderDirty&&renderedMinute===state.minute&&renderedZoom===camera.zoom)return;
      updateAgents(state);renderer.render(scene,camera);
      renderDirty=false;renderedMinute=state.minute;renderedZoom=camera.zoom;
    },
    info:()=>renderer.info.render
  };
}
