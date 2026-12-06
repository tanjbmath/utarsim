// One batch of coloured cuboids for the close-up representatives of every role.
import * as T from 'three';

const skin=[0xe9b18a,0xb97d56,0xd59c72,0xf3c7a1,0x996744];
const hair=[0x302b31,0x4c352d,0x292e36,0x654635];
const shirts=[0xee805e,0x4a9c99,0x709ddb,0xffbe5d,0x9486c5,0x8fba70];
const uniforms={crew:0xf18724,lecturer:0x6d87b0,administrator:0x977ba9,service:0xf3ac49,visitor:0x65a184};
const trousers=[0x384b66,0x52646b,0x625875];

export function blockCharacters(layer,limit=42){
  const mesh=new T.InstancedMesh(new T.BoxGeometry(1,1,1),new T.MeshLambertMaterial(),limit*25);
  mesh.frustumCulled=false;mesh.count=0;layer.add(mesh);
  const tyre=new T.TorusGeometry(.30,.055,5,12);tyre.rotateY(Math.PI/2);
  const wheels=new T.InstancedMesh(tyre,new T.MeshLambertMaterial({color:0x303d42}),limit*2);
  wheels.count=0;wheels.frustumCulled=false;layer.add(wheels);
  const root=new T.Object3D(), part=new T.Object3D(), matrix=new T.Matrix4(), color=new T.Color();
  return function paint(walkers,height,scale){
    let index=0,wheelCount=0;
    function cuboid(x,y,z,w,h,d,tint,angle=0){
      part.position.set(x,y,z);part.scale.set(w,h,d);part.rotation.x=angle;part.updateMatrix();
      mesh.setMatrixAt(index,matrix.multiplyMatrices(root.matrix,part.matrix));
      mesh.setColorAt(index++,color.setHex(tint));
    }
    for(const walker of walkers){
      const i=walker.index, tone=skin[i%skin.length], cut=hair[i%hair.length];
      const shirt=uniforms[walker.role]??shirts[i%shirts.length], pants=trousers[i%trousers.length];
      const riding=walker.mode==='Cycling';
      const step=Math.sin(walker.progress*walker.route.metres*4.4+i)*.52;
      root.position.set(walker.x,height(walker.x,walker.z)+.27,walker.z);
      root.rotation.y=walker.rotation;root.scale.setScalar(scale);root.updateMatrix();
      cuboid(0,1.02,0,.55,.57,.33,shirt);
      cuboid(0,1.56,0,.46,.46,.44,tone);
      cuboid(0,1.79,-.015,.49,.14,.45,cut);
      cuboid(-.15,1.71,.19,.17,.12,.075,cut);
      for(const side of [-1,1]){
        cuboid(side*.10,1.58,.226,.039,.049,.015,0x34303a);
        const swing=riding?-.5+step*side*.48:step*side;
        cuboid(side*.145,.42,-Math.sin(swing)*.32,.25,.65,.28,pants,swing);
        cuboid(side*.145,.75-Math.cos(swing)*.62,.045-Math.sin(swing)*.62,.26,.15,.34,0x364048,swing);
        cuboid(side*.355,1.19,Math.sin(swing)*.10,.19,.24,.28,shirt,-swing);
        cuboid(side*.355,1.28-Math.cos(swing)*.32,Math.sin(swing)*.32,.18,.28,.23,tone,-swing);
      }
      if(riding||walker.mode==='Walking bicycle'){
        const bikeX=riding?0:.53;
        for(const z of [-.53,.53]){
          part.position.set(bikeX,.31,z);part.rotation.set(0,0,0);part.scale.setScalar(1);part.updateMatrix();
          wheels.setMatrixAt(wheelCount++,matrix.multiplyMatrices(root.matrix,part.matrix));
        }
        cuboid(bikeX,.56,0,.10,.09,1.02,0x50a7a3);
        cuboid(bikeX,.57,-.25,.1,.65,.1,0x50a7a3,.62);
        cuboid(bikeX,.73,.44,.09,.87,.09,0xa8c7c6,-.16);
        cuboid(bikeX,1.14,.38,.55,.07,.08,0x354448);
        cuboid(bikeX,.80,-.16,.24,.08,.24,0x354448);
      }
      if(walker.role==='crew'){
        cuboid(0,1.81,0,.56,.09,.53,0xffbb32);
        cuboid(0,1.90,-.01,.44,.17,.39,0xffcc40);
        cuboid(0,1.05,.174,.54,.10,.025,0xf5ee98);
        cuboid(.36,.95,.20,.065,.68,.065,0x78543a,-.72+step);
        cuboid(.36,1.20,.08,.34,.09,.12,0x59626a,-.72+step);
      }
      if(walker.role==='student'){
        cuboid(0,1.04,-.22,.40,.44,.18,0x405267);
        cuboid(0,.97,-.32,.30,.14,.055,0x638097);
      }
    }
    wheels.count=wheelCount;wheels.instanceMatrix.needsUpdate=true;
    mesh.count=index;mesh.instanceMatrix.needsUpdate=true;
    if(mesh.instanceColor)mesh.instanceColor.needsUpdate=true;
  };
}
