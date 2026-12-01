import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { campusObjects, placement, siteDefinitions } from '../src/campus.js';
import { buildingForm, exterior, upgradeFinish, upgradeFrame } from '../src/architecture.js';
import { elevationSampler, midpoint, project } from '../src/geography.js';
import { act, advance, build, DAY, loadState, metrics, newState, saveState, visualStage } from '../src/simulation.js';
import { navigation, onRoute } from '../src/walking.js';

const read = async name => JSON.parse(await readFile(new URL('../public/data/'+name, import.meta.url),'utf8'));
const [map,terrain]=await Promise.all([read('osm-kampar.json'),read('elevation-kampar.json')]);
const height=elevationSampler(terrain), objects=campusObjects(map);
const northBuilding=[128,-792];

test('elevation and map data preserve the campus ring, water, and eastern foothills',()=>{
  assert.equal(terrain.heights.length,terrain.cols*terrain.rows);
  assert.ok(height(...project(101.166,4.340))>height(...project(101.140,4.337))+150);
  const [lake,west]=[403049588,476734244].map(id=>midpoint(map.water.find(w=>w.id===id).ring));
  assert.ok(west[1]>lake[1]);
  assert.ok(objects.find(b=>b.code==='O').center[0]<lake[0]);
  assert.ok(objects.find(b=>b.code==='E').center[0]>lake[0]);
  assert.equal(objects.length,25);
});

test('every represented accommodation district reaches an academic building',()=>{
  const nav=navigation(map), destination=objects.find(b=>b.code==='B');
  for(const home of objects.filter(o=>o.type==='housing')){
    const route=nav.route(home,destination);
    assert.ok(route?.metres>200,home.name);
    assert.deepEqual(onRoute(route,0).slice(0,2),route.points[0]);
    assert.deepEqual(onRoute(route,1).slice(0,2),route.points.at(-1));
  }
});

test('both footprints fit on actual ground in every expansion reserve',()=>{
  for(const site of siteDefinitions) for(const type of ['teaching','housing']){
    let valid=false;
    for(let z=-site.depth/2+18;z<site.depth/2-16&&!valid;z+=12){
      for(let x=-site.width/2+20;x<site.width/2-19&&!valid;x+=12){
        const p=[site.center[0]+x,site.center[1]+z].map(n=>Math.round(n/4)*4);
        valid=!placement(map,height,objects,type,p,1850000);
      }
    }
    assert.ok(valid,site.name+' '+type);
  }
});

test('only a completed teaching centre changes admissions and finances',()=>{
  const control=newState(objects), developing=newState(objects);
  const first=metrics(developing);
  assert.equal(first.canAdmit,590);
  const {item,error}=build(developing,map,height,'teaching',northBuilding);
  assert.equal(error,undefined);
  assert.equal(visualStage(developing,item),'site');
  assert.equal(metrics(developing).teaching,first.teaching);
  advance(developing,2.6*DAY);
  assert.equal(visualStage(developing,item),'frame');
  assert.equal(metrics(developing).teaching,first.teaching);
  let serialized;
  const storage={setItem:(_,data)=>{serialized=data;},getItem:()=>serialized};
  saveState(storage,developing);
  const restored=loadState(storage,objects);
  const rebuilt=restored.objects.find(b=>b.id===item.id);
  assert.equal(visualStage(restored,rebuilt),'frame');
  const intake=12*DAY;
  advance(restored,intake-restored.minute);advance(control,intake-control.minute);
  assert.equal(rebuilt.stage,'operational');
  assert.ok(restored.lastIntake.accepted>control.lastIntake.accepted);
  assert.ok(metrics(restored).income>metrics(control).income);
  assert.equal(restored.objects.filter(b=>b.id===item.id).length,1);
});

test('redevelopment removes capacity until work completes',()=>{
  const state=newState(objects);
  const residence=state.objects.find(b=>b.code==='WV');
  const initial=metrics(state).beds, beds=residence.capacity;
  assert.equal(act(state,residence,'upgrade'),'');
  assert.equal(metrics(state).beds,initial-beds);
  assert.equal(visualStage(state,residence),'upgrade-prep');
  advance(state,DAY);
  assert.equal(visualStage(state,residence),'upgrade-frame');
  assert.equal(metrics(state).beds,initial-beds);
  advance(state,1.2*DAY);
  assert.equal(visualStage(state,residence),'upgrade-fitout');
  assert.equal(metrics(state).beds,initial-beds);
  advance(state,.8*DAY);
  assert.equal(visualStage(state,residence),'operational');
  assert.equal(residence.level,2);
  assert.equal(metrics(state).beds,initial-beds+Math.round(beds*1.18));
  assert.equal(act(state,residence,'demolition'),'');
  advance(state,2*DAY);
  assert.equal(residence.stage,'demolished');
  assert.equal(metrics(state).beds,initial-beds);
});

test('an upgraded exterior has a permanent extra storey, including on older saved levels',()=>{
  for(const item of objects.filter(b=>b.type!=='gate')){
    const base=24, original=buildingForm(item,1), legacy={...item,level:2};
    const expanded=buildingForm(legacy);
    const parts=exterior(legacy,base,expanded.height,null,()=>base);
    assert.equal(expanded.addedFloors,1);
    assert.equal(buildingForm({...item,level:3}).height,original.height+2*expanded.floorHeight);
    assert.ok(upgradeFrame(item,base+original.height,expanded.floorHeight).some(part=>part[1]>base+original.height));
    assert.ok(parts.some(part=>part[1]>base+original.height&&part[6]===upgradeFinish.glass));
    assert.ok(!exterior(item,base,original.height,null,()=>base).some(part=>part[6]===upgradeFinish.glass));
  }
});
