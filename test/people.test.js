import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { campusObjects } from '../src/campus.js';
import { activeWalkers, movementKey, movementPlan, roles } from '../src/people.js';
import { DAY, newState } from '../src/simulation.js';
import { navigation, onRoute } from '../src/walking.js';

const map=JSON.parse(await readFile(new URL('../public/data/osm-kampar.json',import.meta.url),'utf8'));
const campus=campusObjects(map);
const nav=navigation(map);

test('a campus day has visible, staggered trips in all five roles',()=>{
  const state=newState(campus);
  const trips=movementPlan(state,nav);
  assert.deepEqual(new Set(trips.map(t=>t.role)),new Set(Object.keys(roles)));
  const morning=activeWalkers(trips,state.minute);
  assert.ok(morning.length>=30);
  assert.ok(morning.some(w=>w.from.type==='housing'&&w.to.type==='teaching'));
  assert.equal(activeWalkers(trips,3*60).length,0);
  assert.deepEqual(activeWalkers(trips,state.minute+DAY),morning);
  const traveller=morning.find(w=>w.minutes>4);
  const later=activeWalkers(trips,state.minute+3).find(w=>w.id===traveller.id);
  assert.ok(later.progress>traveller.progress);
  assert.notDeepEqual(onRoute(later.route,later.progress),onRoute(traveller.route,traveller.progress));
  for(const [,agenda] of Map.groupBy(trips,t=>t.id)){
    for(let i=1;i<agenda.length;i++){
      assert.ok(agenda[i-1].end<agenda[i].start);
      assert.equal(agenda[i-1].to.id,agenda[i].from.id);
    }
  }
});

test('facility closures and enrolment changes update the representative schedule',()=>{
  const state=newState(campus);
  const before=movementKey(state), initial=movementPlan(state,nav);
  const library=state.objects.find(b=>b.code==='G');
  library.stage='renovation';
  assert.notEqual(movementKey(state),before);
  const closed=movementPlan(state,nav);
  assert.ok(initial.some(t=>t.to.id===library.id));
  assert.ok(closed.every(t=>t.from.id!==library.id&&t.to.id!==library.id));
  state.cohorts=state.cohorts.map(cohort=>({...cohort,size:Math.round(cohort.size/3)}));
  const fewer=movementPlan(state,nav);
  assert.ok(fewer.filter(t=>t.role==='student').length<closed.filter(t=>t.role==='student').length);
});
