import assert from 'node:assert/strict';
import { test } from 'node:test';
import { HOME, sites, onLand, walkable } from './world.mjs';
import { newGame, migrate, cast, interact, describe, step, day, lowTide, objective, squall } from './model.mjs';

const site=id=>sites.find(s=>s.id===id);
const stand=(s,id)=>Object.assign(s.player,{x:site(id).x,y:site(id).y});
function advance(s,seconds,input,sprint) {
  for(let i=0;i<seconds*60;i++)step(s,1/60,input,sprint);
}

test('legacy camp state, occupants, powers, playback and journal carry forward',()=>{
  const legacy={time:488,food:39,water:51,shelter:28,vitality:44,energy:3,effect:3,until:500,
    won:true,ended:false,paused:true,speed:4,logs:['Day 11 · Ten days survived.'],
    people:Array.from({length:17},()=>({x:450,y:290,job:2,work:5,face:-1}))};
  const s=migrate(legacy);
  for(const k of ['time','food','water','shelter','vitality','energy','effect','until','won','ended','paused','speed','logs'])
    assert.deepEqual(s[k],legacy[k],k);
  assert.equal(s.mode,'camp');
  assert.equal(s.people.length,17);
  assert.deepEqual(s.people[11],{x:720,y:468,job:2,work:5,dx:0,dy:0,face:-1});
  assert.deepEqual(migrate(JSON.parse(JSON.stringify(s))),{...s,ready:Object.fromEntries(sites.map(site=>[site.id,0]))});
  assert.equal(migrate({...legacy,ended:true}).ended,true);
});

test('migration normalizes malformed state and out-of-bounds expedition positions',()=>{
  const s=migrate({version:2,time:52,food:150,energy:-1,effect:40,speed:8,
    pack:{wood:-3,brass:300},player:{x:0,y:0,stamina:201},discovered:{includes:42}});
  assert.equal(s.food,100);
  assert.equal(s.energy,0);
  assert.equal(s.effect,-1);
  assert.equal(s.speed,1);
  assert.deepEqual(s.player,{...HOME,face:1,stamina:100});
  assert.equal(s.pack.wood,0);
  assert.equal(s.pack.brass,1);
  assert.deepEqual(s.discovered,['Shelter Bay']);
});

test('matching fixed-step runs match while power effects expire and replenish energy',()=>{
  const simulate=()=>{
    const s=newGame();
    assert.equal(cast(s,0),true);
    assert.equal(s.energy,2);
    assert.equal(cast(s,1),true);
    assert.equal(cast(s,0),false);
    advance(s,18);
    assert.equal(s.effect,-1);
    assert.ok(s.energy>1);
    return s;
  };
  assert.deepEqual(simulate(),simulate());
});

test('the coast and unrepaired river block movement, with the bridge as the only crossing',()=>{
  const s=newGame();
  Object.assign(s.player,{x:1028,y:510});
  advance(s,1,{x:1,y:0});
  assert.ok(s.player.x<1067);
  s.bridge=true;
  advance(s,1,{x:1,y:0});
  assert.ok(s.player.x>1090);
  assert.equal(walkable(1067,510,true),true);
  assert.equal(walkable(1067,510,false),false);
  assert.equal(walkable(1075,550,true),false);
  Object.assign(s.player,{x:208,y:548});
  advance(s,3,{x:-1,y:0});
  assert.ok(onLand(s.player.x,s.player.y));
  assert.ok(s.player.x>30);
});

test('diagonal movement is normalized, sprint uses stamina, pause freezes simulation',()=>{
  const s=newGame(), n=newGame();
  advance(s,1,{x:1,y:0});
  advance(n,1,{x:1,y:1});
  assert.ok(Math.abs(Math.hypot(n.player.x-HOME.x,n.player.y-HOME.y)-(s.player.x-HOME.x))<.01);
  const start=s.player.x;
  advance(s,1,{x:1,y:0},true);
  assert.ok(s.player.x-start>170);
  assert.ok(s.player.stamina<83);
  s.paused=true;
  const snapshot=structuredClone(s);
  advance(s,2,{x:1,y:1});
  assert.equal(interact(s),null);
  assert.deepEqual(s,snapshot);
});

test('provisions go to camp stores once, and gathering observes a cooldown',()=>{
  const s=newGame();
  stand(s,'fruit');
  assert.match(interact(s),/\+2/);
  assert.equal(interact(s),null);
  advance(s,12);
  assert.match(interact(s),/\+2/);
  assert.equal(s.pack.fruit,4);
  stand(s,'spring');
  assert.match(interact(s),/\+2/);
  stand(s,'camp');
  const originalFood=s.food,originalWater=s.water;
  assert.match(interact(s),/Provisions delivered/);
  assert.ok(s.food>originalFood&&s.water>originalWater);
  assert.equal(s.pack.fruit+s.pack.water,0);
  assert.equal(s.deliveries,1);
  interact(s);
  assert.equal(s.deliveries,1);
});

test('trail kit, cistern, tide puzzle and beacon use materials exactly once',()=>{
  const s=newGame();
  stand(s,'lodge');assert.equal(interact(s),null);
  stand(s,'wood');interact(s);
  stand(s,'stone');interact(s);
  stand(s,'lodge');assert.match(interact(s),/Trail kit made/);
  assert.equal(s.pack.wood,1);
  advance(s,10);
  stand(s,'wood');assert.match(interact(s),/\+3/);
  stand(s,'stone');interact(s);
  stand(s,'lodge');assert.match(interact(s),/Cistern built/);
  assert.equal(s.pack.wood,2);
  stand(s,'ford');assert.equal(interact(s),null);
  advance(s,9);
  stand(s,'wood');interact(s);
  stand(s,'ford');assert.match(interact(s),/repaired/);
  assert.equal(s.pack.wood,2);
  stand(s,'wreck');assert.match(interact(s),/brass lens/);
  assert.equal(interact(s),null);
  s.time=29;
  stand(s,'cave');
  assert.equal(lowTide(s),false);
  assert.match(describe(s).detail,/High tide/);
  assert.equal(interact(s),null);
  cast(s,2);
  assert.equal(lowTide(s),true);
  assert.match(interact(s),/tideglass/);
  advance(s,8);
  stand(s,'wood');interact(s);
  stand(s,'beacon');assert.match(interact(s),/beacon is lit/);
  assert.equal(interact(s),null);
  assert.equal(s.pack.glass+s.pack.brass,0);
  assert.equal(s.rescues,1);
  assert.equal(objective(s)[0],'Signal received');
  const reloaded=migrate(JSON.parse(JSON.stringify(s)));
  assert.deepEqual(reloaded.pack,s.pack);
  assert.equal(reloaded.bridge,true);
  assert.equal(reloaded.cistern,true);
  assert.equal(reloaded.beacon,true);
  assert.equal(reloaded.rescues,1);
});

test('reef squalls reward preparation and surviving day ten unlocks free play',()=>{
  const hard=newGame(), prepared=newGame();
  hard.time=prepared.time=96;
  prepared.cistern=true;
  assert.equal(squall(hard),true);
  advance(hard,16);
  advance(prepared,16);
  assert.ok(prepared.shelter-hard.shelter>20);
  prepared.time=479;
  prepared.mode='camp';
  advance(prepared,2);
  assert.equal(day(prepared),11);
  assert.equal(prepared.won,true);
  assert.equal(objective(prepared)[0],'Free play');
  assert.equal(squall(prepared),false);
});
