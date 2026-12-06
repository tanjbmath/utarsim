import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { extent, inside } from './geography.js';
import { roofAxis } from './materials.js';

const random=n=>{const x=Math.sin(n*41.73+4.61)*43758.5;return x-Math.floor(x);};
export function parkingLayout(lot,isRoad){
  const angle=roofAxis(lot.ring),cs=Math.cos(angle),sn=Math.sin(angle);
  const local=([x,z])=>[x*cs+z*sn,-x*sn+z*cs];
  const world=(u,v)=>[u*cs-v*sn,u*sn+v*cs];
  const [l,t,r,b]=extent(lot.ring.map(local)),spaces=[],lines=[];
  for(let v=t+3.4;v<b-2.6;v+=12)for(let u=l+2.1;u<r-1.5;u+=2.85){
    const corners=[[-1.34,-2.6],[1.34,-2.6],[1.34,2.6],[-1.34,2.6]].map(([du,dv])=>world(u+du,v+dv));
    const p=world(u,v);
    if(![p,...corners].every(q=>inside(q,lot.ring)&&!isRoad(q)))continue;
    lines.push([corners[0],corners[3]],[corners[0],corners[1]]);
    const id=u*17.5+v*2.3;
    if(random(id)>.47||spaces.length>=70)continue;
    spaces.push({p,angle:-angle+(random(id+15)>.55?Math.PI:0),variant:random(id+11)>.68?1:0});
  }
  return {spaces,lines};
}
export function vehicleGeometry(gltf){
  const meshes=[];let material;
  gltf.scene.updateMatrixWorld(true);
  gltf.scene.traverse(part=>{
    if(!part.isMesh)return;
    material=part.material;
    const g=part.geometry.clone().applyMatrix4(part.matrixWorld);
    meshes.push(g.index?g.toNonIndexed():g);
  });
  const combined=mergeGeometries(meshes);
  combined.computeBoundingBox();
  const c=combined.boundingBox.getCenter(new T.Vector3()),s=combined.boundingBox.getSize(new T.Vector3());
  combined.translate(-c.x,-combined.boundingBox.min.y,-c.z);
  combined.scale(1.83/s.x,1.58/s.y,4.40/s.z);
  meshes.forEach(m=>m.dispose());return {geometry:combined,material};
}
export function parkVehicles(layer,spaces,models,height){
  const tmp=new T.Object3D();
  models.forEach(({geometry,material},variant)=>{
    const group=spaces.filter(s=>s.variant===variant);
    if(!group.length)return;
    const mesh=new T.InstancedMesh(geometry,material,group.length);
    group.forEach(({p:[x,z],angle},i)=>{
      tmp.position.set(x,height(x,z)+.24,z);tmp.rotation.y=angle;tmp.updateMatrix();
      mesh.setMatrixAt(i,tmp.matrix);
    });
    mesh.castShadow=mesh.receiveShadow=true;layer.add(mesh);
  });
}
