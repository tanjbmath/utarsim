import * as T from 'three';
import { distance } from './geography.js';

// Tile dimensions are in world metres so both a faculty block and a small
// residence show bricks, roofing and paving at the same physical scale.
const sizes={brick:3.3,clay:4.2,metal:6.4,asphalt:4.8,pavers:2.6};
const files={brick:'campus-brick',clay:'clay-roof',metal:'standing-seam',asphalt:'road-asphalt',pavers:'walkway-pavers'};
export async function loadCampusMaterials(renderer){
  const loader=new T.TextureLoader(),aniso=Math.min(8,renderer.capabilities.getMaxAnisotropy());
  const entries=await Promise.all(Object.entries(files).map(async ([kind,name])=>{
    const map=await loader.loadAsync(import.meta.env.BASE_URL+'textures/'+name+'.webp');
    map.colorSpace=T.SRGBColorSpace;map.wrapS=map.wrapT=T.RepeatWrapping;map.anisotropy=aniso;
    map.repeat.setScalar(1/sizes[kind]);
    const material=new T.MeshStandardMaterial({map,color:0xffffff,roughness:kind==='metal'?.74:.96,
      metalness:kind==='metal'?.10:0,side:T.DoubleSide});
    if(kind==='asphalt'){
      material.color.setRGB(1.45,1.55,1.62);material.emissive.setHex(0x1d2225);
    }
    if(kind==='clay')material.color.setRGB(.88,1.10,1.25);
    material.name='Campus '+name;
    return [kind,material];
  }));
  return Object.fromEntries(entries);
}
export function roofAxis(ring){
  let length=0,angle=0;
  ring.forEach((a,i)=>{
    const b=ring[(i+1)%ring.length],d=distance(a,b);
    if(d>length){length=d;angle=Math.atan2(b[1]-a[1],b[0]-a[0]);}
  });
  return angle;
}
export function planarUV(geometry,angle=0){
  const p=geometry.attributes.position,uv=new Float32Array(p.count*2),c=Math.cos(angle),s=Math.sin(angle);
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),z=p.getZ(i);
    uv[i*2]=x*c+z*s;uv[i*2+1]=z*c-x*s;
  }
  geometry.setAttribute('uv',new T.BufferAttribute(uv,2));return geometry;
}
