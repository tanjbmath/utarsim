import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { campusObjects, modernCampusObjects } from '../src/campus.js';
import { campusFrame, compactCampus, inCampus, worldPoint } from '../src/campus-frame.js';
import { elevationSampler, inside, midpoint } from '../src/geography.js';
import { activeWalkers, movementPlan } from '../src/people.js';
import { act, advance, build, DAY, loadState, metrics, newState, saveState } from '../src/simulation.js';
import { navigation, onRoute } from '../src/walking.js';

const read=async name=>JSON.parse(await readFile(new URL('../public/data/'+name+'-kampar.json',import.meta.url),'utf8'));
const [vectors,elevations]=await Promise.all([read('osm'),read('elevation')]);
const original=campusObjects(vectors), buildings=modernCampusObjects(original);
const {map,terrain}=compactCampus(vectors,elevations,buildings);
const height=elevationSampler(terrain);
const byCode=Object.fromEntries(buildings.map(b=>[b.code,b]));

test('the cropped modern map keeps source elevations and lakes and consolidates capacity',()=>{
  assert.ok(buildings.length<original.length);
  assert.ok(terrain.heights.length<elevations.heights.length/2);
  assert.ok(buildings.every(b=>b.ring.every(p=>inCampus(p))));
  const originalHeight=elevationSampler(elevations);
  for(const [u,v] of [[0,0],[-580,345],[470,-820],[200,601]]){
    const p=worldPoint([u,v]);
    assert.ok(Math.abs(height(...p)-originalHeight(...p))<1e-8);
  }
  for(const name of ['Lake 18','Lake 19','West Lake']){
    assert.deepEqual(map.water.find(w=>w.name===name).ring,vectors.water.find(w=>w.name===name).ring);
  }
  const current=metrics(newState(buildings)), previous=metrics(newState(original));
  for(const key of ['students','teaching','beds','services','cost','canAdmit'])assert.equal(current[key],previous[key],key);
  assert.ok(!inCampus(worldPoint([campusFrame.halfWidth+1,0])));
});

test('purpose-built entrances link the two residences, faculties and services',()=>{
  const nav=navigation(map,buildings), classes=byCode.B;
  assert.ok(map.roads.length<vectors.roads.length);
  assert.equal(map.entrances.size,buildings.length);
  for(const b of buildings.filter(item=>item!==classes)){
    const trip=nav.route(b,classes);
    assert.ok(trip?.metres>0,b.name);
    assert.deepEqual(trip.points[0],map.entrances.get(b.id).point);
    assert.deepEqual(trip.points.at(-1),map.entrances.get(classes.id).point);
    assert.ok(trip.points.every(p=>inCampus(p,-.01)),b.name);
    assert.ok(trip.points.slice(1).every((p,i)=>
      !buildings.some(item=>inside(midpoint([p,trip.points[i]]),item.ring))),b.name);
    for(let metres=0;metres<trip.metres;metres+=8){
      const point=onRoute(trip,metres/trip.metres).slice(0,2);
      assert.ok(!map.water.some(body=>inside(point,body.ring)&&!body.holes.some(hole=>inside(point,hole))),b.name);
    }
  }
  const state=newState(buildings), trips=movementPlan(state,nav);
  const walkers=activeWalkers(trips,state.minute);
  assert.ok(walkers.length>=30);
  const commuter=walkers.find(w=>w.from.type==='housing'&&w.to.type==='teaching');
  const later=activeWalkers(trips,state.minute+.5).find(w=>w.id===commuter.id);
  assert.notDeepEqual(onRoute(commuter.route,commuter.progress),onRoute(later.route,later.progress));
});

test('expansion sites support construction, clearing and reuse in the new frame',()=>{
  for(const [type,point] of [['teaching',[144,-716]],['housing',[-684,588]],['teaching',[-336,-416]]]){
    const state=newState(buildings);
    const {item,error}=build(state,map,height,type,point);
    assert.equal(error,undefined,point.join(', '));
    assert.ok(navigation(map,state.objects).route(item,byCode.B));
    advance(state,7*DAY);
    assert.equal(item.stage,'operational');
    assert.equal(act(state,item,'demolition'),'');
    advance(state,2*DAY);
    assert.equal(item.stage,'demolished');
    const replacement=build(state,map,height,type,point);
    assert.ok(replacement.item,replacement.error);
    assert.notEqual(replacement.item.id,item.id);
  }
});

test('modern and original layouts maintain independent browser saves',()=>{
  const saves=new Map(), storage={getItem:key=>saves.get(key),setItem:(key,value)=>saves.set(key,value)};
  const oldGame=newState(original), modernGame=newState(buildings);
  oldGame.cash=540000;
  modernGame.cash=1110000;
  saveState(storage,oldGame);
  saveState(storage,modernGame,false);
  assert.deepEqual(loadState(storage,original),oldGame);
  assert.deepEqual(loadState(storage,buildings,false),modernGame);
});
