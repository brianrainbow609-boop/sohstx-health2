import assert from 'node:assert/strict';
import {test} from 'node:test';
import {MODES,newMatch,readSave,startShot,computerShot,place,tick,resolve} from './model.mjs';
import {cameraFor,trajectory} from './renderer.mjs';

function finish(match) {
  for (let i=0;i<900;i++) if (tick(match)) return;
  assert.fail('shot failed to settle');
}
function save(match) {
  return JSON.stringify({version:1,match,camera:'hall',power:85,calledPocket:0});
}

test('all modes break, settle and persist deterministically, including an in-flight snapshot',()=>{
  for (const mode of Object.keys(MODES)) {
    const a=newMatch(mode);
    assert.ok(startShot(a,{x:620,y:280},.85,0));
    assert.equal(startShot(a,{x:620,y:280},.85,0),false);
    for (let i=0;i<30;i++) tick(a);
    const b=readSave(save(a)).match;
    finish(a);
    finish(b);
    assert.deepEqual(a,b);
    assert.ok(a.balls.some((ball,i)=>i>0 && ball.x!==newMatch(mode).balls[i].x));
    assert.ok(readSave(save(a)));
  }
});

test('miss, ball in hand, seeded opponent, occupied placement, and scratch recovery',()=>{
  const match=newMatch('9-ball');
  assert.ok(startShot(match,{x:160,y:350},.1,0));
  finish(match);
  assert.equal(match.turn,'computer');
  assert.ok(match.hand);
  assert.equal(place(match,match.balls[1]),false);
  const clone=structuredClone(match);
  assert.ok(computerShot(match,()=>.55));
  assert.ok(computerShot(clone,()=>.55));
  assert.deepEqual(match,clone);
  finish(match);
  const cue=match.balls[0];
  Object.assign(cue,{x:120,y:111,active:true});
  match.turn='player';match.hand=false;
  assert.ok(startShot(match,{x:100,y:90},.5,0));
  finish(match);
  assert.ok(cue.active);
  assert.equal(match.turn,'computer');
  assert.ok(match.hand);
  assert.match(match.message,/scratch/);
});

test('called ten-ball win and wrong-pocket respot use the existing rules',()=>{
  for (const pocket of [2,4]) {
    const match=newMatch('10-ball');
    startShot(match,{x:620,y:280},.85,2);
    Object.assign(match.balls[10],{active:false,pocketIndex:pocket});
    match.shot.firstContact=1;
    match.shot.pocketed=[10];
    resolve(match);
    assert.equal(match.turn,pocket===2?'over':'computer');
    assert.equal(match.balls[10].active,pocket!==2);
  }
});

test('each camera round-trips aim coordinates at desktop and phone sizes',()=>{
  for (const view of ['hall','overhead','end']) for (const width of [366,1000]) {
    const cam=cameraFor(view,width,250);
    for (const [x,y,h] of [[250,280,12],[850,420,12],[100,90,0]]) {
      const [sx,sy]=cam.project(x,y,h);
      const point=cam.pick(sx,sy,h);
      assert.ok(Math.abs(x-point.x)<1e-8 && Math.abs(y-point.y)<1e-8);
    }
  }
  const {balls}=newMatch('8-ball');
  assert.equal(trajectory(balls[0],0,balls).length,346);
});

test('corrupt saves, inappropriate turns, and non-finite coordinates are rejected',()=>{
  assert.equal(readSave('{bad'),null);
  const match=newMatch('8-ball');
  match.turn='computer2';
  assert.equal(readSave(save(match)),null);
  match.turn='player';
  match.balls[0].x=Infinity;
  assert.equal(readSave(save(match)),null);
  assert.equal(readSave('{"version":1,"match":{"mode":"__proto__"}}'),null);
});
