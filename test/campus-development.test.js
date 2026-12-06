import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {campusBoundary,campusObjects,placement,siteDefinitions} from '../src/campus.js';
import {inside,elevationSampler} from '../src/geography.js';
import {build,newState,advance,DAY,loadState} from '../src/simulation.js';
import {navigation} from '../src/walking.js';
import {streetFinish,streetSurfaces} from '../src/streets.js';
const map=JSON.parse(readFileSync(new URL('../public/data/osm-kampar.json',import.meta.url)));
const terrain=elevationSampler(JSON.parse(readFileSync(new URL('../public/data/elevation-kampar.json',import.meta.url))));
test('open campus land beyond the reserves supports construction and a persistent routed entrance',()=>{
  const s=newState(campusObjects(map));
  let site;
  for(let x=-360;x<620&&!site;x+=32)for(let z=-650;z<160&&!site;z+=32){
    if(!inside([x,z],campusBoundary(map))||siteDefinitions.some(r=>Math.abs(x-r.center[0])<r.width/2&&Math.abs(z-r.center[1])<r.depth/2))continue;
    if(!placement(map,terrain,s.objects,'teaching',[x,z],s.cash))site=[x,z];
  }
  assert.ok(site);
  const {item}=build(s,map,terrain,'teaching',site),link=structuredClone(item.accessLink);
  assert.ok(link.length>0);
  advance(s,7*DAY);
  assert.equal(item.stage,'operational');
  assert.deepEqual(navigation(map).entrance(item),link.door);
  assert.deepEqual(JSON.parse(JSON.stringify(item)).accessLink,link);
  assert.ok(placement(map,terrain,s.objects,'housing',site,s.cash));
});

test('saved neighbouring teaching blocks recover their original street finish and routed entrances',()=>{
  const state=newState(campusObjects(map));
  const blocks=[[128,-792],[180,-792]].map(center=>build(state,map,terrain,'teaching',center).item);
  advance(state,7*DAY);
  const expected=blocks.map(item=>structuredClone(item.accessLink));
  delete blocks[0].accessLink;
  delete blocks[1].accessLink.roadType;
  const storage={getItem:()=>JSON.stringify(state)};
  const restored=loadState(storage,[],map);
  const nav=navigation(map);
  for(const [i,item] of restored.objects.slice(-2).entries()){
    assert.deepEqual(item.accessLink,expected[i]);
    assert.deepEqual(nav.entrance(item),item.accessLink.door);
    assert.equal(item.stage,'operational');
    assert.equal(streetFinish(item.accessLink.roadType),'sand');
  }
  assert.equal(restored.cash,state.cash);
  assert.deepEqual(loadState({getItem:()=>JSON.stringify(restored)},[],map),restored);
});

test('access roads share the mapped street surface for each supported finish',()=>{
  for(const [type,expected] of Object.entries({service:'asphalt',footway:'pavers',path:'sand',cycleway:'cycle'})){
    const road={type,nodes:[1,2],points:[[0,0],[10,0]]};
    assert.equal(streetFinish(type),expected);
    assert.ok(streetSurfaces([road],()=>0)[expected].length>0);
  }
});
