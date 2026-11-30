import test from 'node:test';
import assert from 'node:assert/strict';
import {createRack,placeCueBall,respotBall,shoot,stepPhysics,isMoving} from './pool.mjs';
import {chooseShot,DIFFICULTIES} from './opponent.mjs';

test('ball in hand rejects occupied spots and accepts clear spots', () => {
 const balls=createRack();
 const [cue,object]=balls;
 const original={...cue};
 assert.equal(placeCueBall(balls,object),false);
 assert.equal(placeCueBall(balls,{x:500,y:110}),false);
 assert.deepEqual(cue,original);
 assert.equal(placeCueBall(balls,{x:350,y:280}),true);
 assert.deepEqual([cue.x,cue.y,cue.vx,cue.vy],[350,280,0,0]);
});

test('creates mode-specific racks with one cue ball',()=>{
 for(const [mode,count] of Object.entries({'8-ball':15,'9-ball':9,'10-ball':10,'straight-pool':15,cutthroat:15,practice:9})){
  const balls=createRack(mode);
  assert.equal(balls.length,count+1,mode);
  assert.equal(balls.filter(b=>b.number===0).length,1,mode);
 }
});

test('cue shot applies a bounded velocity in the selected direction',()=>{
 const balls=createRack('practice');
 assert.equal(shoot(balls,{x:350,y:280},.5),true);
 const cue=balls[0];
 assert.ok(cue.vx>0);
 assert.equal(cue.vy,0);
 assert.ok(Math.hypot(cue.vx,cue.vy)<=14.6);
});

test('rejects zero-length and invalid shots',()=>{
 const balls=createRack('practice');
 assert.equal(shoot(balls,{x:250,y:280},.5),false);
 assert.equal(shoot(balls,{x:NaN,y:1},.5),false);
});

test('physics moves balls and eventually damps velocity',()=>{
 const balls=createRack('practice');
 shoot(balls,{x:450,y:280},.3);
 assert.equal(isMoving(balls),true);
 for(let i=0;i<500&&isMoving(balls);i++)stepPhysics(balls);
 assert.equal(isMoving(balls),false);
});

test('balls collide and transfer momentum',()=>{
 const balls=[
  {number:0,x:200,y:200,vx:5,vy:0,active:true},
  {number:1,x:225,y:200,vx:0,vy:0,active:true}
 ];
 const events=stepPhysics(balls);
 assert.ok(balls[1].vx>0);
 assert.equal(events.firstContact,1);
});

test('AI returns a legal aim point for each of six difficulty tiers',()=>{
 const balls=createRack('8-ball');
 for(let i=0;i<6;i++){
  const shot=chooseShot(balls,i,()=>.5);
  assert.ok(Number.isFinite(shot.x)&&Number.isFinite(shot.y));
  assert.ok(shot.power>=.2&&shot.power<=1);
 }
 assert.equal(DIFFICULTIES.length,6);
});

test('AI gracefully declines a rack with no cue or no targets',()=>{
 assert.equal(chooseShot([],2),null);
 assert.equal(chooseShot([{number:0,x:250,y:280,active:true}],2),null);
});

test('AI replans from a legal ball-in-hand spot when another ball overlaps the cue',()=>{
 const balls=createRack('9-ball');
 const [cue,one]=balls;
 Object.assign(one,{x:cue.x,y:cue.y});
 const shot=chooseShot(balls,5,()=>.5,[1],{ballInHand:true});
 assert.ok(shot);
 assert.ok(balls.slice(1).every(b=>Math.hypot(b.x-cue.x,b.y-cue.y)>=24));
 assert.equal(shoot(balls,shot,shot.power),true);
 let contact=null;
 for(let i=0;i<100&&isMoving(balls)&&contact===null;i++) contact=stepPhysics(balls).firstContact;
 assert.equal(contact,1);
});

test('respots the target ball on the long string without overlapping an active ball',()=>{
 const balls=createRack('10-ball');
 const target=balls.find(ball=>ball.number===10);
 Object.assign(target,{active:false,pocketIndex:2});
 const footSpot=balls.find(ball=>ball.number===1);
 assert.deepEqual([footSpot.x,footSpot.y],[620,280]);
 assert.equal(respotBall(balls,10),true);
 assert.equal(target.active,true);
 assert.equal(target.pocketIndex,undefined);
 assert.equal(target.y,280);
 assert.ok(balls.filter(ball=>ball!==target&&ball.active).every(ball=>Math.hypot(ball.x-target.x,ball.y-target.y)>=24));
 for(const ball of balls)if(ball!==target)ball.active=false;
 assert.equal(respotBall(balls,10),true);
 assert.deepEqual([target.x,target.y],[620,280]);
});
