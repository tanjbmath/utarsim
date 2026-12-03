import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkeleton } from 'three/addons/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const scenery = ['treeLarge','treeSmall','pine','bush','flowers','rock'];
const buildings = ['academy','institute','clinic','hotel','rowhouse','villa','storefront','assembly','depot','cottage'];
const construction = {foundation:'projectBase',frame:'projectFrame',finishing:'projectWall'};
export const campusModel = item => item.model ?? ({
  housing:'hotel',teaching:'academy',services:'storefront',administration:'villa',
  hall:'assembly',gate:'cottage',medical:'clinic',workshop:'depot',sport:'storefront'
})[item.type];

export async function loadEpochsArt() {
  const loader=new GLTFLoader();
  const materials=new Map();
  const names=[...scenery,...buildings,...Object.values(construction),'scaffold','village-worker','workAnimations'];
  const art=await Promise.all(names.map(async name=>{
    const result=await loader.loadAsync(import.meta.env.BASE_URL+'models/epochs/'+name+'.glb');
    result.scene.traverse(part=>{
      if(!part.isMesh)return;
      const convert=original=>{
        if(!materials.has(original)){
          materials.set(original,new T.MeshLambertMaterial({color:original.color,map:original.map,side:original.side}));
        }
        return materials.get(original);
      };
      part.material=Array.isArray(part.material)?part.material.map(convert):convert(part.material);
    });
    return [name,{...result,bounds:new T.Box3().setFromObject(result.scene)}];
  }));
  return Object.fromEntries(art);
}

export function fitAsset(asset,x,y,z,width,height,depth,rotation=0) {
  const size=asset.bounds.getSize(new T.Vector3()), center=asset.bounds.getCenter(new T.Vector3());
  const group=new T.Group(), model=asset.scene.clone();
  group.position.set(x,y,z);
  group.rotation.y=rotation;
  model.scale.set(width/size.x,height/size.y,depth/size.z);
  model.position.set(-center.x*model.scale.x,-asset.bounds.min.y*model.scale.y,-center.z*model.scale.z);
  model.traverse(part=>{if(part.isMesh){part.castShadow=true;part.receiveShadow=true;}});
  group.add(model);
  return group;
}

export function structureAsset(item,stage,art) {
  return art[construction[stage]??campusModel(item)];
}

// A few recoloured atlases are shared by every clone of the same campus role.
export function citizenFactory(art) {
  const source=art['village-worker'], walk=art.workAnimations.animations.find(clip=>clip.name==='Walking_A');
  const bounds=source.bounds, materials=new Map();
  const parts=[];
  source.scene.traverse(part=>{if(part.isSkinnedMesh)parts.push(part);});
  const geometry=mergeGeometries(parts.map(part=>part.geometry));
  const colors={
    student:['#789ac4','#d07a62','#8c7cb8','#6da898','#e0a95f'],
    lecturer:['#426783','#526c55'],administrator:['#7b648e'],
    service:['#b46d44','#6f8756'],visitor:['#ab6b79','#587f93']
  };
  function uniform(original,color){
    if(materials.has(color))return materials.get(color);
    const image=original.map.image, canvas=document.createElement('canvas');
    canvas.width=image.width;canvas.height=image.height;
    const context=canvas.getContext('2d',{willReadFrequently:true});
    context.drawImage(image,0,0);
    const pixels=context.getImageData(0,0,canvas.width,canvas.height);
    const tint=new T.Color(color).getRGB(new T.Color(),T.SRGBColorSpace).toArray();
    for(let i=0;i<pixels.data.length;i+=4){
      const r=pixels.data[i],g=pixels.data[i+1],b=pixels.data[i+2];
      if(g<=r*1.2||g<=b*1.06)continue;
      const shade=(.58+Math.max(r,g,b)/340)*255;
      tint.forEach((value,k)=>pixels.data[i+k]=value*shade);
    }
    context.putImageData(pixels,0,0);
    const material=original.clone();
    material.map=original.map.clone();
    material.map.source=new T.Source(canvas);
    material.map.needsUpdate=true;
    materials.set(color,material);
    return material;
  }
  return {
    create(){
      const rig=cloneSkeleton(source.scene), mesh=new T.Group();
      const size=3.3/(bounds.max.y-bounds.min.y);
      const sections=parts.map(part=>rig.getObjectByName(part.name));
      const first=sections[0], body=new T.SkinnedMesh(geometry,first.material);
      const original=first.material;
      body.bind(first.skeleton,first.bindMatrix);
      body.frustumCulled=false;
      first.parent.add(body);
      sections.forEach(section=>section.removeFromParent());
      rig.scale.multiplyScalar(size);rig.position.y-=bounds.min.y*size;
      const mixer=new T.AnimationMixer(rig);
      mixer.clipAction(walk).play();
      mesh.add(rig);
      return {mesh,body,original,mixer,duration:walk.duration};
    },
    dress(model,walker){
      const palette=colors[walker.role], color=palette[walker.index%palette.length];
      model.body.material=uniform(model.original,color);
    }
  };
}
