import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { campusObjects } from '../src/campus.js';
import { launchProgramme, programmes, teachOut } from '../src/programmes.js';
import { activeWalkers, movementPlan } from '../src/people.js';
import { navigation } from '../src/walking.js';
import { advance, DAY, loadState, metrics, newState, recruit, recruitment, saveState, setPolicy, VERSION } from '../src/simulation.js';

const map=JSON.parse(await readFile(new URL('../public/data/osm-kampar.json',import.meta.url),'utf8'));
const campus=campusObjects(map);
const fresh=()=>newState(campus);
const toDay=(state,day)=>advance(state,day*DAY-state.minute);
const storage=()=>{const data=new Map();return {getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value)};};

test('legacy saves retain cash, work, cohorts and clock while acquiring policy defaults',()=>{
  const old=fresh(),store=storage();
  old.version=1;old.cash=321987;old.minute=600;
  for(const key of ['programmes','cycleFleet','policy','researchProgress','publications','morale','prestige','graduates','withdrawals','hiring'])delete old[key];
  old.objects[0].stage='upgrade';old.objects[0].work={start:555,end:DAY*4};
  saveState(store,old);
  const loaded=loadState(store,campus);
  assert.equal(loaded.version,VERSION);assert.equal(loaded.cash,321987);
  assert.deepEqual(loaded.objects,old.objects);assert.deepEqual(loaded.cohorts,old.cohorts);
  assert.equal(loaded.minute,old.minute);assert.deepEqual(loaded.policy,fresh().policy);
  assert.ok(Number.isFinite(metrics(loaded).net));toDay(loaded,4);
  assert.equal(loaded.objects[0].level,2);
});

test('tuition, aid and research offer distinct financial and capacity trade-offs',()=>{
  const s=fresh(),initial=metrics(s);
  setPolicy(s,'fees',2);const premium=metrics(s);
  assert.ok(premium.income>initial.income);assert.ok(premium.applicants<initial.applicants);
  setPolicy(s,'fees',1);setPolicy(s,'aid',2);
  assert.ok(metrics(s).applicants>initial.applicants);assert.ok(metrics(s).cost>initial.cost);
  setPolicy(s,'research',0);const teaching=metrics(s);
  setPolicy(s,'research',2);const research=metrics(s);
  assert.ok(research.staffing<teaching.staffing);assert.ok(research.cost>teaching.cost);
  assert.equal(teaching.researchRate,0);
  for(const b of s.objects.filter(b=>['D','N'].includes(b.code)))b.stage='renovation';
  assert.equal(metrics(s).researchRate,0);
  const m=metrics(s);assert.equal(m.income,m.tuition+m.lodging);
  assert.equal(m.cost,m.salaries+m.upkeep+m.aid+m.welfare+m.servicesCost+m.researchCost+m.programmeCost+m.cyclingCost);
});

test('understaffing affects welfare and retention and a paid hiring round settles once',()=>{
  const overloaded=fresh();overloaded.faculty=38;setPolicy(overloaded,'welfare',0);
  toDay(overloaded,28);
  assert.ok(overloaded.morale<46);assert.ok(overloaded.faculty<38);
  const s=fresh(),cash=s.cash,faculty=s.faculty;
  assert.equal(recruit(s),'');assert.equal(s.cash,cash-recruitment.fee);assert.equal(s.faculty,faculty);
  assert.ok(recruit(s));assert.equal(s.cash,cash-recruitment.fee);
  toDay(s,3);assert.equal(s.faculty,faculty);toDay(s,5);assert.equal(s.faculty,faculty+8);
  const lean=fresh();lean.cash=0;assert.ok(recruit(lean));assert.equal(lean.hiring,null);
  assert.ok(metrics(lean).net>0);toDay(lean,4);assert.ok(lean.cash>=recruitment.fee);
});

test('reinvestment produces graduates and research over time, with finite intake and gradual prestige',()=>{
  const control=fresh(),invested=fresh();
  setPolicy(invested,'research',2);setPolicy(invested,'welfare',2);
  assert.equal(invested.prestige,control.prestige);
  toDay(control,180);toDay(invested,180);
  assert.ok(invested.publications>control.publications);assert.ok(invested.cash<control.cash);
  assert.ok(invested.prestige>control.prestige);assert.ok(invested.graduates>0);
  assert.ok(metrics(invested).applicants>metrics(control).applicants);
  assert.ok(invested.lastIntake.accepted<=invested.lastIntake.offered);
  assert.ok(invested.lastIntake.offered<=invested.lastIntake.applicants);
  assert.ok(metrics(invested).students<=metrics(invested).teaching);
  assert.ok(metrics(invested).stage.at>0);
  const low=fresh();low.cash=1e12;assert.equal(metrics(low).stage.at,0);
});

test('specialist intakes share capacity and teach-out supports already enrolled cohorts',()=>{
  const s=fresh(),initial=s.cash;
  assert.ok(launchProgramme(s,'postgraduate',0));
  assert.equal(launchProgramme(s,'computing',0),'');
  assert.equal(s.cash,initial-programmes.computing.fee);assert.ok(launchProgramme(s,'computing',0));
  const library=s.objects.find(b=>b.code==='G');library.stage='renovation';
  toDay(s,6);assert.equal(s.programmes.computing.phase,'developing');
  library.stage='operational';toDay(s,7);assert.equal(s.programmes.computing.phase,'open');
  const forecast=metrics(s);assert.ok(forecast.streams.find(c=>c.id==='computing').accepted>0);
  toDay(s,12);assert.equal(metrics(s).students,2470+s.lastIntake.accepted);
  assert.ok(metrics(s).students<=metrics(s).teaching);
  const cohort=s.cohorts.find(c=>c.programme==='computing');assert.ok(cohort.size>0);
  assert.equal(teachOut(s,'computing'),'');const closed=metrics(s);
  assert.ok(!closed.streams.some(c=>c.id==='computing'));assert.ok(closed.programmeCost>0);
  assert.ok(s.cohorts.includes(cohort));toDay(s,cohort.graduation);
  assert.equal(s.programmes.computing,undefined);assert.equal(metrics(s).programmeCost,0);
});

test('midnight fleet settlement changes routes and bounds simultaneous bicycle loans',()=>{
  const s=fresh(),nav=navigation(map);setPolicy(s,'cycling',1);
  assert.equal(s.cycleFleet,0);toDay(s,1);assert.equal(s.cycleFleet,170);assert.equal(metrics(s).cyclingCost,510);
  const trips=movementPlan(s,nav),rides=trips.filter(t=>t.mode==='Cycling');
  assert.ok(rides.length>0);assert.ok(new Set(rides.map(r=>r.id)).size<=10);
  for(const ride of rides){
    assert.ok(ride.route.bikeMetres>180);
    assert.ok(ride.route.effort.at(-1)<ride.route.metres);
    assert.equal(ride.route.rideable.length,ride.route.points.length-1);
    assert.equal(ride.route,nav.bicycleRoute(ride.from,ride.to));
  }
  for(const agenda of Map.groupBy(rides,r=>r.id).values())
    for(let i=1;i<agenda.length;i++)assert.equal(agenda[i].from,agenda[i-1].to);
  const minute=rides[0].start+1;assert.deepEqual(activeWalkers(trips,minute).map(w=>w.id),activeWalkers(trips,minute+DAY).map(w=>w.id));
});

test('chunked updates, pause and save/load yield identical management outcomes',()=>{
  const a=fresh(),b=fresh(),store=storage();setPolicy(a,'cycling',1);setPolicy(b,'cycling',1);
  launchProgramme(a,'engineering',0);launchProgramme(b,'engineering',0);
  toDay(a,60);toDay(b,11);
  b.clockSpeed=0;saveState(store,b);const restored=loadState(store,campus);
  const before=structuredClone(restored);advance(restored,0);assert.deepEqual(restored,before);
  assert.equal(restored.clockSpeed,0);delete restored.clockSpeed;
  for(let day=12;day<=60;day++)toDay(restored,day);
  assert.deepEqual(restored,a);
});
