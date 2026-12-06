import assert from 'node:assert/strict';
import test from 'node:test';
import { streetSurfaces } from '../src/streets.js';
import { parkingLayout } from '../src/parking.js';
import { roofAxis, planarUV } from '../src/materials.js';
import { BufferGeometry, Float32BufferAttribute } from 'three';

test('connected streets have continuous curb sections and crossings at shared footway nodes',()=>{
  const roads=[
    {type:'residential',nodes:[1,2,3],points:[[0,0],[25,0],[25,25]]},
    {type:'footway',nodes:[4,2],points:[[20,-12],[25,0]]}
  ];
  const grade=(x,z)=>12+x*.03-z*.05;
  const surfaces=streetSurfaces(roads,grade);
  for(const layer of ['asphalt','curbs','pavers','white','crossings']){
    assert.ok(surfaces[layer].length>0);
    assert.ok(surfaces[layer].every(Number.isFinite));
  }
  for(let i=0;i<surfaces.asphalt.length;i+=3){
    const [x,y,z]=surfaces.asphalt.slice(i,i+3);
    assert.ok(Math.abs(y-grade(x,z)-.33)<.0001);
  }
  assert.ok(!streetSurfaces(roads.slice(0,1),grade).crossings.length);
  const markers=streetSurfaces([{type:'footway',nodes:[5,6],points:[[0,2],[60,2]]}],grade);
  assert.ok(markers.asphalt.length===0&&markers.lamps.length===0);
});

test('parking models and markings stay inside the lot and leave mapped aisles open',()=>{
  const lot={ring:[[0,0],[50,0],[50,35],[0,35]]},aisle=([x])=>x>17&&x<24;
  const {spaces,lines}=parkingLayout(lot,aisle);
  assert.ok(spaces.length&&lines.length);
  for(const p of [...spaces.map(s=>s.p),...lines.flat()]){
    assert.ok(p[0]>=0&&p[0]<=50&&p[1]>=0&&p[1]<=35);
    assert.ok(!aisle(p));
  }
});

test('roof UVs align with the long edge and keep a consistent physical texture scale',()=>{
  const angle=roofAxis([[0,0],[0,40],[9,40],[9,0]]);
  const geo=new BufferGeometry();
  geo.setAttribute('position',new Float32BufferAttribute([0,8,0,0,8,4,4,8,4],3));
  const uv=planarUV(geo,angle).attributes.uv;
  assert.ok(Math.abs(uv.getX(1)-4)<1e-6);assert.ok(Math.abs(uv.getY(1))<1e-6);
  assert.ok(Math.abs(uv.getY(2)+4)<1e-6);
});
